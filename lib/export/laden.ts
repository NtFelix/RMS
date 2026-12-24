import type { createSupabaseServerClient } from '@/lib/supabase-server';
import { EXPORT_TABELLEN, type ExportTabelle, type ExportTabellenName, type ExportZeile } from '@/lib/export/tabellen';

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const SEITENGROESSE = 1000;

/** null = kein Filter nötig, sonst nur Zeilen zu diesen Häusern/Wohnungen */
export interface ExportScope {
  haeuserIds: string[] | null;
  wohnungIds: string[] | null;
}

/** Eine Tabelle konnte nicht gelesen werden. Der Export bricht dann ab, statt eine unvollständige Datei zu liefern. */
export class ExportLadeFehler extends Error {
  constructor(readonly label: string) {
    super(`Export: ${label} konnte nicht gelesen werden`);
    this.name = 'ExportLadeFehler';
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
  seite: (nachId: string | null) => PromiseLike<SeitenAntwort>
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

/** Liest die Tabellen vollständig und bildet sie auf ihre Ausgabespalten ab. */
export async function ladeExportdaten(
  supabase: SupabaseServerClient,
  tabellen: readonly ExportTabellenName[],
  scope: ExportScope
): Promise<Partial<Record<ExportTabellenName, ExportZeile[]>>> {
  const [mieterIds, zaehlerIds] = await Promise.all([
    ladeIdsZuWohnungen(supabase, 'Mieter', scope.wohnungIds),
    ladeIdsZuWohnungen(supabase, 'Zaehler', scope.wohnungIds),
  ]);
  const erlaubteIds = { haeuser: scope.haeuserIds, wohnungen: scope.wohnungIds, mieter: mieterIds, zaehler: zaehlerIds };

  const eintraege = await Promise.all(
    tabellen.map(async (name) => {
      const tabelle: ExportTabelle = EXPORT_TABELLEN[name];
      const filter = SCOPE_FILTER[name];
      const ids = filter ? erlaubteIds[filter.ids] : null;

      const zeilen = await ladeAlleZeilen(tabelle.label, (nachId) => {
        let abfrage = supabase.from(name).select(`id,${tabelle.select ?? tabelle.spalten.join(',')}`);
        if (filter && ids !== null) abfrage = abfrage.in(filter.spalte, ids);
        if (nachId) abfrage = abfrage.gt('id', nachId);
        return abfrage.order('id').limit(SEITENGROESSE);
      });

      return [
        name,
        zeilen.map((zeile) => {
          const quelle = tabelle.abbilden ? tabelle.abbilden(zeile) : zeile;
          return Object.fromEntries(tabelle.spalten.map((spalte) => [spalte, quelle[spalte] ?? null]));
        }),
      ] as const;
    })
  );
  return Object.fromEntries(eintraege);
}
