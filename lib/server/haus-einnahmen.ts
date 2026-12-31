import { unstable_rethrow } from "next/navigation";
import { ladeAlleSeiten } from "@/lib/server/alle-seiten";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { hasPermission } from "@/lib/permissions";
import { getTodayISOString } from "@/utils/date-calculations";
import { einnahmenProMonat, letzteMonate, verlaufBeginn, type VerlaufMonat } from "@/lib/haus-verlauf";

export type HausEinnahmen =
  | { status: "ok"; monate: VerlaufMonat[]; summen: number[] }
  | { status: "keinZugriff" }
  | { status: "fehler" };

/**
 * Gebuchte Einnahmen (Finanzen mit `ist_einnahmen`) der Wohnungen eines Hauses, je Monat der letzten 12. Nur mit
 * finanzen:ansehen. Der Aufrufer hat den Zugriff auf das Haus bereits über ladeHausDetail geprüft. Wird nicht
 * gecacht und nicht awaited weitergereicht, damit die Karte nachstreamt, statt die Seite zu blockieren.
 */
export async function ladeHausEinnahmen(hausId: string): Promise<HausEinnahmen> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    if (!(await hasPermission("finanzen", "ansehen"))) return { status: "keinZugriff" };

    const monate = letzteMonate(getTodayISOString());
    const { data: zeilen, error } = await ladeAlleSeiten<{ datum: string | null; betrag: number | string | null }>((von, bis) =>
      supabase
        .from("Finanzen")
        .select("datum,betrag,Wohnungen!inner(haus_id)")
        .eq("Wohnungen.haus_id", hausId)
        .eq("ist_einnahmen", true)
        .gte("datum", verlaufBeginn(monate))
        .order("datum")
        .order("id")
        .range(von, bis),
    );
    if (error) {
      console.error("ladeHausEinnahmen: Einnahmen konnten nicht geladen werden:", error);
      return { status: "fehler" };
    }

    return { status: "ok", monate, summen: einnahmenProMonat(zeilen, monate) };
  } catch (error) {
    // Weiterleitungen (z. B. nicht angemeldet) dürfen nicht geschluckt werden
    unstable_rethrow(error);
    console.error("ladeHausEinnahmen: unerwarteter Fehler:", error);
    return { status: "fehler" };
  }
}
