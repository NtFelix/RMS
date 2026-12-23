/**
 * Auflösung der Vorlagen-Variablen (Mention-Nodes im TipTap-JSON) auf konkrete Werte.
 *
 * Die Auflösung erfolgt ausschließlich über die Registry-ID (z. B. "mieter.name"),
 * nicht über das Label. Nicht auflösbare Variablen liefern `null`; der Aufrufer
 * entscheidet dann, wie der Platzhalter dargestellt wird.
 */
import { GERMAN_MONTHS } from '@/lib/constants';
import { isoToGermanDate } from '@/utils/date-calculations';
import { formatCurrency } from '@/utils/format';

export interface VorlagenPerson {
  anrede?: string | null;
  vorname?: string | null;
  nachname?: string | null;
  name?: string | null;
  email?: string | null;
  telefonnummer?: string | null;
}

/** Bei `wohnung` und `vermieter` heißt ein fehlendes Feld (undefined): hier nicht bekannt, Ausgabe als [Label]. */
export interface VorlagenKontext {
  /** `personen`: alle Personen eines gemeinsamen Mietverhältnisses, wenn die Mail an mehrere geht. */
  mieter?: (VorlagenPerson & { personen?: VorlagenPerson[] }) | null;
  wohnung?: { bezeichnung?: string | null } | null;
  vermieter?: {
    name?: string | null;
    vorname?: string | null;
    nachname?: string | null;
    adresse?: string | null;
  } | null;
  /** Nur beim Versand einer Nebenkostenabrechnung (GH-23). Daten als YYYY-MM-DD. */
  abrechnung?: {
    startdatum: string;
    enddatum: string;
    /** Positiv = Nachzahlung, negativ = Guthaben */
    ergebnis: number;
  } | null;
  /** Nur beim Versand einer Nebenkostenabrechnung; `erhoehung` nur, wenn eine angekündigt wird. */
  vorauszahlung?: {
    alterBetrag: number;
    erhoehung?: { neuerBetrag: number; abDatum: string } | null;
  } | null;
  heute?: Date;
}

type MieterKontext = NonNullable<VorlagenKontext['mieter']>;

function trimmen(wert: string | null | undefined): string {
  return typeof wert === 'string' ? wert.trim() : '';
}

/** Bekanntes Feld getrimmt (auch leer), `null` wenn der Kontext es nicht kennt. */
function wennBekannt(wert: string | null | undefined): string | null {
  return wert === undefined ? null : trimmen(wert);
}

/** Feld je Person, bei mehreren Personen mit Komma verbunden; Personen ohne Wert entfallen. */
function jePerson(mieter: MieterKontext, feld: (person: VorlagenPerson) => string): string {
  const personen = mieter.personen?.length ? mieter.personen : [mieter];
  return personen.map(feld).filter(Boolean).join(', ');
}

/** "Vorname Nachname"; fällt auf das Feld `name` zurück, wenn beide Teile fehlen (Altdaten). */
function anzeigename(mieter: VorlagenPerson): string {
  const teile = [trimmen(mieter.vorname), trimmen(mieter.nachname)].filter(Boolean);
  if (teile.length > 0) return teile.join(' ');
  return trimmen(mieter.name);
}

/**
 * Vollständige Briefanrede ohne abschließendes Komma.
 * - Frau mit Nachname: "Sehr geehrte Frau <Nachname>"
 * - Herr mit Nachname: "Sehr geehrter Herr <Nachname>"
 * - sonst: "Guten Tag <Anzeigename>" bzw. "Guten Tag", wenn kein Name gepflegt ist.
 * Altdaten (Anrede keine_angabe, ganzer Name im Nachnamen) ergeben "Guten Tag <ganzer Name>".
 * Mehrere Personen: "Sehr geehrte Frau A, sehr geehrter Herr B".
 */
export function anredeVoll(mieter: VorlagenKontext['mieter']): string {
  if (!mieter) return 'Guten Tag';
  if (mieter.personen?.length) {
    return mieter.personen
      .map(person => anredeVoll(person))
      .map((text, index) => (index === 0 ? text : text.charAt(0).toLowerCase() + text.slice(1)))
      .join(', ');
  }

  const anrede = trimmen(mieter.anrede).toLowerCase();
  const nachname = trimmen(mieter.nachname);

  if (nachname && anrede === 'frau') return `Sehr geehrte Frau ${nachname}`;
  if (nachname && anrede === 'herr') return `Sehr geehrter Herr ${nachname}`;

  const name = anzeigename(mieter);
  return name ? `Guten Tag ${name}` : 'Guten Tag';
}

function anredeKurz(mieter: VorlagenPerson): string {
  const anrede = trimmen(mieter.anrede).toLowerCase();
  if (anrede === 'frau') return 'Frau';
  if (anrede === 'herr') return 'Herr';
  // keine_angabe oder nicht gepflegt: leerer Text (bekanntes, aber leeres Feld)
  return '';
}

/**
 * Variablen, die loeseVariable beim Versand tatsaechlich aufloest. Bedingungen duerfen nur diese verwenden: eine
 * Bedingung auf eine nie aufgeloeste Variable wuerde ihren Block sonst stillschweigend immer weglassen.
 */
