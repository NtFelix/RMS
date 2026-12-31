import { toIsoDateOnly } from "@/utils/date-calculations";

/** Ein Monat im Verlauf der Haus-Übersicht. `stichtag` ist der Monatsletzte, im laufenden Monat heute. */
export interface VerlaufMonat {
  /** "2026-12" */
  schluessel: string;
  jahr: number;
  /** 1-12 */
  monat: number;
  stichtag: string;
}

const pad = (zahl: number) => String(zahl).padStart(2, "0");

/**
 * Die letzten `anzahl` Monate bis einschließlich dem von `heute` (YYYY-MM-DD), ältester zuerst. Rein über
 * Jahr/Monat gerechnet, damit Zeitzone und Sommerzeit keine Rolle spielen.
 */
export function letzteMonate(heute: string, anzahl = 12): VerlaufMonat[] {
  const jahrHeute = Number(heute.slice(0, 4));
  const monatHeute = Number(heute.slice(5, 7));
  const monate: VerlaufMonat[] = [];
  for (let i = anzahl - 1; i >= 0; i--) {
    const index = jahrHeute * 12 + (monatHeute - 1) - i;
    const jahr = Math.floor(index / 12);
    const monat = (index % 12) + 1;
    const schluessel = `${jahr}-${pad(monat)}`;
    const letzterTag = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
    const stichtag = i === 0 ? heute : `${schluessel}-${pad(letzterTag)}`;
    monate.push({ schluessel, jahr, monat, stichtag });
  }
  return monate;
}

/** Erster Tag des ältesten Monats (YYYY-MM-DD), für die Abfrage der Einnahmen. */
export function verlaufBeginn(monate: VerlaufMonat[]): string {
  return `${monate[0].schluessel}-01`;
}

export interface EinnahmeZeile {
  datum: string | null;
  betrag: number | string | null;
}

/** Summe der Einnahmen je Monat (nach Buchungsdatum); Buchungen außerhalb der Monate oder ohne Datum zählen nicht. */
export function einnahmenProMonat(zeilen: EinnahmeZeile[], monate: VerlaufMonat[]): number[] {
  const summen = new Map<string, number>(monate.map((m) => [m.schluessel, 0]));
  for (const zeile of zeilen) {
    if (!zeile.datum) continue;
    const schluessel = toIsoDateOnly(zeile.datum).slice(0, 7);
    if (!summen.has(schluessel)) continue;
    summen.set(schluessel, (summen.get(schluessel) ?? 0) + (Number(zeile.betrag) || 0));
  }
  return monate.map((m) => summen.get(m.schluessel) ?? 0);
}

/** Die letzten `anzahl` Kalenderjahre bis einschließlich dem von `heute` (YYYY-MM-DD), ältestes zuerst. */
export function letzteJahre(heute: string, anzahl = 6): number[] {
  const aktuell = Number(heute.slice(0, 4));
  return Array.from({ length: anzahl }, (_, i) => aktuell - (anzahl - 1 - i));
}

export interface AblesungZeile {
  ablese_datum: string | null;
  verbrauch: number | string | null;
}

/** Summe des Verbrauchs je Kalenderjahr (nach Ablesedatum); Ablesungen außerhalb der Jahre oder ohne Datum zählen nicht. */
export function verbrauchProJahr(zeilen: AblesungZeile[], jahre: number[]): number[] {
  const summen = new Map<number, number>(jahre.map((jahr) => [jahr, 0]));
  for (const zeile of zeilen) {
    if (!zeile.ablese_datum) continue;
    const jahr = Number(toIsoDateOnly(zeile.ablese_datum).slice(0, 4));
    if (!summen.has(jahr)) continue;
    summen.set(jahr, (summen.get(jahr) ?? 0) + (Number(zeile.verbrauch) || 0));
  }
  return jahre.map((jahr) => summen.get(jahr) ?? 0);
}
