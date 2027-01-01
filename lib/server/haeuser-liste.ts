import type { House } from "@/components/tables/house-table";
import { sortiereFuerGebaeude } from "@/components/houses/gebaeude/bauplan";
import { mieteProQm } from "@/lib/objekte-auswertung";
import { hasPermission } from "@/lib/permissions";
import { ladeAlleSeiten } from "@/lib/server/alle-seiten";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access";
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations";
import { formatNumber } from "@/utils/format";

export interface HaeuserRechte {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export type HaeuserListe =
  | { status: "ok"; haeuser: House[]; rechte: HaeuserRechte }
  | { status: "keinRecht" }
  | { status: "fehler" };

/** Häuser mit Belegung und Mieten für die Karte (/objekte) und die Tabelle (/haeuser). Prüft haeuser:ansehen selbst. */
export async function ladeHaeuserListe(): Promise<HaeuserListe> {
  const { supabase } = await requireAuthenticatedUser();

  const [canView, canCreate, canEdit, canDelete, accessibleIdsResult] = await Promise.all([
    hasPermission('haeuser', 'ansehen'),
    hasPermission('haeuser', 'erstellen'),
    hasPermission('haeuser', 'bearbeiten'),
    hasPermission('haeuser', 'loeschen'),
    supabase.rpc('get_accessible_haeuser_ids'),
  ]);
  if (!canView) return { status: "keinRecht" };
  // Fail-closed wie lib/object-scope: ohne bekannten Objekt-Umfang ein Fehler statt aller Häuser der Organisation
  if (accessibleIdsResult.error) {
    console.error('ladeHaeuserListe: get_accessible_haeuser_ids fehlgeschlagen:', accessibleIdsResult.error);
    return { status: "fehler" };
  }
  const umfang: string[] | null = accessibleIdsResult.data ?? null;

  // Direkte Abfragen statt der Übersicht-RPCs (get_haeuser_overview usw.): die filtern nicht nach
  // get_accessible_haeuser_ids(). Seitenweise, sonst fehlten ab 1000 Zeilen Mieter und ihre Wohnungen gälten als frei.
  const [haeuserResult, wohnungenResult, mieterResult] = await Promise.all([
    ladeAlleSeiten((von, bis) => {
      const q = supabase.from('Haeuser').select('*');
      return (umfang ? q.in('id', umfang) : q).order('id').range(von, bis);
    }),
    ladeAlleSeiten((von, bis) => {
      const q = supabase.from('Wohnungen').select('*');
      return (umfang ? q.in('haus_id', umfang) : q).order('id').range(von, bis);
    }),
    ladeAlleSeiten((von, bis) =>
      supabase.from('Mieter').select('wohnung_id,einzug,auszug').order('id').range(von, bis),
    ),
  ]);

  // Ohne Wohnungen oder Mieter wären Belegung und Miete jedes Hauses falsch: lieber ein Fehler als falsche Zahlen
  const fehler = haeuserResult.error ?? wohnungenResult.error ?? mieterResult.error;
  if (fehler) {
    console.error('ladeHaeuserListe: Daten konnten nicht geladen werden:', fehler);
    return { status: "fehler" };
  }
  const houses = haeuserResult.data;
  const apartments = wohnungenResult.data;

  const todayStr = getTodayISOString();
  const currentTenants = pickCurrentTenantPerApartment(mieterResult.data, todayStr);

  // Enrich houses with stats
  const enrichedHaeuser: House[] = houses.map(house => {
    const apts = apartments.filter(a => a.haus_id === house.id);
    const totalApartments = apts.length;
    // Der aktuelle Mieter je Wohnung (nicht die erste Zeile: ausgezogene Mieter können zuerst kommen), wie auf /wohnungen
    const sortiert = sortiereFuerGebaeude(apts);
    const belegung = sortiert.map((apt) => {
      const tenant = currentTenants.get(apt.id);
      return !!tenant && isTenantActive(tenant.auszug, todayStr);
    });
    const freeApartments = belegung.filter((belegt) => !belegt).length;
    const leerstand = sortiert.reduce((sum, apt, i) => (belegung[i] ? sum : sum + Number(apt.miete)), 0);

    let displaySize;
    if (typeof house.groesse === 'number') {
      displaySize = house.groesse.toString();
    } else {
      const calculatedSize = apts.reduce((sum, apt) => sum + Number(apt.groesse), 0);
      displaySize = calculatedSize.toString();
    }

    const totalRent = apts.reduce((sum, apt) => sum + Number(apt.miete), 0);
    // Wie in der Übersicht: Wohnungen ohne Größe zählen bei der Miete pro m² nicht mit
    const avgRentPerSqm = mieteProQm(apts.map((apt) => ({ groesse: Number(apt.groesse) || 0, miete: Number(apt.miete) || 0 }))) ?? 0;

    return {
      ...house,
      totalApartments,
      freeApartments,
      belegung,
      size: displaySize,
      rent: formatNumber(totalRent),
      pricePerSqm: formatNumber(avgRentPerSqm),
      mieten: { soll: totalRent, proQm: avgRentPerSqm, leerstand },
    };
  });

  return { status: "ok", haeuser: enrichedHaeuser, rechte: { canCreate, canEdit, canDelete } };
}
