/**
 * Häuser für die Auswahl im Wohnungsdialog, abgeleitet aus /api/wohnungen: wer Wohnungen, aber keine Häuser sehen darf,
 * bekommt von /api/haeuser nichts. Den Namen des Hauses kennt dieser Nutzer schon von seinen Wohnungen.
 */
export function haeuserAusWohnungen(
  wohnungen: readonly { haus_id?: string | null; Haeuser?: { name?: string | null } | { name?: string | null }[] | null }[],
): { id: string; name: string }[] {
  const haeuser = new Map<string, string>();
  for (const { haus_id, Haeuser } of wohnungen) {
    const name = (Array.isArray(Haeuser) ? Haeuser[0] : Haeuser)?.name;
    if (haus_id && name) haeuser.set(haus_id, name);
  }
  return [...haeuser].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "de-DE", { numeric: true }));
}
