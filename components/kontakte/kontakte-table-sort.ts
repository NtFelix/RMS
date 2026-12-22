import type { KontaktZeile } from "@/app/kontakte-actions";

export type KontaktSortKey = "name" | "email" | "telefon" | "ort";
export type KontaktSortDirection = "asc" | "desc";

export const KONTAKT_SORT_OPTIONS: { value: KontaktSortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "email", label: "E-Mail" },
  { value: "telefon", label: "Telefon" },
  { value: "ort", label: "Ort" },
];

const collator = new Intl.Collator("de");

function sortWert(kontakt: KontaktZeile, key: KontaktSortKey): string {
  switch (key) {
    case "name":
      return `${kontakt.nachname ?? ""}\u0000${kontakt.vorname ?? ""}`;
    case "email":
      return kontakt.email ?? "";
    case "telefon":
      return kontakt.telefon ?? "";
    case "ort":
      return kontakt.ort ?? "";
  }
}

/** Sortiert eine Kopie der Liste. Leere Werte stehen in beiden Richtungen am Ende. */
export function sortiereKontakte(
  kontakte: KontaktZeile[],
  key: KontaktSortKey,
  direction: KontaktSortDirection
): KontaktZeile[] {
  const faktor = direction === "asc" ? 1 : -1;
  return [...kontakte].sort((a, b) => {
    const wertA = sortWert(a, key);
    const wertB = sortWert(b, key);
    const leerA = wertA.replace(/\u0000/g, "") === "";
    const leerB = wertB.replace(/\u0000/g, "") === "";
    if (leerA !== leerB) return leerA ? 1 : -1;
    return faktor * collator.compare(wertA, wertB);
  });
}
