import { addDays, format, parseISO } from 'date-fns';
import type { createSupabaseServerClient } from '@/lib/supabase-server';
import type { ExportZeitraumBezug } from '@/lib/export/optionen';
import { EXPORT_TABELLEN, type ExportTabelle, type ExportTabellenName, type ExportZeile } from '@/lib/export/tabellen';
import { APP_TIME_ZONE } from '@/utils/date-calculations';

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const SEITENGROESSE = 1000;

/** null = kein Filter nötig, sonst nur Zeilen zu diesen Häusern/Wohnungen */
export interface ExportScope {
  haeuserIds: string[] | null;
  wohnungIds: string[] | null;
}

export interface ExportAuswahl {
  tabellen: readonly ExportTabellenName[];
  zuordnungen: boolean;
  /** Grenzen eingeschlossen (YYYY-MM-DD) */
  von?: string;
  bis?: string;
  zeitraumNach: ExportZeitraumBezug;
  /** Obergrenze über alle Tabellen zusammen */
  maxZeilen: number;
}

/** Fertige Tabelle für die Ausgabe: Spaltenreihenfolge und Zeilen */
export interface ExportErgebnis {
  name: ExportTabellenName;
  label: string;
  spalten: string[];
  zeilen: ExportZeile[];
}

/** Eine Tabelle konnte nicht gelesen werden. Der Export bricht dann ab, statt eine unvollständige Datei zu liefern. */
export class ExportLadeFehler extends Error {
  constructor(readonly label: string) {
    super(`Export: ${label} konnte nicht gelesen werden`);
    this.name = 'ExportLadeFehler';
  }
}

/** Der Export ist zu groß für das Format; die Meldung ist für den Nutzer bestimmt. */
export class ExportUmfangFehler extends Error {
  constructor(maxZeilen: number) {
    super(
      `Der Export umfasst mehr als ${maxZeilen.toLocaleString('de-DE')} Einträge und ist für dieses Format zu groß. ` +
        'Bitte exportieren Sie die Bereiche einzeln oder grenzen Sie den Zeitraum ein.'
    );
    this.name = 'ExportUmfangFehler';
  }
}

interface SeitenAntwort {
  data: unknown[] | null;
  error: { message: string; code?: string } | null;
}

/**
 * Liest alle Zeilen seitenweise. PostgREST liefert je Abfrage höchstens max_rows Zeilen (Standard 1000) und meldet
 * das Abschneiden nicht. Ende ist erst eine leere Seite, damit auch ein kleineres max_rows nichts abschneidet.
 *
 * Jede Seite beginnt nach der letzten gelesenen id statt an einer Position. Sonst rutschen Zeilen durch, wenn während
 * des Exports eine bereits gelesene Zeile gelöscht wird. `seite` muss deshalb "id" mitlesen und danach sortieren.
 */
export async function ladeAlleZeilen(
  label: string,
  seite: (nachId: string | null) => PromiseLike<SeitenAntwort>,
  beiSeite?: (anzahl: number) => void
): Promise<ExportZeile[]> {
  const zeilen: ExportZeile[] = [];
  let nachId: string | null = null;
  for (;;) {
    const { data, error } = await seite(nachId);
    if (error || !data) {
      console.error('Datenexport: Abfrage für %s fehlgeschlagen', label, error?.code, error?.message);
      throw new ExportLadeFehler(label);
    }
    if (data.length === 0) return zeilen;
    beiSeite?.(data.length);
    zeilen.push(...(data as ExportZeile[]));
    const letzteId = zeilen[zeilen.length - 1].id;
    // Ohne id käme dieselbe Seite endlos wieder.
    if (typeof letzteId !== 'string') throw new ExportLadeFehler(label);
    nachId = letzteId;
  }
}

/** Fremdschlüsselspalte, über die eine Tabelle auf die erlaubten Objekte eingeschränkt wird */
const SCOPE_FILTER: Partial<Record<ExportTabellenName, { spalte: string; ids: 'haeuser' | 'wohnungen' | 'mieter' | 'zaehler' }>> = {
  Haeuser: { spalte: 'id', ids: 'haeuser' },
  Wohnungen: { spalte: 'haus_id', ids: 'haeuser' },
  Nebenkosten: { spalte: 'haeuser_id', ids: 'haeuser' },
  Mieter: { spalte: 'wohnung_id', ids: 'wohnungen' },
  Finanzen: { spalte: 'wohnung_id', ids: 'wohnungen' },
  Zaehler: { spalte: 'wohnung_id', ids: 'wohnungen' },
  Zaehler_Ablesungen: { spalte: 'zaehler_id', ids: 'zaehler' },
  Rechnungen: { spalte: 'mieter_id', ids: 'mieter' },
};