export const AUFLOESBARE_VARIABLEN: ReadonlySet<string> = new Set([
  'mieter.name',
  'mieter.vorname',
  'mieter.nachname',
  'mieter.anrede',
  'mieter.anrede_voll',
  'mieter.email',
  'mieter.telefon',
  'datum.heute',
  'datum.monat',
  'datum.jahr',
  'vermieter.name',
  'vermieter.vorname',
  'vermieter.nachname',
]);

/** Zusätzlich auflösbar beim Versand einer Nebenkostenabrechnung (Vorlagen vom Typ Betriebskostenabrechnung). */
export const AUFLOESBARE_ABRECHNUNG_VARIABLEN: ReadonlySet<string> = new Set([
  ...AUFLOESBARE_VARIABLEN,
  'wohnung.bezeichnung',
  'vermieter.adresse',
  'abrechnung.zeitraum',
  'abrechnung.nachzahlung',
  'abrechnung.guthaben',
  'vorauszahlung.alter_betrag',
  'vorauszahlung.neuer_betrag',
  'vorauszahlung.ab_datum',
]);

/** Betrag als Text, leer wenn er nicht (mindestens einen Cent) positiv ist. */
function positiverBetrag(betrag: number): string {
  return Math.round(betrag * 100) > 0 ? formatCurrency(betrag) : '';
}

/**
 * Löst eine Variable anhand ihrer Registry-ID auf.
 * Liefert `null`, wenn die ID unbekannt ist oder es keinen Mieter-/Vermieter-Kontext gibt (Ausgabe dann als [Label]).
 * Ein bekanntes, aber leeres Feld (z. B. keine E-Mail hinterlegt) ergibt einen leeren Text, damit im versendeten
 * Text kein Platzhalter steht; mit einem bedingten Block "ist leer" lässt sich darauf reagieren.
 */
export function loeseVariable(id: string, kontext: VorlagenKontext): string | null {
  switch (id) {
    case 'mieter.name': {
      if (!kontext.mieter) return null;
      return jePerson(kontext.mieter, anzeigename);
    }
    case 'mieter.vorname':
      return kontext.mieter ? jePerson(kontext.mieter, p => trimmen(p.vorname)) : null;
    case 'mieter.nachname':
      return kontext.mieter ? jePerson(kontext.mieter, p => trimmen(p.nachname)) : null;
    case 'mieter.anrede':
      return kontext.mieter ? jePerson(kontext.mieter, anredeKurz) : null;
    case 'mieter.anrede_voll':
      return kontext.mieter ? anredeVoll(kontext.mieter) : null;
    case 'mieter.email':
      return kontext.mieter ? jePerson(kontext.mieter, p => trimmen(p.email)) : null;
    case 'mieter.telefon':
      return kontext.mieter ? jePerson(kontext.mieter, p => trimmen(p.telefonnummer)) : null;
    case 'datum.heute':
      return (kontext.heute ?? new Date()).toLocaleDateString('de-DE');
    case 'datum.monat':
      return GERMAN_MONTHS[(kontext.heute ?? new Date()).getMonth()];
    case 'datum.jahr':
      return String((kontext.heute ?? new Date()).getFullYear());
    case 'wohnung.bezeichnung':
      return wennBekannt(kontext.wohnung?.bezeichnung);
    case 'vermieter.name':
      return wennBekannt(kontext.vermieter?.name);
    case 'vermieter.vorname':
      return wennBekannt(kontext.vermieter?.vorname);
    case 'vermieter.nachname':
      return wennBekannt(kontext.vermieter?.nachname);
    case 'vermieter.adresse':
      return wennBekannt(kontext.vermieter?.adresse);
    case 'abrechnung.zeitraum':
      return kontext.abrechnung
        ? `${isoToGermanDate(kontext.abrechnung.startdatum)} – ${isoToGermanDate(kontext.abrechnung.enddatum)}`
        : null;
    // Genau eines von beiden ist gefüllt, das andere bleibt leer (für bedingte Blöcke)
    case 'abrechnung.nachzahlung':
      return kontext.abrechnung ? positiverBetrag(kontext.abrechnung.ergebnis) : null;
    case 'abrechnung.guthaben':
      return kontext.abrechnung ? positiverBetrag(-kontext.abrechnung.ergebnis) : null;
    case 'vorauszahlung.alter_betrag':
      return kontext.vorauszahlung ? formatCurrency(kontext.vorauszahlung.alterBetrag) : null;
    // Ohne angekündigte Erhöhung leer: „ist ausgefüllt“ blendet den Absatz dann aus
    case 'vorauszahlung.neuer_betrag':
      if (!kontext.vorauszahlung) return null;
      return kontext.vorauszahlung.erhoehung ? formatCurrency(kontext.vorauszahlung.erhoehung.neuerBetrag) : '';
    case 'vorauszahlung.ab_datum':
      if (!kontext.vorauszahlung) return null;
      return kontext.vorauszahlung.erhoehung ? isoToGermanDate(kontext.vorauszahlung.erhoehung.abDatum) : '';
    default:
      return null;
  }
}
