/** @jest-environment node */

/** Häuser-Seite (Server Component): Objekt-Umfang und Ladefehler. Alle Daten sind synthetische Platzhalter. */

import React from "react";
import { redirect } from "next/navigation";
import type { House } from "@/components/tables/house-table";
import { hasPermission } from "@/lib/permissions";
import { getTodayISOString } from "@/utils/date-calculations";
import { HaeuserLadefehler } from "./ladefehler";
import HaeuserPage from "./page";

const mockFrom = jest.fn();
const mockRpc = jest.fn();

jest.mock("@/lib/server/route-access", () => ({
  requireAuthenticatedUser: jest.fn(async () => ({
    supabase: { from: (...args: unknown[]) => mockFrom(...args), rpc: (...args: unknown[]) => mockRpc(...args) },
    user: { id: "user-1" },
  })),
}));
jest.mock("@/utils/date-calculations", () => {
  const echt = jest.requireActual("@/utils/date-calculations");
  return { ...echt, getTodayISOString: jest.fn(echt.getTodayISOString) };
});
jest.mock("./client-wrapper", () => ({ __esModule: true, default: () => null }));
jest.mock("./laden", () => ({ HaeuserLaden: () => null }));

type Zeile = Record<string, unknown>;
const DATEN: Record<string, Zeile[]> = {
  Haeuser: [{ id: "h1", name: "Musterhaus", ort: "Musterstadt" }, { id: "h2", name: "Fremdes Haus", ort: "Musterstadt" }],
  Wohnungen: [
    { id: "w1", name: "EG", haus_id: "h1", groesse: 50, miete: 500 },
    { id: "w2", name: "1. OG", haus_id: "h1", groesse: 50, miete: 620 },
  ],
  Mieter: [
    { wohnung_id: "w1", einzug: "2015-01-01", auszug: "2016-01-01" },
    { wohnung_id: "w1", einzug: "2020-01-01", auszug: null },
  ],
};

/** Abfrage-Attrappe, die `in` und `range` wie PostgREST anwendet und höchstens 1000 Zeilen liefert; `kaputt` nennt die Tabelle, deren Abfrage fehlschlägt. */
function datenbank(kaputt?: string, daten = DATEN) {
  mockFrom.mockImplementation((tabelle: string) => {
    let zeilen = daten[tabelle];
    const query = {
      select: () => query,
      in: (spalte: string, werte: unknown[]) => {
        zeilen = zeilen.filter((z) => werte.includes(z[spalte]));
        return query;
      },
      order: () => query,
      range: (von: number, bis: number) => {
        zeilen = zeilen.slice(von, bis + 1);
        return query;
      },
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve(tabelle === kaputt ? { data: null, error: { message: "kaputt" } } : { data: zeilen.slice(0, 1000), error: null }).then(ok),
    };
    return query;
  });
}

async function renderPage() {
  const suspense = HaeuserPage() as React.ReactElement<{ children: React.ReactElement }>;
  const inhalt = suspense.props.children;
  return (await (inhalt.type as () => Promise<unknown>)()) as React.ReactElement<{ enrichedHaeuser?: House[]; role?: string }>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation();
  (hasPermission as jest.Mock).mockResolvedValue(true);
  mockRpc.mockResolvedValue({ data: null, error: null });
  datenbank();
});

afterEach(() => jest.restoreAllMocks());

describe("HaeuserPage", () => {
  it("zählt nach einem Mieterwechsel den aktuellen Mieter", async () => {
    const { enrichedHaeuser } = (await renderPage()).props;
    expect(enrichedHaeuser?.[0]).toMatchObject({ totalApartments: 2, freeApartments: 1, belegung: [true, false] });
  });

  it("rechnet die Miete leerer Wohnungen als Leerstand, in der Soll-Miete ist sie enthalten", async () => {
    const { enrichedHaeuser } = (await renderPage()).props;
    expect(enrichedHaeuser?.[0].mieten).toEqual({ soll: 1120, proQm: 11.2, leerstand: 620 });
    expect(enrichedHaeuser?.[1].mieten).toEqual({ soll: 0, proQm: 0, leerstand: 0 });
  });

  it("zeigt nur Häuser im Objekt-Umfang", async () => {
    mockRpc.mockResolvedValue({ data: ["h1"], error: null });
    expect((await renderPage()).props.enrichedHaeuser?.map((h) => h.id)).toEqual(["h1"]);
  });

  it("meldet einen Fehler statt aller Häuser oder eines leeren Bestands, wenn der Objekt-Umfang nicht ermittelt werden kann (fail-closed)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "rpc kaputt" } });
    expect((await renderPage()).type).toBe(HaeuserLadefehler);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("findet den aktuellen Mieter auch hinter den ersten 1000 Zeilen", async () => {
    const frueher = Array.from({ length: 1000 }, () => ({ wohnung_id: "w2", einzug: "2010-01-01", auszug: "2011-01-01" }));
    datenbank(undefined, { ...DATEN, Mieter: [...frueher, { wohnung_id: "w2", einzug: "2020-01-01", auszug: null }] });
    expect((await renderPage()).props.enrichedHaeuser?.[0].belegung).toEqual([false, true]);
  });

  it("rechnet die Miete pro m² wie die Übersicht, also ohne Wohnungen ohne Größe", async () => {
    datenbank(undefined, { ...DATEN, Wohnungen: [...DATEN.Wohnungen, { id: "w3", name: "Keller", haus_id: "h1", groesse: null, miete: 300 }] });
    const haus = (await renderPage()).props.enrichedHaeuser?.[0];
    expect(haus?.mieten).toMatchObject({ soll: 1420, proQm: 11.2 });
    expect(haus?.pricePerSqm).toBe("11,20");
  });

  it("nimmt den Tag in Deutschland wie die Übersicht, nicht den des Servers", async () => {
    datenbank(undefined, { ...DATEN, Mieter: [{ wohnung_id: "w1", einzug: "2020-01-01", auszug: "2100-01-01" }] });
    expect((await renderPage()).props.enrichedHaeuser?.[0].freeApartments).toBe(1);
    jest.mocked(getTodayISOString).mockReturnValueOnce("2100-01-01");
    expect((await renderPage()).props.enrichedHaeuser?.[0].freeApartments).toBe(2);
  });

  it("weist ohne haeuser:ansehen ab", async () => {
    (hasPermission as jest.Mock).mockResolvedValue(false);
    await renderPage();
    expect(redirect).toHaveBeenCalledWith("/unauthorized");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each(["Haeuser", "Wohnungen", "Mieter"])("meldet einen Fehler statt falscher Belegung, wenn %s fehlt", async (tabelle) => {
    datenbank(tabelle);
    const seite = await renderPage();
    expect(seite.type).toBe(HaeuserLadefehler);
    expect(seite.props.enrichedHaeuser).toBeUndefined();
  });
});
