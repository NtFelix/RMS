/**
 * Suggestion of contract areas from the rooms of an apartment (GH-33).
 *
 * The Abrechnung does not read rooms. From the rooms of a flat share this function suggests the contract area of every
 * running tenancy (`Mieter_Mietverhaeltnisse.flaeche`, later `Mieter.vertragsflaeche`); the user decides whether to accept it.
 *
 * Rules (the common area is the sum of the rooms of type `gemeinschaft`, G):
 *  - Effective area of a single room = room area + its share of G:
 *      `gleich`:   G / number of single rooms (empty rooms count).
 *      `groesse`:  G * room area / sum of the single rooms.
 *  - Area of a tenancy = sum of the effective areas of its rooms on the key date. `leerstand` = sum of the effective areas
 *    of the single rooms without a running tenancy on the key date (stays with the landlord).
 *  - Which split is allowed depends on the contract (legal question, not assessed here). Both are offered by the caller.
 *
 * All arithmetic runs in integer hundredths of m², so there is no floating point drift. The effective areas are rounded down
 * to hundredths and the missing hundredths are handed out by largest remainder (ties: order of the `zimmer` array). The
 * effective areas therefore always add up to exactly the apartment size: no fake vacancy appears and no area is lost.
 *
 * An invalid key date (not `YYYY-MM-DD`) throws a RangeError. Nothing else invalid is ignored silently: a missing or
 * invalid area, a missing flat share, a room that is assigned twice or a tenancy without a room each end in a reason
 * (`KEIN_VORSCHLAG_TEXTE`) instead of a suggestion.
 *
 * Money relevant (basis of the cost split): not production ready until the maintainer has reviewed it.
 */
import type {
  GemeinschaftsVerteilung,
  KeinVorschlagGrund,
  Zimmer,
  ZimmerVertrag,
  ZimmerVorschlag,
  ZimmerZuordnung,
} from "@/types/Zimmer";

export interface ZimmerVorschlagEingabe {
  /** Apartment size in m², `null` if unknown. */
  wohnungsgroesse: number | null;
  zimmer: Zimmer[];
  zuordnungen: ZimmerZuordnung[];
  vertraege: Pick<ZimmerVertrag, "id" | "beginn" | "ende">[];
  /** Key date, ISO date (`YYYY-MM-DD`). */
  stichtag: string;
  verteilung: GemeinschaftsVerteilung;
}

/** What the user has to do for each reason (formal address). */
export const KEIN_VORSCHLAG_TEXTE: Record<KeinVorschlagGrund, string> = {
  wohnungsgroesse_fehlt:
    "Für diese Wohnung ist keine gültige Wohnfläche hinterlegt. Bitte tragen Sie die Wohnfläche ein, damit ein Vorschlag berechnet werden kann.",
  keine_wg:
    "Ein Vorschlag wird nur für eine Wohngemeinschaft erstellt, also ab zwei Zimmern vom Typ „Einzeln“. Bitte legen Sie die Zimmer an oder tragen Sie die Fläche weiterhin direkt im Mietverhältnis ein.",
  flaeche_passt_nicht:
    "Die Summe aller Zimmerflächen entspricht nicht der Wohnfläche. Bitte korrigieren Sie die Zimmerflächen (auch Küche, Bad und Flur) oder die Wohnfläche, bis beide übereinstimmen.",
  zimmer_mehrfach_belegt:
    "Mindestens ein Zimmer ist am Stichtag zwei verschiedenen Mietverhältnissen zugeordnet. Bitte korrigieren Sie die Zuordnungen, sodass jedes Zimmer nur einem Mietverhältnis zugeordnet ist.",
  vertrag_ohne_zimmer:
    "Mindestens ein laufendes Mietverhältnis hat am Stichtag kein Zimmer. Bitte ordnen Sie dem Mietverhältnis ein Zimmer zu oder wählen Sie einen anderen Stichtag.",
  kein_vertrag:
    "Am Stichtag läuft kein Mietverhältnis in dieser Wohnung. Bitte wählen Sie einen Stichtag, an dem die Wohnung vermietet ist.",
};

/** Upper bound in hundredths (500,000 m²): keeps every product below in the range of exact integers. */
const MAX_HUNDERTSTEL = 50_000_000;

/** Hundredths of a m² as an integer, `null` if the value is not a finite number in (0, MAX]. */
function inHundertstel(wert: number | null | undefined): number | null {
  if (typeof wert !== "number" || !Number.isFinite(wert)) return null;
  // toPrecision removes representation noise such as 1.005 * 100 = 100.49999999999999
  const hundertstel = Math.round(Number((wert * 100).toPrecision(12)));
  return hundertstel > 0 && hundertstel <= MAX_HUNDERTSTEL ? hundertstel : null;
}

const alsDatum = (wert: string | null): string | null => (wert ? wert.slice(0, 10) : null);

/** Running on the key date: start on or before, end empty or on/after the key date. */
function laeuft(beginn: string, ende: string | null, stichtag: string): boolean {
  const von = alsDatum(beginn);
  const bis = alsDatum(ende);
  return von !== null && von <= stichtag && (bis === null || bis >= stichtag);
}

