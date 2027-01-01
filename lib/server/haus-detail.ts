import { cache } from "react";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { hasPermission } from "@/lib/permissions";
import { checkTenantViewAccess } from "@/lib/tenant-view-access";
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access";
import { MIETER_PERSON_EMBED, mitPersonenfeldern, type Person } from "@/lib/personen";
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations";
import { getApartmentLimitState, apartmentAddBlockedReason } from "@/lib/server/apartment-limit";

export interface HausDetailMieter {
  id: string;
  name: string;
  email: string | null;
  einzug: string | null;
  auszug: string | null;
  /** Vertrag, zu dem der Mieter gehört; null, solange keiner erfasst ist. */
  mietverhaeltnisId: string | null;
}

export interface HausDetailWohnung {
  id: string;
  name: string;
  groesse: number;
  miete: number;
  haus_id: string | null;
  status: "frei" | "vermietet";
  /** All tenants of the apartment, newest move-in first; empty without tenant access. */
  mieterVerlauf: HausDetailMieter[];
  /** Everyone living there now (a shared flat has several), newest move-in first; empty without tenant access. */
  aktuelleMieter: HausDetailMieter[];
}

export interface HausDetailHaus {
  id: string;
  name: string;
  strasse: string | null;
  plz: number | null;
  ort: string | null;
  /** Size entered on the house; null when the sum of the apartments is used instead. */
  groesse: number | null;
}

export interface HausDetailKennzahlen {
  wohnungen: number;
  belegt: number;
  frei: number;
  /** Size of the house, or the sum of the apartments when none is entered. */
  flaeche: number;
  /** Sum of the apartment sizes. */
  wohnflaeche: number;
  sollMiete: number;
  istMiete: number;
  leerstandMiete: number;
  /** Rent per m² over all apartments with a size; 0 without. */
  mieteProQm: number;
}

export interface HausDetailRechte {
  hausBearbeiten: boolean;
  hausLoeschen: boolean;
  wohnungenAnsehen: boolean;
  wohnungErstellen: boolean;
  wohnungBearbeiten: boolean;
  wohnungLoeschen: boolean;
  zaehlerAnsehen: boolean;
  /** finanzen:ansehen: zeigt die Einnahmen-Karte der Haus-Übersicht. */
  finanzenAnsehen: boolean;
  /** betriebskosten:ansehen: zeigt den Bereich „Abrechnungen“ des Hauses. */
  betriebskostenAnsehen: boolean;
  /** kautionen:ansehen und mieter:ansehen: zeigt den Bereich „Kautionen“ des Hauses. */
  kautionenAnsehen: boolean;
  kautionenErstellen: boolean;
  mieterAnsehen: boolean;
  mieterErstellen: boolean;
  /** mieter:bearbeiten: Miete, Vertragsdaten und Mieter eines Vertrags ändern. */
  mieterBearbeiten: boolean;
  /** The `mieter:ansehen` check failed twice: tenants are hidden, but the right may be there. */
  mieterPruefungFehlgeschlagen: boolean;
}

export interface HausDetail {
  haus: HausDetailHaus;
  wohnungen: HausDetailWohnung[];
  kennzahlen: HausDetailKennzahlen;
  rechte: HausDetailRechte;
  /** Number of houses the user can see (for "Alle Häuser (n)"). */
  hausAnzahl: number;
  /** Houses for the apartment modal (house picker). */
  haeuserAuswahl: { id: string; name: string }[];
  /** Data for the apartment modal's limit check. */
  wohnungsLimit: {
    anzahl: number;
    limit: number;
    berechtigt: boolean;
    /** Why adding is blocked; empty string when it is allowed. */
    sperrgrund: string;
  };
}

export type HausDetailErgebnis =
  | { status: "ok"; detail: HausDetail }
  | { status: "keinZugriff" }
  | { status: "nichtGefunden" }
  | { status: "fehler" };

const UUID_MUSTER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type MieterZeile = {
  id: string;
  wohnung_id: string | null;
  einzug: string | null;
  auszug: string | null;
  mietverhaeltnis_id?: string | null;
  person?: Person | Person[] | null;
};

/**
 * Everything the house detail (rail, overview, apartment view) shows about one house, scoped like the houses page:
 * a restricted employee only reaches houses from get_accessible_haeuser_ids(). Cached per request, so the layout and
 * the page share one load.
 */