async function ladeIdsZuWohnungen(
  supabase: SupabaseServerClient,
  tabelle: 'Mieter' | 'Zaehler',
  wohnungIds: string[] | null
): Promise<string[] | null> {
  if (wohnungIds === null) return null;
  const zeilen = await ladeAlleZeilen(EXPORT_TABELLEN[tabelle].label, (nachId) => {
    const abfrage = supabase.from(tabelle).select('id').in('wohnung_id', wohnungIds);
    return (nachId ? abfrage.gt('id', nachId) : abfrage).order('id').limit(SEITENGROESSE);
  });
  return zeilen.map((zeile) => zeile.id as string);
}

/** Tagesbeginn in deutscher Zeit. Die Datenbank rechnet die Zeitzone samt Sommerzeit selbst um. */
const tagesbeginn = (tag: string) => `${tag} 00:00 ${APP_TIME_ZONE}`;

const folgetag = (tag: string) => format(addDays(parseISO(tag), 1), 'yyyy-MM-dd');

/** Ausgabespalten einer Tabelle, mit Zuordnungen stehen deren Spalten hinten (die übrigen behalten ihre Position). */
function ausgabeSpalten(tabelle: ExportTabelle, zuordnungen: boolean): string[] {
  return [...tabelle.spalten, ...((zuordnungen && tabelle.zuordnungen?.spalten) || [])];
}

/** Ergebnis ohne Datenzugriff: Kopfzeilen ohne Zeilen */
export function leeresErgebnis({ tabellen, zuordnungen }: ExportAuswahl): ExportErgebnis[] {
  return tabellen.map((name) => ({
    name,
    label: EXPORT_TABELLEN[name].label,
    spalten: ausgabeSpalten(EXPORT_TABELLEN[name], zuordnungen),
    zeilen: [],
  }));
}

/** Liest die gewählten Tabellen vollständig und bildet sie auf ihre Ausgabespalten ab. */
export async function ladeExportdaten(
  supabase: SupabaseServerClient,
  auswahl: ExportAuswahl,
  scope: ExportScope
): Promise<ExportErgebnis[]> {
  const { tabellen, zuordnungen, von, bis, zeitraumNach, maxZeilen } = auswahl;
  // Die Tabellen werden parallel gelesen; über der Grenze hört jede nach ihrer laufenden Seite auf.
  let gelesen = 0;
  const pruefeUmfang = (anzahl: number) => {
    gelesen += anzahl;
    if (gelesen > maxZeilen) throw new ExportUmfangFehler(maxZeilen);
  };
  const [mieterIds, zaehlerIds] = await Promise.all([
    tabellen.includes('Rechnungen') ? ladeIdsZuWohnungen(supabase, 'Mieter', scope.wohnungIds) : null,
    tabellen.includes('Zaehler_Ablesungen') ? ladeIdsZuWohnungen(supabase, 'Zaehler', scope.wohnungIds) : null,
  ]);
  const erlaubteIds = { haeuser: scope.haeuserIds, wohnungen: scope.wohnungIds, mieter: mieterIds, zaehler: zaehlerIds };

  return Promise.all(
    leeresErgebnis(auswahl).map(async (ergebnis) => {
      const { name, spalten } = ergebnis;
      const tabelle: ExportTabelle = EXPORT_TABELLEN[name];
      const zuordnung = zuordnungen ? tabelle.zuordnungen : undefined;
      const nachErstellung = zeitraumNach === 'erstellung';
      const zeitraum = !nachErstellung && (von || bis) ? tabelle.zeitraum : undefined;
      const erstellung = nachErstellung ? (tabelle.erstellung ?? 'erstellt_am') : undefined;
      const filter = SCOPE_FILTER[name];
      const ids = filter ? erlaubteIds[filter.ids] : null;
      const select = ['id', tabelle.select ?? tabelle.spalten.join(','), zuordnung?.select, zeitraum?.select]
        .filter(Boolean)
        .join(',');

      const zeilen = await ladeAlleZeilen(tabelle.label, (nachId) => {
        let abfrage = supabase.from(name).select(select);
        if (filter && ids !== null) abfrage = abfrage.in(filter.spalte, ids);
        if (zeitraum && von) abfrage = abfrage.gte(zeitraum.ende, von);
        if (zeitraum && bis) abfrage = abfrage.lte(zeitraum.beginn, bis);
        if (erstellung && von) abfrage = abfrage.gte(erstellung, tagesbeginn(von));
        // Zeitstempel: der letzte Tag zählt ganz, deshalb "vor dem Folgetag"
        if (erstellung && bis) abfrage = abfrage.lt(erstellung, tagesbeginn(folgetag(bis)));
        if (nachId) abfrage = abfrage.gt('id', nachId);
        return abfrage.order('id').limit(SEITENGROESSE);
      }, pruefeUmfang);

      return {
        ...ergebnis,
        zeilen: zeilen.map((zeile) => {
          const werte = { ...(tabelle.abbilden ? tabelle.abbilden(zeile) : zeile), ...zuordnung?.abbilden(zeile) };
          return Object.fromEntries(spalten.map((spalte) => [spalte, (werte as ExportZeile)[spalte] ?? null]));
        }),
      };
    })
  );
}
