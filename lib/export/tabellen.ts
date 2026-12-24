import { MIETER_PERSON_EMBED, mitPersonenfeldern, type Person } from '@/lib/personen';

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
}

/**
 * Tabellen des Datenexports. Jede Spalte muss in der Datenbank existieren: Fehlt eine, scheitert die Abfrage der
 * ganzen Tabelle und damit der Export. "profiles" fehlt bewusst (sensible Kontodaten).
 */
export const EXPORT_TABELLEN = {
  Aufgaben: {
    label: 'Aufgaben',
    spalten: ['ist_erledigt', 'name', 'beschreibung', 'faelligkeitsdatum', 'erstellungsdatum', 'aenderungsdatum'],
  },
  Finanzen: {
    label: 'Finanzen',
    spalten: ['name', 'datum', 'betrag', 'ist_einnahmen', 'notiz', 'tags'],
  },
  Haeuser: {
    label: 'Häuser',
    spalten: ['plz', 'ort', 'name', 'strasse', 'groesse'],
  },
  Mieter: {
    label: 'Mieter',
    spalten: ['name', 'einzug', 'auszug', 'email', 'telefonnummer', 'notiz', 'nebenkosten'],
    // GH-30: name, email und telefonnummer stehen in "Personen" und kommen über die eingebettete Person.
    select: `einzug, auszug, notiz, nebenkosten, ${MIETER_PERSON_EMBED}`,
    abbilden: (zeile) =>
      mitPersonenfeldern(zeile as { person?: Person | Person[] | null }) as unknown as ExportZeile,
  },
  Nebenkosten: {
    label: 'Nebenkosten',
    spalten: [
      'startdatum', 'enddatum', 'nebenkostenart', 'betrag', 'berechnungsart', 'zaehlerkosten', 'zaehlerverbrauch',
      'vorauszahlungs_art', 'rechenbasis',
    ],
  },
  Rechnungen: {
    label: 'Rechnungen',
    spalten: ['name', 'betrag'],
  },
  Zaehler: {
    label: 'Zähler',
    spalten: ['custom_id', 'zaehler_typ', 'einheit', 'ist_aktiv', 'eichungsdatum', 'erstellungsdatum', 'kommentar'],
  },
  Zaehler_Ablesungen: {
    label: 'Zählerablesungen',
    spalten: ['ablese_datum', 'zaehlerstand', 'verbrauch', 'kommentar'],
  },
  Wohnungen: {
    label: 'Wohnungen',
    spalten: ['groesse', 'name', 'miete'],
  },
} as const satisfies Record<string, ExportTabelle>;

export type ExportTabellenName = keyof typeof EXPORT_TABELLEN;

export const EXPORT_TABELLEN_NAMEN = Object.keys(EXPORT_TABELLEN) as ExportTabellenName[];