export const ladeHausDetail = cache(async (hausId: string): Promise<HausDetailErgebnis> => {
  const { supabase } = await requireAuthenticatedUser();
  // Keine UUID: Postgres würde mit 22P02 antworten, das wäre ein "fehler" statt "nicht gefunden"
  if (!UUID_MUSTER.test(hausId)) return { status: "nichtGefunden" };

  const [
    canViewHaeuser,
    hausBearbeiten,
    hausLoeschen,
    wohnungenAnsehen,
    wohnungErstellen,
    wohnungBearbeiten,
    wohnungLoeschen,
    zaehlerAnsehen,
    finanzenAnsehen,
    betriebskostenAnsehen,
    kautionenAnsehen,
    kautionenErstellen,
    mieterErstellen,
    mieterBearbeiten,
    tenantAccess,
    accessibleIdsResult,
  ] = await Promise.all([
    hasPermission("haeuser", "ansehen"),
    hasPermission("haeuser", "bearbeiten"),
    hasPermission("haeuser", "loeschen"),
    hasPermission("wohnungen", "ansehen"),
    hasPermission("wohnungen", "erstellen"),
    hasPermission("wohnungen", "bearbeiten"),
    hasPermission("wohnungen", "loeschen"),
    hasPermission("zaehler", "ansehen"),
    hasPermission("finanzen", "ansehen"),
    hasPermission("betriebskosten", "ansehen"),
    hasPermission("kautionen", "ansehen"),
    hasPermission("kautionen", "erstellen"),
    hasPermission("mieter", "erstellen"),
    hasPermission("mieter", "bearbeiten"),
    checkTenantViewAccess(),
    supabase.rpc("get_accessible_haeuser_ids"),
  ]);

  if (!canViewHaeuser) return { status: "keinZugriff" };

  // Fail-closed wie lib/object-scope: schlägt die RPC fehl, gilt das als "kein Haus" statt als "alle Häuser"
  if (accessibleIdsResult.error) {
    console.error("ladeHausDetail: get_accessible_haeuser_ids fehlgeschlagen:", accessibleIdsResult.error);
    return { status: "nichtGefunden" };
  }
  const accessibleIds: string[] | null = accessibleIdsResult.data ?? null;
  if (accessibleIds !== null && !accessibleIds.includes(hausId)) return { status: "nichtGefunden" };

  const scopedHaeuser = () => {
    let q = supabase.from("Haeuser").select("id,name").order("name");
    if (accessibleIds !== null) q = q.in("id", accessibleIds);
    return q;
  };
  const scopedWohnungenAnzahl = () => {
    let q = supabase.from("Wohnungen").select("*", { count: "exact", head: true });
    if (accessibleIds !== null) q = q.in("haus_id", accessibleIds);
    return q;
  };

  const [hausResult, wohnungenResult, haeuserResult, anzahlResult, limitState] = await Promise.all([
    supabase.from("Haeuser").select("id,name,strasse,plz,ort,groesse").eq("id", hausId).maybeSingle(),
    // Without wohnungen:ansehen the house shows no apartments at all (same as the apartments page would refuse)
    wohnungenAnsehen
      ? supabase.from("Wohnungen").select("id,name,groesse,miete,haus_id").eq("haus_id", hausId).order("name")
      : Promise.resolve({ data: [], error: null }),
    scopedHaeuser(),
    scopedWohnungenAnzahl(),
    getApartmentLimitState(),
  ]);

  if (hausResult.error) {
    console.error("ladeHausDetail: Haus konnte nicht geladen werden:", hausResult.error);
    return { status: "fehler" };
  }
  if (!hausResult.data) return { status: "nichtGefunden" };
  if (wohnungenResult.error) {
    console.error("ladeHausDetail: Wohnungen konnten nicht geladen werden:", wohnungenResult.error);
    return { status: "fehler" };
  }

  const wohnungenRoh = (wohnungenResult.data ?? []) as { id: string; name: string; groesse: number; miete: number; haus_id: string | null }[];
  const wohnungIds = wohnungenRoh.map((w) => w.id);

  // Tenants only with mieter:ansehen; without it only the dates for the status (no name, no id), as on /wohnungen
  let mieterZeilen: MieterZeile[] = [];
  if (wohnungIds.length > 0) {
    const mieterResult = tenantAccess.canViewTenants
      ? await supabase.from("Mieter").select(`id,wohnung_id,einzug,auszug,mietverhaeltnis_id,${MIETER_PERSON_EMBED}`).in("wohnung_id", wohnungIds)
      : await supabase.from("Mieter").select("wohnung_id,einzug,auszug").in("wohnung_id", wohnungIds);
    // Ohne Mieterdaten stünde jede Wohnung auf "frei" und die Ist-Miete auf 0: lieber ein Fehler als falsche Zahlen
    if (mieterResult.error) {
      console.error("ladeHausDetail: Mieter konnten nicht geladen werden:", mieterResult.error);
      return { status: "fehler" };
    }
    mieterZeilen = (mieterResult.data ?? []) as MieterZeile[];
  }

  const heute = getTodayISOString();
  const aktuelleMieter = pickCurrentTenantPerApartment(mieterZeilen, heute);

  const zuMieter = (zeile: MieterZeile): HausDetailMieter => {
    const mitPerson = mitPersonenfeldern(zeile);
    return {
      id: zeile.id,
      name: mitPerson.name || "Ohne Namen",
      email: mitPerson.email,
      einzug: zeile.einzug,
      auszug: zeile.auszug,
      mietverhaeltnisId: zeile.mietverhaeltnis_id ?? null,
    };
  };

  const wohnungen: HausDetailWohnung[] = wohnungenRoh.map((w) => {
    const aktuell = aktuelleMieter.get(w.id);
    const status = aktuell && isTenantActive(aktuell.auszug, heute) ? "vermietet" : "frei";
    const verlauf = tenantAccess.canViewTenants
      ? mieterZeilen
          .filter((m) => m.wohnung_id === w.id)
          .sort((a, b) => (b.einzug ?? "").localeCompare(a.einzug ?? ""))
          .map(zuMieter)
      : [];
    return {
      id: w.id,
      name: w.name,
      groesse: Number(w.groesse) || 0,
      miete: Number(w.miete) || 0,
      haus_id: w.haus_id,
      status,
      mieterVerlauf: verlauf,
      aktuelleMieter: verlauf.filter((m) => isTenantActive(m.auszug, heute)),
    };
  });

  const haus = hausResult.data as HausDetailHaus;
  const wohnflaeche = wohnungen.reduce((sum, w) => sum + w.groesse, 0);
  const sollMiete = wohnungen.reduce((sum, w) => sum + w.miete, 0);
  const istMiete = wohnungen.filter((w) => w.status === "vermietet").reduce((sum, w) => sum + w.miete, 0);
  const belegt = wohnungen.filter((w) => w.status === "vermietet").length;
  const mieteMitFlaeche = wohnungen.filter((w) => w.groesse > 0).reduce((sum, w) => sum + w.miete, 0);

  const anzahl = anzahlResult.count ?? 0;

  return {
    status: "ok",
    detail: {
      haus: {
        id: haus.id,
        name: haus.name,
        strasse: haus.strasse,
        plz: haus.plz === null ? null : Number(haus.plz),
        ort: haus.ort,
        groesse: haus.groesse === null ? null : Number(haus.groesse),
      },
      wohnungen,
      kennzahlen: {
        wohnungen: wohnungen.length,
        belegt,
        frei: wohnungen.length - belegt,
        flaeche: haus.groesse !== null ? Number(haus.groesse) : wohnflaeche,
        wohnflaeche,
        sollMiete,
        istMiete,
        leerstandMiete: sollMiete - istMiete,
        mieteProQm: wohnflaeche > 0 ? mieteMitFlaeche / wohnflaeche : 0,
      },
      rechte: {
        hausBearbeiten,
        hausLoeschen,
        wohnungenAnsehen,
        wohnungErstellen,
        wohnungBearbeiten,
        wohnungLoeschen,
        zaehlerAnsehen,
        finanzenAnsehen,
        betriebskostenAnsehen,
        kautionenAnsehen: kautionenAnsehen && tenantAccess.canViewTenants,
        kautionenErstellen,
        mieterAnsehen: tenantAccess.canViewTenants,
        mieterErstellen,
        mieterBearbeiten,
        mieterPruefungFehlgeschlagen: !tenantAccess.canViewTenants && tenantAccess.permissionCheckFailed,
      },
      hausAnzahl: haeuserResult.data?.length ?? 0,
      haeuserAuswahl: (haeuserResult.data ?? []) as { id: string; name: string }[],
      wohnungsLimit: {
        anzahl,
        limit: limitState.apartmentLimit,
        berechtigt: limitState.userIsEligibleToAdd,
        sperrgrund: apartmentAddBlockedReason({ canCreate: wohnungErstellen, apartmentCount: anzahl, limit: limitState }),
      },
    },
  };
});
