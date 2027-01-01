import { aktuelleMiete } from "@/components/tenants/mietverhaeltnis/miete-format";
import { personAnzeigename, type Person } from "@/lib/personen";

export interface VertragsStand {
  /** "endet": Ende steht fest (Kündigung oder Vertragsende), die Wohnung wird frei. */
  art: "laeuft" | "befristet" | "endet" | "beginnt" | "beendet";
  text: string;
}

export interface Mietpreis {
  /** YYYY-MM-DD */
  gueltigAb: string;
  betrag: number;
  grund: string | null;
}

export interface VertragMieter {
  id: string;
  name: string;
  /** Seit wann und bis wann die Person zu diesem Vertrag gehört. */
  seit: string;
  bis: string | null;
  /** Die Person hängt noch an diesem Vertrag (nicht in einen anderen gewechselt): über sie laufen die Änderungen. */
  zugeordnet: boolean;
}

/** Mietvertrag einer Wohnung, wie ihn Hausseite und Wohnung anzeigen. */
export interface HausVertrag {
  id: string;
  beginn: string;
  befristetBis: string | null;
  kuendigungEingang: string | null;
  kuendigungZum: string | null;
  ende: string | null;
  flaeche: number | null;
  dokumentId: string | null;
  stand: VertragsStand;
  /** Heute gültige Miete aus der Historie; null ohne Eintrag, dann gilt die Miete der Wohnung. */
  miete: number | null;
  /** Neueste zuerst. */
  mieten: Mietpreis[];
  /** In der Reihenfolge, in der sie dazukamen. */
  mieter: VertragMieter[];
}

/** Kurzform je Vertrags-ID für die Wohnungsliste. */
export type VertragsStaende = Record<string, Pick<HausVertrag, "beginn" | "stand">>;

type EingebetteterMieter = { id: string; mietverhaeltnis_id: string | null; auszug: string | null; person?: Person | Person[] | null };

export interface VertragZeile {
  id: string;
  vertragsbeginn: string;
  vertragsende: string | null;
  befristet_bis: string | null;
  kuendigung_eingang_am: string | null;
  kuendigung_zum: string | null;
  flaeche: number | string | null;
  vertrag_dokument_id: string | null;
  Mieter_Mietverhaeltnisse_Mieten: { gueltig_ab: string; betrag: number | string; grund: string | null }[] | null;
  Mieter_Mietverhaeltnis_Zuordnungen: { gueltig_ab: string; gueltig_bis: string | null; Mieter: EingebetteterMieter | EingebetteterMieter[] | null }[] | null;
}

type Vertragsdaten = Pick<VertragZeile, "vertragsbeginn" | "vertragsende" | "befristet_bis" | "kuendigung_eingang_am" | "kuendigung_zum">;

const deutsch = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");
const erstes = <T>(wert: T | T[] | null | undefined): T | null => (Array.isArray(wert) ? (wert[0] ?? null) : (wert ?? null));

/** Was für den Vertrag heute gilt. Nur die eingetragenen Daten, keine berechneten Fristen. */
export function vertragsStand(v: Vertragsdaten, heute: string): VertragsStand {
  if (v.vertragsende && v.vertragsende < heute) return { art: "beendet", text: `Beendet am ${deutsch(v.vertragsende)}` };
  if (v.kuendigung_zum) return { art: "endet", text: `Gekündigt zum ${deutsch(v.kuendigung_zum)}` };
  if (v.kuendigung_eingang_am) return { art: "endet", text: "Gekündigt" };
  if (v.vertragsende) return { art: "endet", text: `Endet am ${deutsch(v.vertragsende)}` };
  if (v.vertragsbeginn > heute) return { art: "beginnt", text: `Beginnt am ${deutsch(v.vertragsbeginn)}` };
  if (v.befristet_bis) return { art: "befristet", text: `Befristet bis ${deutsch(v.befristet_bis)}` };
  return { art: "laeuft", text: "Unbefristet" };
}

const fruehestes = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b));

