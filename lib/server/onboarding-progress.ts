import type { SupabaseClient } from "@supabase/supabase-js";
import { getAccessibleHaeuserIds } from "@/lib/object-scope";
import { hasPermission } from "@/lib/permissions";
import { padPlz } from "@/lib/address";
import type { OnboardingProgress } from "@/lib/onboarding/progress";

const HAUS_SPALTEN = "id, name, strasse, plz, ort, groesse";
const WOHNUNG_SPALTEN = "id, name, groesse, miete, haus_id";
// Only what the quick start shows: no contact data of the tenant
const MIETER_SPALTEN = "id, einzug, auszug, nebenkosten, person:Personen!fk_mieter_person(vorname, nachname)";

/** Supabase types an embedded 1:1 relation as an array, at runtime it is an object. */
const einzeln = <T>(wert: T | T[] | null | undefined): T | null => (Array.isArray(wert) ? wert[0] : wert) ?? null;

function daten<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Finds how far the user is on the way to the first settlement: the oldest tenant with an apartment in a house, otherwise
 * the oldest apartment in a house, otherwise the oldest house. Throws if a query fails: a missing record would make the
 * quick start ask for it again and create it twice.
 */
export async function loadOnboardingProgress(supabase: SupabaseClient): Promise<OnboardingProgress> {
  const [haeuserIds, ...rechte] = await Promise.all([
    getAccessibleHaeuserIds(),
    hasPermission("haeuser", "erstellen"),
    hasPermission("wohnungen", "erstellen"),
    hasPermission("mieter", "erstellen"),
    hasPermission("betriebskosten", "erstellen"),
  ]);
  const progress: OnboardingProgress = {
    canCreate: rechte.every(Boolean),
    haus: null,
    wohnung: null,
    mieter: null,
    hatAbrechnung: false,
    wohnungsflaeche: 0,
    mieterInWohnung: 0,
  };
  // Without the rights nothing is offered but the sender and the short tour, which need none of the data below
  if (!progress.canCreate) return progress;

  let mieterAbfrage = supabase
    .from("Mieter")
    .select(`${MIETER_SPALTEN}, Wohnungen!inner(${WOHNUNG_SPALTEN})`)
    .not("Wohnungen.haus_id", "is", null);
  let wohnungAbfrage = supabase.from("Wohnungen").select(WOHNUNG_SPALTEN).not("haus_id", "is", null);
  let hausAbfrage = supabase.from("Haeuser").select(HAUS_SPALTEN);
  let abrechnungAbfrage = supabase.from("Nebenkosten").select("id");
  if (haeuserIds !== null) {
    mieterAbfrage = mieterAbfrage.in("Wohnungen.haus_id", haeuserIds);
    wohnungAbfrage = wohnungAbfrage.in("haus_id", haeuserIds);
    hausAbfrage = hausAbfrage.in("id", haeuserIds);
    abrechnungAbfrage = abrechnungAbfrage.in("haeuser_id", haeuserIds);
  }

  const [mieterZeilen, wohnungZeilen, hausZeilen, abrechnungen] = await Promise.all([
    mieterAbfrage.order("erstellt_am").limit(1).then(daten),
    wohnungAbfrage.order("erstellt_am").limit(1).then(daten),
    hausAbfrage.order("erstellt_am").limit(1).then(daten),
    abrechnungAbfrage.limit(1).then(daten),
  ]);
  progress.hatAbrechnung = Boolean(abrechnungen?.length);

  const mieter = mieterZeilen?.[0];
  const wohnung = einzeln(mieter?.Wohnungen) ?? wohnungZeilen?.[0];
  let haus = hausZeilen?.[0];
  if (wohnung && wohnung.haus_id !== haus?.id) {
    haus = daten(await supabase.from("Haeuser").select(HAUS_SPALTEN).eq("id", wohnung.haus_id).single()) ?? undefined;
  }
  if (haus) {
    progress.haus = {
      id: haus.id,
      name: haus.name,
      strasse: haus.strasse,
      plz: padPlz(haus.plz) || null,
      ort: haus.ort,
      groesse: haus.groesse === null ? null : Number(haus.groesse),
    };
  }
  if (!wohnung) return progress;

  progress.wohnung = { id: wohnung.id, name: wohnung.name, groesse: Number(wohnung.groesse), miete: Number(wohnung.miete) };
  const [flaechen, { count, error }] = await Promise.all([
    supabase.from("Wohnungen").select("groesse").eq("haus_id", wohnung.haus_id).then(daten),
    supabase.from("Mieter").select("id", { count: "exact", head: true }).eq("wohnung_id", wohnung.id),
  ]);
  if (error) throw new Error(error.message);
  progress.wohnungsflaeche = (flaechen ?? []).reduce((summe, zeile) => summe + (Number(zeile.groesse) || 0), 0);
  progress.mieterInWohnung = count ?? 0;

  if (mieter) {
    const person = einzeln(mieter.person);
    progress.mieter = {
      id: mieter.id,
      vorname: person?.vorname ?? "",
      nachname: person?.nachname ?? "",
      einzug: mieter.einzug,
      auszug: mieter.auszug,
      vorauszahlungen: Array.isArray(mieter.nebenkosten)
        ? mieter.nebenkosten.map(({ amount, date }) => ({ amount: String(amount), date: String(date) }))
        : [],
    };
  }
  return progress;
}
