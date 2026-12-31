/** Same limit as the check constraint on Haeuser.wohnungen_gesamt */
const MAX_WOHNUNGEN_GESAMT = 10000;

/**
 * Parses the optional manual number of apartments of a house (Haeuser.wohnungen_gesamt).
 * Empty means "count the created apartments" and gives null.
 */
export function parseWohnungenGesamt(value: unknown): { value: number | null } | { error: string } {
  const text = String(value ?? '').trim();
  if (!text) return { value: null };
  const anzahl = /^\d+$/.test(text) ? Number(text) : NaN;
  if (!(anzahl >= 1 && anzahl <= MAX_WOHNUNGEN_GESAMT)) {
    return { error: 'Bitte geben Sie bei „Wohnungen“ eine ganze Zahl ab 1 ein oder lassen Sie das Feld leer.' };
  }
  return { value: anzahl };
}
