/**
 * Groups the tenants of a Betriebskostenabrechnung by the tenancy that applied in the billing period (GH-17, phase 6).
 *
 * Reads the assignment history `Mieter_Mietverhaeltnis_Zuordnungen` of the tenants (under RLS of the signed-in user),
 * picks for every tenant the tenancy that applied on its reference day and merges the rows that share a tenancy, see
 * `utils/abrechnung-mietverhaeltnis.ts`. The current tenancy (`Mieter.mietverhaeltnis_id`) is deliberately NOT used: a
 * merge in 2026 must not change the settlement of 2025.
 *
 * Contract area (optional, flat share with single contracts): each tenant also gets `vertragsflaeche` of the tenancy that applied
 * in the period (`Mieter_Mietverhaeltnisse.flaeche`); `computeWgFactorsByTenant` then splits the apartment by area instead of
 * equally. A failed read of the areas leaves them out (equal split as before). When areas are entered, the remaining area option
 * of the apartments (`Wohnungen.restflaeche_verteilen`) is read too and set on `tenant.Wohnungen`; a failed read leaves the option
 * off (the behaviour before the option).
 *
 * Person count (optional, "Personen im Haushalt"): for the tenancies of the period the entries of `Mieter_Mietverhaeltnisse_Personenzahl`
 * (valid from, number of persons) are read after the merge and set as `personenzahl_verlauf` on every tenant (merged or not) of such a
 * tenancy; "pro Mieter" then counts the persons by day, see `calculateProMieterDistribution`. A tenancy without entries keeps counting its
 * tenant rows. A failed read (e.g. the table does not exist yet) or an invalid entry leaves the history out: the rows count as before.
 *
 * Notes (optional callback `melde`): cases in which the person count may not be what the user expects (not readable, invalid entry, move-out
 * of one tenant while the old entry still counts, change of the tenancy in the period), see `utils/personenzahl-hinweise.ts`. They never
 * change the data; a failure while working them out is only logged.
 *
 * Reference day: the end of the billing period, or the move-out of the tenant if it lies inside the period. A tenant who
 * changes the tenancy inside the period is settled with the tenancy of its reference day for the whole period (a change
 * inside the period is not split). Without an assignment the tenant is settled on its own, as before.
 *
 * FAIL-SOFT: any error leaves the data as it is (every row on its own, the behaviour before this feature), so a failed
 * read can never block or change a settlement by accident. Only the kind of error is logged. Security relevant (money):
 * not production ready until reviewed.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mieter, Rechnung } from "@/lib/types";
import { fasseGemeinsameMietverhaeltnisseZusammen } from "@/utils/abrechnung-mietverhaeltnis";
import {
  auszugHinweise,
  vertragswechselHinweis,
  type Aufenthalt,
  type PersonenzahlHinweis,
  type VertragsAbschnitt,
} from "@/utils/personenzahl-hinweise";

export interface AbrechnungMietverhaeltnisDaten {
  tenants: Mieter[];
  rechnungen: Rechnung[];
}

/** Billing period as ISO dates (`YYYY-MM-DD`, a time part is ignored). */
export interface Abrechnungszeitraum {
  startdatum: unknown;
  enddatum: unknown;
}

type Zuordnung = VertragsAbschnitt;

const ISO_DATUM = /^\d{4}-\d{2}-\d{2}/;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const alsDatum = (value: unknown): string | null =>
  typeof value === "string" && ISO_DATUM.test(value) ? value.slice(0, 10) : null;

/** Tenancy of one tenant on its reference day: the assignment covering that day, else the latest one before it in the period. */
function mietverhaeltnisAmStichtag(zuordnungen: Zuordnung[], start: string, stichtag: string): string | null {
  const deckend = zuordnungen.find(z => z.ab <= stichtag && (z.bis === null || z.bis >= stichtag));
  if (deckend) return deckend.mietverhaeltnisId;
  const imZeitraum = zuordnungen
    .filter(z => z.ab <= stichtag && (z.bis === null || z.bis >= start))
    .sort((a, b) => b.ab.localeCompare(a.ab));
  return imZeitraum[0]?.mietverhaeltnisId ?? null;
}

