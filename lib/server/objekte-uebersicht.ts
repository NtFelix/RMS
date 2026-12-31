import { cache } from "react";
import { unstable_rethrow } from "next/navigation";
import { hasPermission } from "@/lib/permissions";
import { ladeAlleSeiten } from "@/lib/server/alle-seiten";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access";
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations";

/** Kennzahlen, Filter-Zähler und Namen für den gemeinsamen Rahmen von /haeuser und /wohnungen (Rail, Breadcrumb). */
export interface ObjekteUebersicht {
  /** false: ohne Leserecht oder nach einem Ladefehler; die Rail zeigt dann "–" statt einer falschen Null. */
  verfuegbar: boolean;
  haeuser: number;
  wohnungen: number;
  freieWohnungen: number;
  /** Durchschnittliche Miete pro m² über alle Wohnungen mit Größe; 0 ohne. */
  mieteProQm: number;
  hausFilter: { all: number; full: number; vacant: number };
  wohnungFilter: { all: number; free: number; rented: number };
  /** Namen für die Breadcrumb, nach id. */
  hausNamen: Record<string, string>;
  wohnungNamen: Record<string, string>;
}

export const LEERE_OBJEKTE_UEBERSICHT: ObjekteUebersicht = {
  verfuegbar: false,
  haeuser: 0,
  wohnungen: 0,
  freieWohnungen: 0,
  mieteProQm: 0,
  hausFilter: { all: 0, full: 0, vacant: 0 },
  wohnungFilter: { all: 0, free: 0, rented: 0 },
  hausNamen: {},
  wohnungNamen: {},
};

type HausZeile = { id: string; name: string };
type WohnungZeile = { id: string; name: string; haus_id: string | null; groesse: number | null; miete: number | null };
type BelegungZeile = { wohnung_id: string | null; einzug: string | null; auszug: string | null };

/**
 * Lädt die Daten des Rahmens einmal pro Request, gefiltert wie die Seiten (get_accessible_haeuser_ids). Prüft die
 * Leserechte selbst: RLS trennt nur Organisationen, und das Layout wird auch dann ausgeliefert, wenn die Seite darin
 * umleitet. Summen über Wohnungen gibt es wie in der Häusertabelle auch ohne wohnungen:ansehen, ihre Namen nicht.
 * Fehler führen zu fehlenden Zahlen statt zu einer Fehlerseite: der Rahmen soll die Seite nie blockieren.
 */
export const ladeObjekteUebersicht = cache(async (): Promise<ObjekteUebersicht> => {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const [haeuserAnsehen, wohnungenAnsehen, { data: accessibleIds, error: scopeError }] = await Promise.all([
      hasPermission("haeuser", "ansehen"),
      hasPermission("wohnungen", "ansehen"),
      supabase.rpc("get_accessible_haeuser_ids"),
    ]);
    if (!haeuserAnsehen && !wohnungenAnsehen) return LEERE_OBJEKTE_UEBERSICHT;
    // Fail-closed wie lib/object-scope: ohne bekannten Objekt-Umfang keine Zahlen statt ungefilterter Zahlen
    if (scopeError) {
      console.error("ladeObjekteUebersicht: get_accessible_haeuser_ids fehlgeschlagen:", scopeError);
      return LEERE_OBJEKTE_UEBERSICHT;
    }

    const umfang: string[] | null = accessibleIds ?? null;

    const [haeuserResult, wohnungenResult, mieterResult] = await Promise.all([
      ladeAlleSeiten<HausZeile>((von, bis) => {
        const q = supabase.from("Haeuser").select("id,name");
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
      console.error("ladeObjekteUebersicht: Daten konnten nicht geladen werden:", fehler);
      return LEERE_OBJEKTE_UEBERSICHT;
    }

    const haeuser = haeuserResult.data;
    const wohnungen = wohnungenResult.data;
    const heute = getTodayISOString();
    const aktuelle = pickCurrentTenantPerApartment(mieterResult.data, heute);
    const istVermietet = (wohnungId: string) => {
      const mieter = aktuelle.get(wohnungId);
      return !!mieter && isTenantActive(mieter.auszug, heute);
    };

    let vermietet = 0;
    let summeMiete = 0;
    let summeFlaeche = 0;
    const freieJeHaus = new Map<string, number>();
    for (const w of wohnungen) {
      const belegt = istVermietet(w.id);
      if (belegt) vermietet++;
      else if (w.haus_id) freieJeHaus.set(w.haus_id, (freieJeHaus.get(w.haus_id) ?? 0) + 1);
      const groesse = Number(w.groesse) || 0;
      if (groesse > 0) {
        summeFlaeche += groesse;
        summeMiete += Number(w.miete) || 0;
      }
    }
    // Wie useFilterCounts der Häuser-Seite: "voll belegt" = keine freie Wohnung (auch ein Haus ohne Wohnungen)
    const vacant = haeuser.filter((h) => (freieJeHaus.get(h.id) ?? 0) > 0).length;

    return {
      verfuegbar: true,
      haeuser: haeuser.length,
      wohnungen: wohnungen.length,
      freieWohnungen: wohnungen.length - vermietet,
      mieteProQm: summeFlaeche > 0 ? summeMiete / summeFlaeche : 0,
      hausFilter: { all: haeuser.length, full: haeuser.length - vacant, vacant },
      wohnungFilter: { all: wohnungen.length, free: wohnungen.length - vermietet, rented: vermietet },
      hausNamen: Object.fromEntries(haeuser.map((h) => [h.id, h.name])),
      wohnungNamen: wohnungenAnsehen ? Object.fromEntries(wohnungen.map((w) => [w.id, w.name])) : {},
    };
  } catch (error) {
    // Umleitungen (z. B. zum Login) durchreichen, nur echte Fehler abfangen
    unstable_rethrow(error);
    console.error("ladeObjekteUebersicht:", error);
    return LEERE_OBJEKTE_UEBERSICHT;
  }
});
