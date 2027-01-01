import { unstable_rethrow } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ladeAlleSeiten } from "@/lib/server/alle-seiten";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { hasPermission } from "@/lib/permissions";
import { getTodayISOString } from "@/utils/date-calculations";
import { einnahmenProMonat, letzteMonate, verlaufBeginn, type VerlaufMonat } from "@/lib/haus-verlauf";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";

export type BereichErgebnis<T> = { status: "ok"; daten: T } | { status: "keinZugriff" } | { status: "fehler" };

export interface HausBuchung {
  id: string;
  name: string;
  datum: string;
  betrag: number;
  einnahme: boolean;
  /** null ohne wohnungen:ansehen */
  wohnung: string | null;
}

/** Einnahmen und Ausgaben je Monat, ohne die einzelnen Buchungen (Karte der Übersicht). */
export interface HausFinanzverlauf {
  monate: VerlaufMonat[];
  einnahmen: number[];
  ausgaben: number[];
  hatBuchungen: boolean;
}

export interface HausFinanzen extends HausFinanzverlauf {
  /** Neueste zuerst. */
  buchungen: HausBuchung[];
}

export interface HausZaehler {
  id: string;
  typ: string;
  einheit: string;
  nummer: string | null;
  aktiv: boolean;
  /** null ohne wohnungen:ansehen */
  wohnung: { id: string; name: string } | null;
  letzteAblesung: { datum: string | null; stand: number | null } | null;
}

/**
 * Gemeinsamer Rahmen der Lader: Leserecht des Moduls prüfen (RLS trennt nur Organisationen), Fehler melden statt leere
 * Listen zu liefern. Den Zugriff auf das Haus selbst (Objekt-Umfang) prüft der Aufrufer vorher über ladeHausDetail.
 */
async function ladeBereich<T>(
  modul: "finanzen" | "betriebskosten" | "zaehler",
  laden: (supabase: SupabaseClient) => Promise<T>,
): Promise<BereichErgebnis<T>> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    if (!(await hasPermission(modul, "ansehen"))) return { status: "keinZugriff" };
    return { status: "ok", daten: await laden(supabase) };
  } catch (error) {
    // Weiterleitungen (z. B. nicht angemeldet) dürfen nicht geschluckt werden
    unstable_rethrow(error);
    console.error("Haus-Bereich konnte nicht geladen werden:", modul, error);
    return { status: "fehler" };
  }
}

const erstes = <T>(wert: T | T[] | null | undefined): T | null => (Array.isArray(wert) ? (wert[0] ?? null) : (wert ?? null));

type BuchungZeile = {
  id: string;
  name: string | null;
  datum: string;
  betrag: number | string | null;
  ist_einnahmen: boolean | null;
  Wohnungen: { name: string } | { name: string }[] | null;
};

/** Einnahmen und Ausgaben der Wohnungen eines Hauses in den letzten 12 Monaten. Buchungen ohne Wohnung gehören zu keinem Haus und fehlen. */
export const ladeHausFinanzen = (hausId: string) =>
  ladeBereich<HausFinanzen>("finanzen", async (supabase) => {
    const monate = letzteMonate(getTodayISOString());
    const letzter = monate[monate.length - 1];
    const monatsende = new Date(Date.UTC(letzter.jahr, letzter.monat, 0)).toISOString().slice(0, 10);
    const [mitWohnung, { data, error }] = await Promise.all([
      hasPermission("wohnungen", "ansehen"),
      ladeAlleSeiten<BuchungZeile>((von, bis) =>
        supabase
          .from("Finanzen")
          .select("id,name,datum,betrag,ist_einnahmen,Wohnungen!inner(name,haus_id)")
          .eq("Wohnungen.haus_id", hausId)
          .gte("datum", verlaufBeginn(monate))
          .lte("datum", monatsende)
          .order("datum", { ascending: false })
          .order("id")
          .range(von, bis),
      ),
    ]);
    if (error) throw error;

    return {
      monate,
      einnahmen: einnahmenProMonat(data.filter((z) => z.ist_einnahmen), monate),
      ausgaben: einnahmenProMonat(data.filter((z) => !z.ist_einnahmen), monate),
      hatBuchungen: data.length > 0,
      buchungen: data.map((z) => ({
        id: z.id,
        name: z.name || "Ohne Bezeichnung",
        datum: z.datum,
        betrag: Number(z.betrag) || 0,
        einnahme: !!z.ist_einnahmen,
        wohnung: mitWohnung ? (erstes(z.Wohnungen)?.name ?? null) : null,
      })),
    };
  });