/** `Mieter_Mietverhaeltnisse.flaeche` of the given tenancies (only positive values), under RLS. Empty on any error. */
async function ladeVertragsflaechen(
  supabase: SupabaseClient,
  mvJeMieter: ReadonlyMap<string, string | null>,
  log: (code: string) => void
): Promise<Map<string, number>> {
  const flaechen = new Map<string, number>();
  const mvIds = Array.from(new Set(Array.from(mvJeMieter.values()).filter((id): id is string => id !== null)));
  if (mvIds.length === 0) return flaechen;
  const { data, error } = await supabase.from("Mieter_Mietverhaeltnisse").select("id, flaeche").in("id", mvIds);
  if (error || !Array.isArray(data)) {
    log("FLAECHE_NICHT_GELADEN");
    return flaechen;
  }
  for (const zeile of data) {
    const record = asRecord(zeile);
    const flaeche = Number(record?.flaeche);
    if (record && typeof record.id === "string" && record.flaeche !== null && record.flaeche !== undefined && Number.isFinite(flaeche) && flaeche > 0) {
      flaechen.set(record.id, flaeche);
    }
  }
  return flaechen;
}

/** IDs of the apartments with the remaining area option switched on (`Wohnungen.restflaeche_verteilen`), under RLS. Empty on any error. */
async function ladeRestflaechenOption(
  supabase: SupabaseClient,
  wohnungIds: string[],
  log: (code: string) => void
): Promise<Set<string>> {
  const an = new Set<string>();
  if (wohnungIds.length === 0) return an;
  const { data, error } = await supabase.from("Wohnungen").select("id, restflaeche_verteilen").in("id", wohnungIds);
  if (error || !Array.isArray(data)) {
    log("RESTFLAECHE_NICHT_GELADEN");
    return an;
  }
  for (const zeile of data) {
    const record = asRecord(zeile);
    if (record && typeof record.id === "string" && record.restflaeche_verteilen === true) an.add(record.id);
  }
  return an;
}

type PersonenVerlauf = NonNullable<Mieter["personenzahl_verlauf"]>;

/**
 * Person count history per tenancy (`Mieter_Mietverhaeltnisse_Personenzahl`, deleted entries are invisible under RLS), ascending by date.
 * A tenancy with an invalid entry (no ISO date, no whole number 0 to 99) is left out completely, because skipping one entry would stretch
 * its predecessor; its ID is returned in `ungueltig`. `null` if the entries cannot be read.
 */
async function ladePersonenzahlVerlaeufe(
  supabase: SupabaseClient,
  mietverhaeltnisIds: string[],
  log: (code: string) => void
): Promise<{ verlaeufe: Map<string, PersonenVerlauf>; ungueltig: Set<string> } | null> {
  const verlaeufe = new Map<string, PersonenVerlauf>();
  const ungueltig = new Set<string>();
  if (mietverhaeltnisIds.length === 0) return { verlaeufe, ungueltig };
  const { data, error } = await supabase
    .from("Mieter_Mietverhaeltnisse_Personenzahl")
    .select("mietverhaeltnis_id, gueltig_ab, anzahl")
    .in("mietverhaeltnis_id", mietverhaeltnisIds);
  if (error || !Array.isArray(data)) {
    log("PERSONENZAHL_NICHT_GELADEN");
    return null;
  }
  for (const zeile of data) {
    const record = asRecord(zeile);
    if (!record || typeof record.mietverhaeltnis_id !== "string") continue;
    const ab = alsDatum(record.gueltig_ab);
    const anzahl = record.anzahl;
    if (!ab || typeof anzahl !== "number" || !Number.isInteger(anzahl) || anzahl < 0 || anzahl > 99) {
      ungueltig.add(record.mietverhaeltnis_id);
      continue;
    }
    verlaeufe.set(record.mietverhaeltnis_id, [...(verlaeufe.get(record.mietverhaeltnis_id) ?? []), { gueltig_ab: ab, anzahl }]);
  }
  if (ungueltig.size > 0) log("PERSONENZAHL_UNGUELTIG");
  for (const id of ungueltig) verlaeufe.delete(id);
  for (const verlauf of verlaeufe.values()) verlauf.sort((a, b) => a.gueltig_ab.localeCompare(b.gueltig_ab));
  return { verlaeufe, ungueltig };
}

