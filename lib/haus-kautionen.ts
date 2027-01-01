import { parseMoneyToCents } from "@/lib/kautionen-money";
import type { KautionArt, KautionFristStufe, KautionZustand } from "@/types/Kaution";

/** Eine Kaution in der Liste eines Hauses. Beträge und Zustand rechnet die Datenbank (`get_haus_kautionen`). */
export interface HausKaution {
  kautionId: string;
  mieterId: string;
  mieterName: string;
  /** null ohne wohnungen:ansehen */
  wohnung: { id: string; name: string } | null;
  mietverhaeltnisId: string | null;
  /** Gehört zum heutigen Mietverhältnis des Mieters; false nach einem Umzug. */
  istAktuell: boolean;
  kautionsart: KautionArt;
  sollBetrag: number;
  eingezahlt: number;
  kontostand: number;
  mietende: string | null;
  zustand: KautionZustand;
  frist: KautionFristStufe;
  einbehaltSeit: string | null;
}

const cents = (betrag: number) => parseMoneyToCents(betrag) ?? 0;
const summe = (betraege: readonly number[]) => betraege.reduce((s, b) => s + cents(b), 0) / 100;

/** Was zur vereinbarten Kaution noch fehlt, nie negativ. */
export const offenerBetrag = (k: Pick<HausKaution, "sollBetrag" | "eingezahlt">) => Math.max(cents(k.sollBetrag) - cents(k.eingezahlt), 0) / 100;

const wartetAufZahlung = (k: HausKaution) => k.zustand === "offen" || k.zustand === "teilweise";
const istAbzurechnen = (k: HausKaution) => k.zustand === "in_rueckzahlung";

export interface KautionenKennzahlen {
  /** Guthaben auf allen Kautionskonten; Bürgschaften und Versicherungen haben keins. */
  verwahrt: { betrag: number; anzahl: number };
  offen: { betrag: number; anzahl: number };
  abzurechnen: { betrag: number; anzahl: number };
}

export function kautionenKennzahlen(kautionen: readonly HausKaution[]): KautionenKennzahlen {
  const verwahrt = kautionen.filter((k) => cents(k.kontostand) > 0);
  const offen = kautionen.filter(wartetAufZahlung);
  const abzurechnen = kautionen.filter(istAbzurechnen);
  return {
    verwahrt: { betrag: summe(verwahrt.map((k) => k.kontostand)), anzahl: verwahrt.length },
    offen: { betrag: summe(offen.map(offenerBetrag)), anzahl: offen.length },
    abzurechnen: { betrag: summe(abzurechnen.map((k) => k.kontostand)), anzahl: abzurechnen.length },
  };
}

/** Kautionen, bei denen etwas zu tun ist: zuerst die abzurechnenden (längster Auszug vorn), dann die nicht voll eingezahlten. */
export function kautionenZuErledigen(kautionen: readonly HausKaution[]): HausKaution[] {
  return [
    ...kautionen.filter(istAbzurechnen).sort((a, b) => (a.mietende ?? "").localeCompare(b.mietende ?? "")),
    ...kautionen.filter(wartetAufZahlung),
  ];
}

export interface MieterOhneKaution {
  /** Bei dieser Person wird die Kaution angelegt: im Vertrag die zuerst eingezogene. */
  mieterId: string;
  namen: string[];
  wohnung: { id: string; name: string };
}

/**
 * Heutige Mieter, zu denen keine Kaution erfasst ist. Je Mietvertrag nur ein Eintrag: hat eine Person im Vertrag eine
 * Kaution, gilt er als versorgt. Ob überhaupt eine vereinbart ist, weiß die App nicht.
 */
export function mieterOhneKaution(
  wohnungen: readonly {
    id: string;
    name: string;
    aktuelleMieter: readonly { id: string; name: string; einzug: string | null; mietverhaeltnisId: string | null }[];
  }[],
  kautionen: readonly HausKaution[],
): MieterOhneKaution[] {
  const personen = new Set(kautionen.filter((k) => k.istAktuell).map((k) => k.mieterId));
  const vertraege = new Set(kautionen.map((k) => k.mietverhaeltnisId).filter((id) => id !== null));
  return wohnungen.flatMap((wohnung) => {
    const gruppen = new Map<string, MieterOhneKaution>();
    const mieter = [...wohnung.aktuelleMieter].sort((a, b) => (a.einzug ?? "9999").localeCompare(b.einzug ?? "9999"));
    for (const m of mieter) {
      if (personen.has(m.id) || (m.mietverhaeltnisId !== null && vertraege.has(m.mietverhaeltnisId))) continue;
      const schluessel = m.mietverhaeltnisId ?? m.id;
      const gruppe = gruppen.get(schluessel);
      if (gruppe) gruppe.namen.push(m.name);
      else gruppen.set(schluessel, { mieterId: m.id, namen: [m.name], wohnung: { id: wohnung.id, name: wohnung.name } });
    }
    return [...gruppen.values()];
  });
}