function zuMietern(zeile: VertragZeile): VertragMieter[] {
  const jeMieter = new Map<string, VertragMieter>();
  const zuordnungen = [...(zeile.Mieter_Mietverhaeltnis_Zuordnungen ?? [])].sort((a, b) => a.gueltig_ab.localeCompare(b.gueltig_ab));
  for (const z of zuordnungen) {
    const mieter = erstes(z.Mieter);
    if (!mieter) continue;
    const zugeordnet = mieter.mietverhaeltnis_id === zeile.id;
    jeMieter.set(mieter.id, {
      id: mieter.id,
      name: personAnzeigename(erstes(mieter.person)) || "Ohne Namen",
      // Wer den Vertrag verlassen hat und zurückkam, zählt ab dem ersten Mal
      seit: jeMieter.get(mieter.id)?.seit ?? z.gueltig_ab,
      // Der Auszug gehört zum heutigen Vertrag der Person, nicht zu einem früheren
      bis: fruehestes(z.gueltig_bis, zugeordnet ? mieter.auszug : null),
      zugeordnet,
    });
  }
  return [...jeMieter.values()];
}

export function zuHausVertrag(zeile: VertragZeile, heute: string): HausVertrag {
  const mieten = (zeile.Mieter_Mietverhaeltnisse_Mieten ?? []).map((m) => ({ gueltig_ab: m.gueltig_ab, betrag: Number(m.betrag), grund: m.grund }));
  return {
    id: zeile.id,
    beginn: zeile.vertragsbeginn,
    befristetBis: zeile.befristet_bis,
    kuendigungEingang: zeile.kuendigung_eingang_am,
    kuendigungZum: zeile.kuendigung_zum,
    ende: zeile.vertragsende,
    flaeche: zeile.flaeche === null ? null : Number(zeile.flaeche),
    dokumentId: zeile.vertrag_dokument_id,
    stand: vertragsStand(zeile, heute),
    miete: aktuelleMiete(mieten, heute),
    mieten: mieten
      .sort((a, b) => b.gueltig_ab.localeCompare(a.gueltig_ab))
      .map((m) => ({ gueltigAb: m.gueltig_ab, betrag: m.betrag, grund: m.grund })),
    mieter: zuMietern(zeile),
  };
}

/** Wer an diesem Tag noch zum Vertrag gehört (auch, wer erst später dazukommt). */
export const mieterAm = (v: HausVertrag, tag: string) => v.mieter.filter((m) => !m.bis || m.bis >= tag);

/** Wer einen Vertrag anlegt, ordnet ihm auch Mieter zu: dafür braucht es beide Rechte am Modul mieter. */
export const darfVertragAnlegen = (rechte: { mieterErstellen: boolean; mieterBearbeiten: boolean }) =>
  rechte.mieterErstellen && rechte.mieterBearbeiten;

export interface VerlaufEreignis {
  datum: string;
  titel: string;
  /** Betrag der Miete ab diesem Tag. */
  miete?: number;
  heute?: true;
}

/** Zeitleiste des Vertrags: alles, was eingetragen ist, in zeitlicher Folge, mit dem heutigen Tag dazwischen. */
export function vertragsVerlauf(v: HausVertrag, heute: string): VerlaufEreignis[] {
  const ersteMiete = v.mieten.findLast((m) => m.gueltigAb <= v.beginn);
  const ereignisse: VerlaufEreignis[] = [{ datum: v.beginn, titel: "Vertragsbeginn", miete: ersteMiete?.betrag }];
  for (const m of v.mieten) if (m.gueltigAb > v.beginn) ereignisse.push({ datum: m.gueltigAb, titel: "Neue Miete", miete: m.betrag });
  for (const m of v.mieter) {
    if (m.seit > v.beginn) ereignisse.push({ datum: m.seit, titel: `${m.name} kommt dazu` });
    // Ziehen alle zum Vertragsende aus, sagt das schon das Ende
    if (m.bis && m.bis !== v.ende) ereignisse.push({ datum: m.bis, titel: `${m.name} zieht aus` });
  }
  if (v.kuendigungEingang) ereignisse.push({ datum: v.kuendigungEingang, titel: "Kündigung eingegangen" });
  if (v.kuendigungZum && v.kuendigungZum !== v.ende) ereignisse.push({ datum: v.kuendigungZum, titel: "Kündigung wirksam" });
  if (v.ende) ereignisse.push({ datum: v.ende, titel: "Vertragsende" });
  if (v.befristetBis && v.befristetBis !== v.ende) ereignisse.push({ datum: v.befristetBis, titel: "Befristet bis" });
  ereignisse.push({ datum: heute, titel: "Heute", heute: true });
  return ereignisse.sort((a, b) => a.datum.localeCompare(b.datum) || Number(a.heute ?? false) - Number(b.heute ?? false));
}
