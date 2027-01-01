/** @jest-environment node */

/** Häuser lesen nur mit haeuser:ansehen; die Liste rechnet wie lib/server/haeuser-liste. Alle Daten sind synthetisch. */

import { NextRequest } from "next/server";
import { checkPermission } from "@/lib/permissions";
import { getAccessibleHaeuserIds } from "@/lib/object-scope";
import { GET as einHaus } from "./[id]/route";
import { GET as liste } from "./route";

type Zeile = Record<string, unknown>;
const DATEN: Record<string, Zeile[]> = {
  Haeuser: [{ id: "h1", name: "Musterhaus" }, { id: "h2", name: "Fremdes Haus" }],
  Wohnungen: [
    { id: "w1", name: "EG", haus_id: "h1", groesse: 50, miete: 500 },
    { id: "w2", name: "Keller", haus_id: "h1", groesse: null, miete: 400 },
  ],
  Mieter: [
    { id: "m1", wohnung_id: "w1", auszug: "2016-01-01" },
    { id: "m2", wohnung_id: "w1", auszug: null },
  ],
};

const mockFrom = jest.fn();
jest.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: jest.fn(async () => ({ from: (tabelle: string) => mockFrom(tabelle) })),
}));
jest.mock("@/lib/object-scope", () => ({ getAccessibleHaeuserIds: jest.fn() }));

/** Abfrage-Attrappe, die `in` und `eq` wie PostgREST anwendet */
function datenbank(kaputt?: string) {
  mockFrom.mockImplementation((tabelle: string) => {
    let zeilen = DATEN[tabelle];
    const antwort = (data: unknown) => (tabelle === kaputt ? { data: null, error: { message: "relation intern_xy" } } : { data, error: null });
    const query = {
      select: () => query,
      in: (spalte: string, werte: unknown[]) => {
        zeilen = zeilen.filter((z) => werte.includes(z[spalte]));
        return query;
      },
      eq: (spalte: string, wert: unknown) => query.in(spalte, [wert]),
      single: async () => antwort(zeilen[0]),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(antwort(zeilen)).then(ok),
    };
    return query;
  });
}

const haus = (id: string) => einHaus(new NextRequest(`http://localhost/api/haeuser/${id}`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation();
  (checkPermission as jest.Mock).mockResolvedValue("allowed");
  (getAccessibleHaeuserIds as jest.Mock).mockResolvedValue(null);
  datenbank();
});

afterEach(() => jest.restoreAllMocks());

describe.each([
  ["GET /api/haeuser", () => liste()],
  ["GET /api/haeuser/[id]", () => haus("h1")],
])("%s", (_name, lade) => {
  it("fragt das Leserecht für Häuser ab", async () => {
    expect((await lade()).status).toBe(200);
    expect(checkPermission).toHaveBeenCalledWith("haeuser", "ansehen");
  });

  it("antwortet ohne haeuser:ansehen mit 403 und liest nichts", async () => {
    (checkPermission as jest.Mock).mockImplementation(async (modul: string) => (modul === "haeuser" ? "denied" : "allowed"));
    const antwort = await lade();
    expect(antwort.status).toBe(403);
    expect(await antwort.json()).toEqual({ error: "Permission denied", code: "PERMISSION_DENIED" });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("antwortet mit 503 und liest nichts, wenn die Rechteprüfung selbst scheitert", async () => {
    (checkPermission as jest.Mock).mockResolvedValue("error");
    const antwort = await lade();
    expect(antwort.status).toBe(503);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("gibt bei einem Datenbankfehler keine Interna heraus", async () => {
    datenbank("Haeuser");
    const antwort = await lade();
    expect(antwort.status).toBe(500);
    expect(await antwort.text()).not.toContain("intern_xy");
  });
});

it.each(["Wohnungen", "Mieter"])("meldet einen Fehler statt falscher Zahlen, wenn %s nicht ladbar sind", async (tabelle) => {
  datenbank(tabelle);
  const antwort = await liste();
  expect(antwort.status).toBe(500);
  expect(await antwort.text()).not.toContain("intern_xy");
});

it("zeigt mit Leserecht nur Häuser im Objekt-Umfang", async () => {
  (getAccessibleHaeuserIds as jest.Mock).mockResolvedValue(["h1"]);
  expect((await (await liste()).json()).map((h: Zeile) => h.id)).toEqual(["h1"]);
  expect((await haus("h2")).status).toBe(403);
  expect((await haus("h1")).status).toBe(200);
});

it("zählt nach einem Mieterwechsel den aktuellen Mieter und rechnet Wohnungen ohne Größe nicht in die Miete pro m²", async () => {
  const [erstes] = await (await liste()).json();
  expect(erstes).toMatchObject({ totalApartments: 2, freeApartments: 1, pricePerSqm: "10,00", rent: "900,00" });
});
