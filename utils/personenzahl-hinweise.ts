/**
 * Notes on the person count ("Personen im Haushalt") for the Abrechnung: cases in which "pro Mieter" may count other persons than the
 * user expects. Pure functions, no database access: the loader (`lib/abrechnung-mietverhaeltnis-laden.ts`) passes the data. The notes
 * only point at a case to check, they never change the split.
 */
import type { Mieter } from "@/lib/types";
import { normalizeBerechnungsart } from "./betriebskosten";
import { isoToGermanDate } from "./date-calculations";

type PersonenVerlauf = NonNullable<Mieter["personenzahl_verlauf"]>;

export type PersonenzahlHinweis =
  /** The entries could not be read: the tenant rows count, entered person counts are missing. */
  | { art: "nicht_geladen" }
  /** The user lacks the right to view tenants (RLS returns no rows, without an error): entered person counts are missing. */
  | { art: "kein_recht" }
  /** A tenancy has an invalid entry, its whole history is left out. */
  | { art: "ungueltig"; mieter: string }
  /** Fewer tenants of the tenancy live there since `ab`, but the entry from before still counts `anzahl` persons. */
  | { art: "auszug"; mieter: string; ab: string; anzahl: number }
  /** The tenant changed the tenancy in the period; the entries of the former one (from `ab`) do not count. */
  | { art: "vertragswechsel"; mieter: string; ab: string };

/** Stay of a tenant row (ISO dates, `auszug` null = open). */
export interface Aufenthalt {
  einzug: string | null;
  auszug: string | null;
}

/** Assignment of a tenant to a tenancy (ISO dates, `bis` null = open). */
export interface VertragsAbschnitt {
  mietverhaeltnisId: string;
  ab: string;
  bis: string | null;
}

const tagDanach = (iso: string): string => {
  const datum = new Date(`${iso}T00:00:00Z`);
  datum.setUTCDate(datum.getUTCDate() + 1);
  return datum.toISOString().slice(0, 10);
};
const spaeter = (a: string, b: string) => (a > b ? a : b);
const frueher = (a: string, b: string) => (a < b ? a : b);

/**
 * Move-outs of single tenants of a tenancy after which the entry from before the move-out still counts. `verlauf` is ascending by date.
 * Also finds move-outs before the period (the entry keeps counting in every later year). A new entry on the day after the move-out,
 * even with the same number, settles the case; a successor who has moved in by then does too.
 */
export function auszugHinweise(
  mieter: string,
  aufenthalte: readonly Aufenthalt[],
  verlauf: PersonenVerlauf,
  start: string,
  ende: string
): PersonenzahlHinweis[] {
  const anwesend = (tag: string) =>
    aufenthalte.filter(a => a.einzug !== null && a.einzug <= tag && (a.auszug === null || a.auszug >= tag)).length;
  const auszuege = Array.from(new Set(aufenthalte.map(a => a.auszug).filter((tag): tag is string => tag !== null))).sort();
  const hinweise: PersonenzahlHinweis[] = [];
  for (const auszug of auszuege) {
    const ab = tagDanach(auszug);
    const tag = spaeter(ab, start);
    if (tag > ende) continue;
    const nochDa = anwesend(tag);
    // Nobody left: the stay of the tenancy ends, the entry counts no further days
    if (nochDa === 0 || nochDa >= anwesend(auszug)) continue;
    const gueltig = verlauf.filter(eintrag => eintrag.gueltig_ab <= tag).pop();
    if (gueltig && gueltig.gueltig_ab <= auszug && gueltig.anzahl > 0) {
      hinweise.push({ art: "auszug", mieter, ab, anzahl: gueltig.anzahl });
    }
  }
  return hinweise;
}

/**
 * A tenant who changed the tenancy in the period is settled with the tenancy of its reference day (`mietverhaeltnisId`) for the whole
 * period, so entries of a former tenancy do not count. Nothing to say if the entries of the current tenancy reach back far enough.
 */
export function vertragswechselHinweis(
  mieter: string,
  mietverhaeltnisId: string,
  abschnitte: readonly VertragsAbschnitt[],
  verlaeufe: ReadonlyMap<string, PersonenVerlauf>,
  start: string,
  stichtag: string
): PersonenzahlHinweis | null {
  const ersterEintrag = verlaeufe.get(mietverhaeltnisId)?.[0]?.gueltig_ab ?? null;
  let fruehester: string | null = null;
  for (const abschnitt of abschnitte) {
    if (abschnitt.mietverhaeltnisId === mietverhaeltnisId) continue;
    const eintraege = verlaeufe.get(abschnitt.mietverhaeltnisId);
    if (!eintraege?.length) continue;
    const ab = spaeter(spaeter(abschnitt.ab, start), eintraege[0].gueltig_ab);
    if (ab > frueher(abschnitt.bis ?? stichtag, stichtag)) continue; // no entry applied in the period
    if (ersterEintrag !== null && ersterEintrag <= ab) continue;
    fruehester = fruehester === null ? ab : frueher(fruehester, ab);
  }
  return fruehester === null ? null : { art: "vertragswechsel", mieter, ab: fruehester };
}

function hinweisText(hinweis: PersonenzahlHinweis): string {
  switch (hinweis.art) {
    case "nicht_geladen":
      return "Die Einträge „Personen im Haushalt“ konnten nicht geladen werden. Kosten „pro Mieter“ sind ohne sie gerechnet und können falsch sein. Bitte die Abrechnung neu öffnen, bevor Sie sie verwenden.";
    case "kein_recht":
      return "Ihnen fehlt das Recht, Mieter anzusehen. Einträge „Personen im Haushalt“ sind deshalb nicht berücksichtigt; Kosten „pro Mieter“ können von der Abrechnung anderer Benutzer abweichen.";
    case "ungueltig":
      return `${hinweis.mieter}: Ein Eintrag „Personen im Haushalt“ ist ungültig. Kosten „pro Mieter“ sind für dieses Mietverhältnis ohne die Einträge gerechnet. Bitte die Einträge prüfen.`;
    case "auszug":
      return `${hinweis.mieter}: Nach einem Auszug zählen ab ${isoToGermanDate(hinweis.ab)} weiter ${hinweis.anzahl === 1 ? "1 Person" : `${hinweis.anzahl} Personen`}, weil der frühere Eintrag „Personen im Haushalt“ noch gilt. Bitte die Personenzahl ab ${isoToGermanDate(hinweis.ab)} neu erfassen, auch wenn sie gleich geblieben ist.`;
    case "vertragswechsel":
      return `${hinweis.mieter}: Das Mietverhältnis hat im Zeitraum gewechselt. Die Einträge „Personen im Haushalt“ des früheren Mietverhältnisses zählen nicht mit. Bitte die Personenzahl am Mietverhältnis, mit dem abgerechnet wird, ab ${isoToGermanDate(hinweis.ab)} erfassen.`;
  }
}

/** German texts for the Abrechnung, without duplicates. Empty if no cost item is split "pro Mieter": the person count has no effect then. */
export function personenzahlHinweisTexte(
  hinweise: readonly PersonenzahlHinweis[] | undefined,
  berechnungsarten: readonly (string | null | undefined)[] | null | undefined
): string[] {
  if (!hinweise?.length || !berechnungsarten?.some(art => normalizeBerechnungsart(art ?? "") === "pro Mieter")) return [];
  return Array.from(new Set(hinweise.map(hinweisText)));
}
