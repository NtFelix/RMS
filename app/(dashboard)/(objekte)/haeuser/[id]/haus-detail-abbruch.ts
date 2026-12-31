import { notFound, redirect } from "next/navigation";
import type { HausDetail, HausDetailErgebnis } from "@/lib/server/haus-detail";

/** Gemeinsame Behandlung der Fehlerfälle von ladeHausDetail für Haus- und Wohnungsseite. */
export function hausDetailOderAbbruch(ergebnis: HausDetailErgebnis): HausDetail | null {
  if (ergebnis.status === "keinZugriff") redirect("/unauthorized");
  if (ergebnis.status === "nichtGefunden") notFound();
  if (ergebnis.status === "fehler") return null;
  return ergebnis.detail;
}