/** Wie ladeHausFinanzen, aber ohne die Buchungen: die Übersicht soll sie nicht in den Browser schicken. */
export async function ladeHausFinanzverlauf(hausId: string): Promise<BereichErgebnis<HausFinanzverlauf>> {
  const ergebnis = await ladeHausFinanzen(hausId);
  if (ergebnis.status !== "ok") return ergebnis;
  const { monate, einnahmen, ausgaben, hatBuchungen } = ergebnis.daten;
  return { status: "ok", daten: { monate, einnahmen, ausgaben, hatBuchungen } };
}

/** Betriebskostenabrechnungen eines Hauses, neueste zuerst; dieselbe RPC wie die Betriebskosten-Seite (prüft den Objekt-Umfang selbst). */
export const ladeHausAbrechnungen = (hausId: string) =>
  ladeBereich<OptimizedNebenkosten[]>("betriebskosten", async (supabase) => {
    const { data, error } = await supabase
      .rpc("get_nebenkosten_with_metrics")
      .eq("haeuser_id", hausId)
      .order("startdatum", { ascending: false });
    if (error) throw error;
    // Zusatzfelder wie fetchNebenkostenListOptimized: das Übersichts-Modal liest sie
    return ((data ?? []) as OptimizedNebenkosten[]).map((a) => ({
      ...a,
      Haeuser: { name: a.haus_name },
      gesamtFlaeche: a.gesamt_flaeche,
      anzahlWohnungen: a.anzahl_wohnungen,
      anzahlMieter: a.anzahl_mieter,
    }));
  });

type AblesungZeile = { ablese_datum: string | null; zaehlerstand: number | string | null };
type ZaehlerZeile = {
  id: string;
  custom_id: string | null;
  zaehler_typ: string;
  einheit: string;
  ist_aktiv: boolean | null;
  Wohnungen: { id: string; name: string } | { id: string; name: string }[] | null;
  Zaehler_Ablesungen: AblesungZeile[] | null;
};

/** Alle Zähler in den Wohnungen eines Hauses mit ihrer letzten Ablesung, sortiert nach Wohnung. */
export const ladeHausZaehler = (hausId: string) =>
  ladeBereich<HausZaehler[]>("zaehler", async (supabase) => {
    const [mitWohnung, { data, error }] = await Promise.all([
      hasPermission("wohnungen", "ansehen"),
      ladeAlleSeiten<ZaehlerZeile>((von, bis) =>
        supabase
          .from("Zaehler")
          .select("id,custom_id,zaehler_typ,einheit,ist_aktiv,Wohnungen!inner(id,name,haus_id),Zaehler_Ablesungen(ablese_datum,zaehlerstand)")
          .eq("Wohnungen.haus_id", hausId)
          .order("ablese_datum", { referencedTable: "Zaehler_Ablesungen", ascending: false })
          .limit(1, { referencedTable: "Zaehler_Ablesungen" })
          .order("id")
          .range(von, bis),
      ),
    ]);
    if (error) throw error;

    return data
      .map((z): HausZaehler => {
        const wohnung = erstes(z.Wohnungen);
        const ablesung = z.Zaehler_Ablesungen?.[0];
        return {
          id: z.id,
          typ: z.zaehler_typ,
          einheit: z.einheit,
          nummer: z.custom_id,
          aktiv: z.ist_aktiv !== false,
          wohnung: mitWohnung && wohnung ? { id: wohnung.id, name: wohnung.name } : null,
          letzteAblesung: ablesung
            ? { datum: ablesung.ablese_datum, stand: ablesung.zaehlerstand === null ? null : Number(ablesung.zaehlerstand) }
            : null,
        };
      })
      .sort((a, b) => (a.wohnung?.name ?? "").localeCompare(b.wohnung?.name ?? "", "de", { numeric: true }) || a.typ.localeCompare(b.typ));
  });
