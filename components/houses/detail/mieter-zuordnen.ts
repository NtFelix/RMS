import { mieterZusammenfuehrenAction } from "@/app/mietverhaeltnis-actions";
import type { HausDetailMieter } from "@/lib/server/haus-detail";

export const SYSTEMFEHLER = "Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es später erneut.";

/**
 * Ordnet weitere Mieter einem Vertrag zu, jeden ab seinem Einzug, frühestens ab Vertragsbeginn. Ein Fehler hält die anderen
 * nicht auf; zurück kommt je Person, die nicht zugeordnet wurde, eine Meldung.
 */
export async function mieterZuordnen(vertrag: { id: string; beginn: string }, mieter: readonly HausDetailMieter[]): Promise<string[]> {
  const fehler: string[] = [];
  // Nacheinander: die Datenbank sperrt den Vertrag je Aufruf
  for (const m of mieter) {
    const ab = m.einzug && m.einzug > vertrag.beginn ? m.einzug : vertrag.beginn;
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const ergebnis = await mieterZusammenfuehrenAction({ mieterId: m.id, zielMietverhaeltnisId: vertrag.id, datum: ab, rolle: "mitmieter" }).catch(() => null);
    if (!ergebnis?.success) fehler.push(`${m.name}: ${ergebnis?.error.message ?? SYSTEMFEHLER}`);
  }
  return fehler;
}