/** Effective areas in hundredths in the order of the single rooms, sum exactly = apartment size. */
function effektiveFlaechen(einzelHundertstel: number[], gemeinschaft: number, verteilung: GemeinschaftsVerteilung): number[] {
  const anzahl = einzelHundertstel.length;
  const summeEinzeln = einzelHundertstel.reduce((a, b) => a + b, 0);
  const wohnung = summeEinzeln + gemeinschaft;

  // exact value = zaehler / nenner, both integers
  const nenner = verteilung === "gleich" ? anzahl : summeEinzeln;
  const zaehler = einzelHundertstel.map(r => (verteilung === "gleich" ? r * anzahl + gemeinschaft : r * wohnung));

  const basis = zaehler.map(z => Math.floor(z / nenner));
  const rest = zaehler.map(z => z % nenner);
  const fehlend = wohnung - basis.reduce((a, b) => a + b, 0);

  const reihenfolge = rest.map((r, index) => ({ r, index })).sort((a, b) => b.r - a.r || a.index - b.index);
  for (let i = 0; i < fehlend; i++) basis[reihenfolge[i].index] += 1;
  return basis;
}

export function berechneZimmerVorschlag(eingabe: ZimmerVorschlagEingabe): ZimmerVorschlag {
  const { zimmer, zuordnungen, vertraege, verteilung } = eingabe;
  const stichtag = alsDatum(eingabe.stichtag) ?? "";
  // A wrong key date must not look like "no tenancy running": the caller validates it, here it is a programming error
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stichtag)) throw new RangeError(`Ungültiger Stichtag: ${String(eingabe.stichtag)}`);
  const keinVorschlag = (grund: KeinVorschlagGrund, differenz?: number): ZimmerVorschlag =>
    differenz === undefined ? { status: "kein_vorschlag", grund } : { status: "kein_vorschlag", grund, differenz };

  const wohnung = inHundertstel(eingabe.wohnungsgroesse);
  if (wohnung === null) return keinVorschlag("wohnungsgroesse_fehlt");

  const einzelne = zimmer.filter(z => z.typ === "einzeln");
  if (einzelne.length < 2) return keinVorschlag("keine_wg");

  const flaechen = zimmer.map(z => inHundertstel(z.flaeche));
  if (flaechen.some(f => f === null)) return keinVorschlag("flaeche_passt_nicht");
  const hundertstel = new Map<string, number>(zimmer.map((z, i) => [z.id, flaechen[i] as number]));
  const summeAlle = flaechen.reduce<number>((a, b) => a + (b as number), 0);
  if (summeAlle !== wohnung) return keinVorschlag("flaeche_passt_nicht", (summeAlle - wohnung) / 100);

  const laufende = vertraege.filter(v => laeuft(v.beginn, v.ende, stichtag));
  if (laufende.length === 0) return keinVorschlag("kein_vertrag");
  const laufendeIds = new Set(laufende.map(v => v.id));

  // single room -> running tenancies it is assigned to on the key date (assignments to other rooms are ignored)
  const einzelIds = new Set(einzelne.map(z => z.id));
  const belegung = new Map<string, Set<string>>();
  for (const zuordnung of zuordnungen) {
    if (!einzelIds.has(zuordnung.zimmer_id) || !laufendeIds.has(zuordnung.mietverhaeltnis_id)) continue;
    if (!laeuft(zuordnung.gueltig_ab, zuordnung.gueltig_bis, stichtag)) continue;
    const vertragsIds = belegung.get(zuordnung.zimmer_id) ?? new Set<string>();
    vertragsIds.add(zuordnung.mietverhaeltnis_id);
    belegung.set(zuordnung.zimmer_id, vertragsIds);
  }
  if (Array.from(belegung.values()).some(ids => ids.size > 1)) return keinVorschlag("zimmer_mehrfach_belegt");

  const belegteVertraege = new Set<string>();
  belegung.forEach(ids => ids.forEach(id => belegteVertraege.add(id)));
  if (laufende.some(v => !belegteVertraege.has(v.id))) return keinVorschlag("vertrag_ohne_zimmer");

  const einzelHundertstel = einzelne.map(z => hundertstel.get(z.id) as number);
  const gemeinschaft = zimmer.filter(z => z.typ === "gemeinschaft").reduce((a, z) => a + (hundertstel.get(z.id) as number), 0);
  const effektiv = effektiveFlaechen(einzelHundertstel, gemeinschaft, verteilung);

  const jeVertrag = new Map<string, number>(laufende.map(v => [v.id, 0]));
  let leerstand = 0;
  einzelne.forEach((z, i) => {
    const vertragsId = Array.from(belegung.get(z.id) ?? [])[0];
    if (vertragsId === undefined) leerstand += effektiv[i];
    else jeVertrag.set(vertragsId, (jeVertrag.get(vertragsId) ?? 0) + effektiv[i]);
  });

  return {
    status: "vorschlag",
    vertraege: laufende.map(v => ({ mietverhaeltnisId: v.id, flaeche: (jeVertrag.get(v.id) ?? 0) / 100 })),
    leerstand: leerstand / 100,
  };
}
