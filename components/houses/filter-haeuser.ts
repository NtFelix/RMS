import type { House } from "@/components/tables/house-table";

/** Filter der Häuserseite (Belegung, Ort, Suche). Tabelle und Portfolio zeigen damit dieselben Häuser. */
export function filterHaeuser(
  haeuser: readonly House[],
  { filter, cityFilter = [], searchQuery }: { filter?: string; cityFilter?: readonly string[]; searchQuery?: string },
): House[] {
  const orte = new Set(cityFilter);
  const suche = searchQuery?.toLowerCase();
  return haeuser.filter((haus) => {
    if (filter === "full" && haus.freeApartments !== 0) return false;
    if (filter === "vacant" && !((haus.freeApartments ?? 0) > 0)) return false;
    if (orte.size > 0 && !(haus.ort && orte.has(haus.ort))) return false;
    if (!suche) return true;
    return [haus.name, haus.ort, haus.size, haus.rent, haus.pricePerSqm].some((wert) => wert?.toLowerCase().includes(suche));
  });
}