/**
 * Stays of all tenants of the given tenancies (`Mieter.mietverhaeltnis_id`) by tenant ID, under RLS. Needed for tenants who moved out
 * before the period: they are not part of the settlement. Only dates are read. Empty on any error (the tenants of the period remain).
 */
async function ladeAufenthalte(
  supabase: SupabaseClient,
  mietverhaeltnisIds: string[],
  log: (code: string) => void
): Promise<Map<string, Map<string, Aufenthalt>>> {
  const jeVertrag = new Map<string, Map<string, Aufenthalt>>();
  const { data, error } = await supabase.from("Mieter").select("id, mietverhaeltnis_id, einzug, auszug").in("mietverhaeltnis_id", mietverhaeltnisIds);
  if (error || !Array.isArray(data)) {
    log("AUFENTHALTE_NICHT_GELADEN");
    return jeVertrag;
  }
  for (const zeile of data) {
    const record = asRecord(zeile);
    if (!record || typeof record.id !== "string" || typeof record.mietverhaeltnis_id !== "string") continue;
    const aufenthalte = jeVertrag.get(record.mietverhaeltnis_id) ?? new Map<string, Aufenthalt>();
    aufenthalte.set(record.id, { einzug: alsDatum(record.einzug), auszug: alsDatum(record.auszug) });
    jeVertrag.set(record.mietverhaeltnis_id, aufenthalte);
  }
  return jeVertrag;
}

