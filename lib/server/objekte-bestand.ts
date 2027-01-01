import { cache } from "react";
import { unstable_rethrow } from "next/navigation";
import { hasPermission } from "@/lib/permissions";
import { ladeAlleSeiten } from "@/lib/server/alle-seiten";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access";
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations";

type HausZeile = { id: string; name: string; ort: string | null };
type WohnungZeile = { id: string; name: string; haus_id: string | null; groesse: number | null; miete: number | null };
type BelegungZeile = { wohnung_id: string | null; einzug: string | null; auszug: string | null };

export interface BestandWohnung {
  id: string;
  name: string;
  hausId: string | null;
  /** 0 ohne Angabe */
  groesse: number;
  miete: number;
  belegt: boolean;
}

export interface ObjekteRechte {
  haeuserAnsehen: boolean;
  wohnungenAnsehen: boolean;
}

export type ObjekteBestand =
  | { status: "ok"; rechte: ObjekteRechte; haeuser: HausZeile[]; wohnungen: BestandWohnung[] }
  | { status: "keinRecht" }
  | { status: "fehler" };

/**
 * Häuser und Wohnungen samt Belegung, einmal pro Request: Grundlage der Kennzahlen in der Rail und der Auswertung,
 * damit beide dieselben Zahlen zeigen. Gefiltert wie die Seiten (get_accessible_haeuser_ids). Prüft die Leserechte
 * selbst: RLS trennt nur Organisationen. Was ohne wohnungen:ansehen bzw. haeuser:ansehen nicht zum Browser darf,
 * entscheiden die Aufrufer anhand von `rechte`.
 */
export const ladeObjekteBestand = cache(async (): Promise<ObjekteBestand> => {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const [haeuserAnsehen, wohnungenAnsehen, { data: accessibleIds, error: scopeError }] = await Promise.all([
      hasPermission("haeuser", "ansehen"),
      hasPermission("wohnungen", "ansehen"),
      supabase.rpc("get_accessible_haeuser_ids"),
    ]);
    if (!haeuserAnsehen && !wohnungenAnsehen) return { status: "keinRecht" };
    // Fail-closed wie lib/object-scope: ohne bekannten Objekt-Umfang keine Zahlen statt ungefilterter Zahlen
    if (scopeError) {
      console.error("ladeObjekteBestand: get_accessible_haeuser_ids fehlgeschlagen:", scopeError);
      return { status: "fehler" };
    }

    const umfang: string[] | null = accessibleIds ?? null;

    const [haeuserResult, wohnungenResult, mieterResult] = await Promise.all([
      ladeAlleSeiten<HausZeile>((von, bis) => {
        const q = supabase.from("Haeuser").select("id,name,ort");
        return (umfang ? q.in("id", umfang) : q).order("id").range(von, bis);
      }),
      ladeAlleSeiten<WohnungZeile>((von, bis) => {
        const q = supabase.from("Wohnungen").select("id,name,haus_id,groesse,miete");
        return (umfang ? q.in("haus_id", umfang) : q).order("id").range(von, bis);
      }),
      // Nur die Daten für den Status: kein Name, keine id (wie auf /wohnungen ohne mieter:ansehen)
      ladeAlleSeiten<BelegungZeile>((von, bis) =>
        supabase.from("Mieter").select("wohnung_id,einzug,auszug").order("id").range(von, bis),
      ),
    ]);
    // Fehlt ein Teil, wären die Zahlen falsch (ohne Mieter z. B. jede Wohnung frei): dann lieber gar keine
    const fehler = haeuserResult.error ?? wohnungenResult.error ?? mieterResult.error;
    if (fehler) {
      console.error("ladeObjekteBestand: Daten konnten nicht geladen werden:", fehler);
      return { status: "fehler" };
    }

    const heute = getTodayISOString();
    const aktuelle = pickCurrentTenantPerApartment(mieterResult.data, heute);

    return {
      status: "ok",
      rechte: { haeuserAnsehen, wohnungenAnsehen },
      haeuser: haeuserResult.data,
      wohnungen: wohnungenResult.data.map((w) => {
        const mieter = aktuelle.get(w.id);
        return {
          id: w.id,
          name: w.name,
          hausId: w.haus_id,
          groesse: Number(w.groesse) || 0,
          miete: Number(w.miete) || 0,
          belegt: !!mieter && isTenantActive(mieter.auszug, heute),
        };
      }),
    };
  } catch (error) {
    // Umleitungen (z. B. zum Login) durchreichen, nur echte Fehler abfangen
    unstable_rethrow(error);
    console.error("ladeObjekteBestand:", error);
    return { status: "fehler" };
  }
});
