import { MIETER_PERSON_EMBED, mitPersonenfeldern, personAnzeigename, type Person } from '@/lib/personen';

export type ExportZeile = Record<string, unknown>;

export interface ExportTabelle {
  /** Bezeichnung für Fehlermeldungen an den Nutzer */
  label: string;
  /** Ausgabespalten in fester Reihenfolge. IDs, Organisations- und Bearbeiterspalten gehören nicht in den Export. */
  spalten: readonly string[];
  /** PostgREST-Select, wenn er von `spalten` abweicht */
  select?: string;
  /** Bildet eine gelesene Zeile auf die Ausgabespalten ab, wenn die Werte nicht direkt in der Zeile stehen */
  abbilden?: (zeile: ExportZeile) => ExportZeile;
  /** Zusätzliche Spalten mit den Namen der verknüpften Objekte (keine IDs) */
  zuordnungen?: {
    spalten: readonly string[];
    select: string;
    abbilden: (zeile: ExportZeile) => ExportZeile;
  };
  /**
   * Spalten für den Zeitraumfilter nach fachlichem Datum: eine Zeile zählt, wenn `ende` >= von und `beginn` <= bis
   * ist. Tabellen ohne diese Angabe werden dann immer vollständig exportiert. `select` bettet die Tabelle ein, aus der
   * die Datumsspalten stammen.
   */
  zeitraum?: { beginn: string; ende: string; select?: string };
  /**
   * Spalte mit dem Erstellungsdatum, Standard "erstellt_am". Diese Spalte kam erst im Juni 2026 dazu, ältere Zeilen
   * tragen dort den Zeitpunkt der Migration. Wo es ein älteres, echtes Erstellungsdatum gibt, wird dieses genutzt.
   */
  erstellung?: string;
}

interface MitName {
  name?: string | null;
}
type ZuWohnung = (MitName & { haus?: MitName | null }) | null | undefined;

const WOHNUNG_EMBED = 'zu_wohnung:Wohnungen(name, haus:Haeuser(name))';
const HAUS_EMBED = 'zu_haus:Haeuser(name)';

const wohnungUndHaus = (wohnung: ZuWohnung): ExportZeile => ({ haus: wohnung?.haus?.name, wohnung: wohnung?.name });

const ZUORDNUNG_WOHNUNG = {
  spalten: ['haus', 'wohnung'],
  select: WOHNUNG_EMBED,
  abbilden: (zeile: ExportZeile) => wohnungUndHaus(zeile.zu_wohnung as ZuWohnung),
} as const;

const ZUORDNUNG_HAUS = {
  spalten: ['haus'],
  select: HAUS_EMBED,
  abbilden: (zeile: ExportZeile) => ({ haus: (zeile.zu_haus as MitName | null)?.name }),
} as const;

/**
 * Tabellen des Datenexports. Jede Spalte muss in der Datenbank existieren: Fehlt eine, scheitert die Abfrage der
 * ganzen Tabelle und damit der Export. "profiles" fehlt bewusst (sensible Kontodaten).
 */
export const EXPORT_TABELLEN = {
  Aufgaben: {
    label: 'Aufgaben',
    spalten: ['ist_erledigt', 'name', 'beschreibung', 'faelligkeitsdatum', 'erstellungsdatum', 'aenderungsdatum'],
    erstellung: 'erstellungsdatum',
  },
  Finanzen: {
    label: 'Finanzen',
    spalten: ['name', 'datum', 'betrag', 'ist_einnahmen', 'notiz', 'tags'],
    zuordnungen: ZUORDNUNG_WOHNUNG,
    zeitraum: { beginn: 'datum', ende: 'datum' },
  },
  Haeuser: {
    label: 'Häuser',
    spalten: ['plz', 'ort', 'name', 'strasse', 'groesse', 'wohnungen_gesamt'],
  },
  Mieter: {
    label: 'Mieter',
    spalten: ['name', 'einzug', 'auszug', 'email', 'telefonnummer', 'notiz', 'nebenkosten'],
    // GH-30: name, email und telefonnummer stehen in "Personen" und kommen über die eingebettete Person.
    select: `einzug, auszug, notiz, nebenkosten, ${MIETER_PERSON_EMBED}`,
    abbilden: (zeile) =>
      mitPersonenfeldern(zeile as { person?: Person | Person[] | null }) as unknown as ExportZeile,
    zuordnungen: ZUORDNUNG_WOHNUNG,
  },
  Nebenkosten: {
    label: 'Nebenkosten',
    spalten: [
      'startdatum', 'enddatum', 'nebenkostenart', 'betrag', 'berechnungsart', 'zaehlerkosten', 'zaehlerverbrauch',
      'vorauszahlungs_art', 'rechenbasis',
    ],
    zuordnungen: ZUORDNUNG_HAUS,
    zeitraum: { beginn: 'startdatum', ende: 'enddatum' },
  },
  Rechnungen: {
    label: 'Rechnungen',
    spalten: ['name', 'betrag'],
    zuordnungen: {
      spalten: ['mieter', 'abrechnung_startdatum', 'abrechnung_enddatum'],
      select: 'zu_mieter:Mieter(person:Personen!fk_mieter_person(vorname, nachname)), zu_abrechnung:Nebenkosten(startdatum, enddatum)',
      abbilden: (zeile) => {
        const mieter = zeile.zu_mieter as { person?: Pick<Person, 'vorname' | 'nachname'> | null } | null;
        const abrechnung = zeile.zu_abrechnung as { startdatum: string | null; enddatum: string | null } | null;
        return {
          mieter: personAnzeigename(mieter?.person),
          abrechnung_startdatum: abrechnung?.startdatum,
          abrechnung_enddatum: abrechnung?.enddatum,
        };
      },
    },
    // Rechnungen haben kein eigenes Datum, es gilt der Zeitraum ihrer Abrechnung.
    zeitraum: {
      beginn: 'im_zeitraum.startdatum',
      ende: 'im_zeitraum.enddatum',
      select: 'im_zeitraum:Nebenkosten!inner(startdatum, enddatum)',
    },
  },
  Zaehler: {
    label: 'Zähler',
    spalten: ['custom_id', 'zaehler_typ', 'einheit', 'ist_aktiv', 'eichungsdatum', 'erstellungsdatum', 'kommentar'],
    erstellung: 'erstellungsdatum',
    zuordnungen: ZUORDNUNG_WOHNUNG,
  },
  Zaehler_Ablesungen: {
    label: 'Zählerablesungen',
    spalten: ['ablese_datum', 'zaehlerstand', 'verbrauch', 'kommentar'],
    zuordnungen: {
      spalten: ['zaehler', 'zaehler_typ', 'haus', 'wohnung'],
      select: `zu_zaehler:Zaehler(custom_id, zaehler_typ, ${WOHNUNG_EMBED})`,
      abbilden: (zeile) => {
        const zaehler = zeile.zu_zaehler as
          { custom_id?: string | null; zaehler_typ?: string | null; zu_wohnung?: ZuWohnung } | null;
        return { zaehler: zaehler?.custom_id, zaehler_typ: zaehler?.zaehler_typ, ...wohnungUndHaus(zaehler?.zu_wohnung) };
      },
    },
    zeitraum: { beginn: 'ablese_datum', ende: 'ablese_datum' },
  },
  Wohnungen: {
    label: 'Wohnungen',
    spalten: ['groesse', 'name', 'miete'],
    zuordnungen: ZUORDNUNG_HAUS,
  },
} as const satisfies Record<string, ExportTabelle>;

export type ExportTabellenName = keyof typeof EXPORT_TABELLEN;
