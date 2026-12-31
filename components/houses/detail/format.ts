import type { VerlaufMonat } from "@/lib/haus-verlauf";
import type { HausDetailHaus } from "@/lib/server/haus-detail";

const euroFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euroOhneCentFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const zahlFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const datumFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export const euro = (betrag: number) => euroFormat.format(betrag);
/** Kurzform ohne Cent, für knappe Zeilen in der Rail. */
export const euroKurz = (betrag: number) => euroOhneCentFormat.format(betrag);
export const zahl = (wert: number) => zahlFormat.format(wert);
export const qm = (wert: number) => `${zahlFormat.format(wert)} m²`;

/** ISO-Datum (YYYY-MM-DD) als TT.MM.JJJJ; Strich ohne Datum. */
export function datum(iso: string | null): string {
  if (!iso) return "–";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : datumFormat.format(d);
}

/** "Straße, PLZ Ort" aus den vorhandenen Teilen; leerer String ohne Adresse. */
export function adresse(haus: Pick<HausDetailHaus, "strasse" | "plz" | "ort">): string {
  const plz = haus.plz === null ? "" : String(haus.plz).padStart(5, "0");
  const ortZeile = [plz, haus.ort ?? ""].filter(Boolean).join(" ");
  return [haus.strasse ?? "", ortZeile].filter(Boolean).join(", ");
}

const monatKurzFormat = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" });
const monatLangFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
const monatsDatum = (m: VerlaufMonat) => new Date(Date.UTC(m.jahr, m.monat - 1, 1));

/** "Dez" statt "Dez." für die Achse. */
export const monatKurz = (m: VerlaufMonat) => monatKurzFormat.format(monatsDatum(m)).replace(/\.$/, "");
export const monatLang = (m: VerlaufMonat) => monatLangFormat.format(monatsDatum(m));
