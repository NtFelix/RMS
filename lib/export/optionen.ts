import { z } from 'zod';
import type { ExportTabellenName } from '@/lib/export/tabellen';

export const EXPORT_FORMATE = [
  { id: 'csv', label: 'CSV (ZIP-Archiv)', endung: 'zip' },
  { id: 'xlsx', label: 'Excel (eine Datei, ein Blatt je Tabelle)', endung: 'xlsx' },
  { id: 'json', label: 'JSON (zur Weiterverarbeitung)', endung: 'json' },
] as const;

export type ExportFormat = (typeof EXPORT_FORMATE)[number]['id'];

/** Worauf sich der Zeitraum bezieht */
export const EXPORT_ZEITRAUM_BEZUEGE = [
  { id: 'eintrag', label: 'Buchungs-, Ablese- und Abrechnungsdatum' },
  { id: 'erstellung', label: 'Erstellungsdatum in Mietevo' },
] as const;

export type ExportZeitraumBezug = (typeof EXPORT_ZEITRAUM_BEZUEGE)[number]['id'];

interface ExportKategorie {
  id: string;
  label: string;
  beschreibung: string;
  tabellen: readonly ExportTabellenName[];
}

export const EXPORT_KATEGORIEN = [
  { id: 'objekte', label: 'Häuser & Wohnungen', beschreibung: 'Adressen, Größen und Mieten', tabellen: ['Haeuser', 'Wohnungen'] },
  { id: 'mieter', label: 'Mieter', beschreibung: 'Kontaktdaten, Ein- und Auszug, Vorauszahlungen', tabellen: ['Mieter'] },
  { id: 'finanzen', label: 'Finanzen', beschreibung: 'Einnahmen und Ausgaben', tabellen: ['Finanzen'] },
  { id: 'betriebskosten', label: 'Betriebskosten', beschreibung: 'Abrechnungen und Einzelrechnungen', tabellen: ['Nebenkosten', 'Rechnungen'] },
  { id: 'zaehler', label: 'Zähler', beschreibung: 'Zähler und Ablesungen', tabellen: ['Zaehler', 'Zaehler_Ablesungen'] },
  { id: 'aufgaben', label: 'Aufgaben', beschreibung: 'Offene und erledigte Aufgaben', tabellen: ['Aufgaben'] },
] as const satisfies readonly ExportKategorie[];

export type ExportKategorieId = (typeof EXPORT_KATEGORIEN)[number]['id'];

export const EXPORT_KATEGORIE_IDS = EXPORT_KATEGORIEN.map((kategorie) => kategorie.id);

/** Anfrage an POST /api/export. Tabellen und Spalten legt allein der Server fest, der Client wählt nur Kategorien. */
export const exportAnfrageSchema = z
  .strictObject({
    kategorien: z.array(z.enum(EXPORT_KATEGORIE_IDS)).min(1),
    format: z.enum(EXPORT_FORMATE.map((format) => format.id)),
    /** Zeitraum (YYYY-MM-DD, beide Grenzen eingeschlossen), jede Grenze ist einzeln möglich */
    von: z.iso.date().optional(),
    bis: z.iso.date().optional(),
    zeitraumNach: z.enum(EXPORT_ZEITRAUM_BEZUEGE.map((bezug) => bezug.id)),
    /** Namen von Haus, Wohnung, Mieter und Zähler als zusätzliche Spalten */
    zuordnungen: z.boolean(),
  })
  .refine(({ von, bis }) => !von || !bis || von <= bis, { path: ['bis'] });

export type ExportAnfrage = z.infer<typeof exportAnfrageSchema>;

export function tabellenZuKategorien(kategorien: readonly ExportKategorieId[]): ExportTabellenName[] {
  return EXPORT_KATEGORIEN.filter((kategorie) => kategorien.includes(kategorie.id)).flatMap((kategorie) => [
    ...kategorie.tabellen,
  ]);
}
