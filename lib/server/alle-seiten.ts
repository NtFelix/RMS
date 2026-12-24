const SEITENGROESSE = 1000;
/** Obergrenze der Seiten (PostgREST liefert höchstens 1000 Zeilen pro Abfrage), schützt vor Endlosschleifen. */
const MAX_SEITEN = 20;

/**
 * Liest alle Zeilen einer Abfrage seitenweise. `seite` bekommt den Bereich (von, bis) für `.range()` und liefert das
 * Ergebnis der Abfrage; ein Fehler bricht ab und wird zurückgegeben. Die Abfrage muss eindeutig sortiert sein.
 */
export async function ladeAlleSeiten<T>(
  seite: (von: number, bis: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ data: T[]; error: unknown }> {
  const zeilen: T[] = [];
  for (let i = 0; i < MAX_SEITEN; i++) {
    const { data, error } = await seite(i * SEITENGROESSE, (i + 1) * SEITENGROESSE - 1);
    if (error) return { data: zeilen, error };
    zeilen.push(...(data ?? []));
    if ((data?.length ?? 0) < SEITENGROESSE) break;
  }
  return { data: zeilen, error: null };
}