export async function gruppiereNachMietverhaeltnisImZeitraum<T extends AbrechnungMietverhaeltnisDaten>(
  supabase: SupabaseClient,
  daten: T,
  zeitraum: Abrechnungszeitraum,
  log: (code: string) => void = () => {},
  melde: (hinweis: PersonenzahlHinweis) => void = () => {}
): Promise<T> {
  try {
    const tenants = daten.tenants;
    // Also a single tenant counts: with a contract area it bears only its area of the apartment
    if (!Array.isArray(tenants) || tenants.length === 0) return daten;

    const start = alsDatum(zeitraum.startdatum);
    const ende = alsDatum(zeitraum.enddatum);
    if (!start || !ende || start > ende) {
      log("ZEITRAUM_UNGUELTIG");
      return daten;
    }

    const { data: zeilen, error } = await supabase
      .from("Mieter_Mietverhaeltnis_Zuordnungen")
      .select("mieter_id, mietverhaeltnis_id, gueltig_ab, gueltig_bis")
      .in("mieter_id", tenants.map(tenant => tenant.id));
    if (error || !Array.isArray(zeilen)) {
      log("ZUORDNUNG_NICHT_GELADEN");
      melde({ art: "nicht_geladen" });
      return daten;
    }

    const jeMieter = new Map<string, Zuordnung[]>();
    for (const zeile of zeilen) {
      const record = asRecord(zeile);
      const ab = alsDatum(record?.gueltig_ab);
      if (!record || typeof record.mieter_id !== "string" || typeof record.mietverhaeltnis_id !== "string" || !ab) continue;
      const bis = record.gueltig_bis === null || record.gueltig_bis === undefined ? null : alsDatum(record.gueltig_bis);
      if (record.gueltig_bis !== null && record.gueltig_bis !== undefined && !bis) continue;
      jeMieter.set(record.mieter_id, [...(jeMieter.get(record.mieter_id) ?? []), { mietverhaeltnisId: record.mietverhaeltnis_id, ab, bis }]);
    }

    const stichtagVon = (tenant: Mieter): string => {
      const auszug = alsDatum(tenant.auszug);
      return auszug && auszug >= start && auszug < ende ? auszug : ende;
    };
    const mvJeMieter = new Map<string, string | null>();
    for (const tenant of tenants) {
      mvJeMieter.set(tenant.id, mietverhaeltnisAmStichtag(jeMieter.get(tenant.id) ?? [], start, stichtagVon(tenant)));
    }

    // Contract areas of these tenancies (optional). A failed read only drops the areas: equal split as before.
    const flaechen = await ladeVertragsflaechen(supabase, mvJeMieter, log);
    // The remaining area option only matters when areas are entered
    const restflaecheAn = flaechen.size > 0
      ? await ladeRestflaechenOption(
          supabase,
          Array.from(new Set(tenants.map(tenant => tenant.wohnung_id).filter((id): id is string => typeof id === "string"))),
          log
        )
      : new Set<string>();

    const imZeitraum = tenants.map(tenant => {
      const mvId = mvJeMieter.get(tenant.id) ?? null;
      const mitOption = tenant.wohnung_id !== null && restflaecheAn.has(tenant.wohnung_id) && tenant.Wohnungen
        ? { Wohnungen: { ...tenant.Wohnungen, restflaeche_verteilen: true } }
        : {};
      return { ...tenant, ...mitOption, mietverhaeltnis_id: mvId, vertragsflaeche: mvId ? (flaechen.get(mvId) ?? null) : null };
    });
    const ergebnis = fasseGemeinsameMietverhaeltnisseZusammen(imZeitraum, daten.rechnungen ?? []);
    const zusammengefasst = ergebnis.zusammengefasst.size > 0;

    // Person count history of the tenancies in the period (optional). A merged tenant keeps the tenancy of its rows in `mietverhaeltnis_id`.
    // Former tenancies of the period are read too, but only for the note: they never count.
    const abgerechnet = new Set(Array.from(mvJeMieter.values()).filter((id): id is string => id !== null));
    const fruehere = tenants.flatMap(tenant =>
      (jeMieter.get(tenant.id) ?? []).filter(z => z.ab <= stichtagVon(tenant) && (z.bis === null || z.bis >= start)).map(z => z.mietverhaeltnisId)
    );
    const personenzahl = await ladePersonenzahlVerlaeufe(supabase, Array.from(new Set([...abgerechnet, ...fruehere])), log);
    if (personenzahl === null) melde({ art: "nicht_geladen" });
    const verlaeufe = personenzahl?.verlaeufe ?? new Map<string, PersonenVerlauf>();
    const mitEintraegen = Array.from(abgerechnet).filter(id => verlaeufe.has(id));

    // Notes only: a failure here must never change the settlement
    if (personenzahl) {
      try {
        for (const tenant of tenants) {
          const mvId = mvJeMieter.get(tenant.id);
          if (!mvId) continue;
          if (personenzahl.ungueltig.has(mvId)) melde({ art: "ungueltig", mieter: tenant.name });
          const einzug = alsDatum(tenant.einzug);
          const wechsel = vertragswechselHinweis(
            tenant.name, mvId, jeMieter.get(tenant.id) ?? [], verlaeufe, einzug && einzug > start ? einzug : start, stichtagVon(tenant)
          );
          if (wechsel) melde(wechsel);
        }
        if (mitEintraegen.length > 0) {
          const geladen = await ladeAufenthalte(supabase, mitEintraegen, log);
          for (const mvId of mitEintraegen) {
            const zeilenDesVertrags = imZeitraum.filter(tenant => tenant.mietverhaeltnis_id === mvId);
            const aufenthalte = new Map(geladen.get(mvId) ?? []);
            for (const zeile of zeilenDesVertrags) aufenthalte.set(zeile.id, { einzug: alsDatum(zeile.einzug), auszug: alsDatum(zeile.auszug) });
            const name = zeilenDesVertrags.map(zeile => zeile.name).join(", ");
            auszugHinweise(name, Array.from(aufenthalte.values()), verlaeufe.get(mvId) ?? [], start, ende).forEach(melde);
          }
        }
      } catch {
        log("HINWEISE_FEHLER");
      }
    }

    if (mitEintraegen.length > 0) {
      const mitVerlauf = (zusammengefasst ? ergebnis.tenants : imZeitraum).map(tenant => {
        const verlauf = tenant.mietverhaeltnis_id ? verlaeufe.get(tenant.mietverhaeltnis_id) : undefined;
        return verlauf ? { ...tenant, personenzahl_verlauf: verlauf } : tenant;
      });
      return { ...daten, tenants: mitVerlauf, ...(zusammengefasst ? { rechnungen: ergebnis.rechnungen } : {}) };
    }

    if (zusammengefasst) return { ...daten, tenants: ergebnis.tenants, rechnungen: ergebnis.rechnungen };
    // Nothing merged: only the areas can change the result; without any area the data stays exactly as it was
    return flaechen.size > 0 ? { ...daten, tenants: imZeitraum } : daten;
  } catch {
    log("GRUPPIERUNG_FEHLER");
    melde({ art: "nicht_geladen" });
    return daten;
  }
}
