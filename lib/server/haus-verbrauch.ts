import { unstable_rethrow } from "next/navigation";
import { ladeAlleSeiten } from "@/lib/server/alle-seiten";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { hasPermission } from "@/lib/permissions";
import { getTodayISOString } from "@/utils/date-calculations";
import { letzteJahre, verbrauchProJahr, type AblesungZeile } from "@/lib/haus-verlauf";

/** Eine Zählerart im Haus (Typ und Einheit), z. B. Kaltwasser in m³. */
export interface VerbrauchArt {
  schluessel: string;
  /** Anzeigename, bei mehreren Einheiten derselben Art mit Einheit ("Gas (kWh)"). */
  label: string;
  typ: string;
  einheit: string;
  /** Anzahl der Zähler dieser Art im Haus. */
  zaehler: number;
  /** Verbrauch je Jahr, parallel zu `jahre`. */
  summen: number[];
}

export type HausVerbrauch =
  | { status: "ok"; jahre: number[]; arten: VerbrauchArt[] }
  | { status: "keinZugriff" }
  | { status: "fehler" };

/** Kurznamen und feste Reihenfolge der Zählerarten (siehe lib/zaehler-types); sie bestimmt die Stapelreihenfolge und die Farbe (Position im Farbschema der Karte). Unbekanntes kommt danach. */
const ARTEN: { typ: string; label: string }[] = [
  { typ: "kaltwasser", label: "Kaltwasser" },
  { typ: "warmwasser", label: "Warmwasser" },
  { typ: "gas", label: "Gas" },
  { typ: "strom", label: "Strom" },
  { typ: "waermemenge", label: "Wärmemenge" },
  { typ: "heizkostenverteiler", label: "Heizkostenverteiler" },
];

const artIndex = (typ: string) => {
  const index = ARTEN.findIndex((a) => a.typ === typ);
  return index === -1 ? ARTEN.length : index;
};
const artLabel = (typ: string) => ARTEN.find((a) => a.typ === typ)?.label ?? typ.charAt(0).toUpperCase() + typ.slice(1);

type ZaehlerZeile = { id: string; zaehler_typ: string; einheit: string };
type AblesungMitZaehler = AblesungZeile & { Zaehler: { zaehler_typ: string; einheit: string } | { zaehler_typ: string; einheit: string }[] | null };

/**
 * Verbrauch der Zähler in den Wohnungen eines Hauses, je Zählerart und Kalenderjahr der letzten sechs. Es erscheinen
 * nur Arten, die es im Haus gibt (auch ohne Ablesung, dann mit Nullen). Nur mit zaehler:ansehen; der Aufrufer hat den
 * Zugriff auf das Haus schon über ladeHausDetail geprüft. Nicht gecacht, nicht awaited weitergereicht (streamt nach).
 */
export async function ladeHausVerbrauch(hausId: string): Promise<HausVerbrauch> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    if (!(await hasPermission("zaehler", "ansehen"))) return { status: "keinZugriff" };

    const jahre = letzteJahre(getTodayISOString());

    const [zaehlerErgebnis, ablesungenErgebnis] = await Promise.all([
      ladeAlleSeiten<ZaehlerZeile>((von, bis) =>
        supabase
          .from("Zaehler")
          .select("id,zaehler_typ,einheit,Wohnungen!inner(haus_id)")
          .eq("Wohnungen.haus_id", hausId)
          .order("id")
          .range(von, bis),
      ),
      ladeAlleSeiten<AblesungMitZaehler>((von, bis) =>
        supabase
          .from("Zaehler_Ablesungen")
          .select("ablese_datum,verbrauch,Zaehler!inner(zaehler_typ,einheit,Wohnungen!inner(haus_id))")
          .eq("Zaehler.Wohnungen.haus_id", hausId)
          .gte("ablese_datum", `${jahre[0]}-01-01`)
          .order("ablese_datum")
          .order("id")
          .range(von, bis),
      ),
    ]);
    const fehler = zaehlerErgebnis.error ?? ablesungenErgebnis.error;
    if (fehler) {
      console.error("ladeHausVerbrauch: Zähler konnten nicht geladen werden:", fehler);
      return { status: "fehler" };
    }

    const schluessel = (typ: string, einheit: string) => `${typ}|${einheit}`;
    const zaehlerJeArt = new Map<string, { typ: string; einheit: string; anzahl: number }>();
    for (const z of zaehlerErgebnis.data) {
      const key = schluessel(z.zaehler_typ, z.einheit);
      const art = zaehlerJeArt.get(key) ?? { typ: z.zaehler_typ, einheit: z.einheit, anzahl: 0 };
      art.anzahl += 1;
      zaehlerJeArt.set(key, art);
    }

    const ablesungenJeArt = new Map<string, AblesungZeile[]>();
    for (const zeile of ablesungenErgebnis.data) {
      const zaehler = Array.isArray(zeile.Zaehler) ? zeile.Zaehler[0] : zeile.Zaehler;
      if (!zaehler) continue;
      const key = schluessel(zaehler.zaehler_typ, zaehler.einheit);
      const liste = ablesungenJeArt.get(key);
      if (liste) liste.push(zeile);
      else ablesungenJeArt.set(key, [zeile]);
    }

    const sortiert = [...zaehlerJeArt.entries()].sort(
      ([, a], [, b]) => artIndex(a.typ) - artIndex(b.typ) || a.einheit.localeCompare(b.einheit, "de"),
    );
    const typenMitMehrerenEinheiten = new Set(
      sortiert.filter(([, a], i) => sortiert.some(([, b], j) => i !== j && a.typ === b.typ)).map(([, a]) => a.typ),
    );

    const arten: VerbrauchArt[] = sortiert.map(([key, art]) => ({
      schluessel: key,
      label: typenMitMehrerenEinheiten.has(art.typ) ? `${artLabel(art.typ)} (${art.einheit})` : artLabel(art.typ),
      typ: art.typ,
      einheit: art.einheit,
      zaehler: art.anzahl,
      summen: verbrauchProJahr(ablesungenJeArt.get(key) ?? [], jahre),
    }));

    return { status: "ok", jahre, arten };
  } catch (error) {
    // Weiterleitungen (z. B. nicht angemeldet) dürfen nicht geschluckt werden
    unstable_rethrow(error);
    console.error("ladeHausVerbrauch: unerwarteter Fehler:", error);
    return { status: "fehler" };
  }
}
