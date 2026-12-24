import { getAccessibleHaeuserIds } from "@/lib/object-scope";
import { hasPermission } from "@/lib/permissions";
import { loadOnboardingProgress } from "./onboarding-progress";

jest.mock("@/lib/object-scope", () => ({ getAccessibleHaeuserIds: jest.fn() }));
jest.mock("@/lib/permissions", () => ({ hasPermission: jest.fn() }));

type Antwort = { data?: unknown; error?: { message: string } | null; count?: number };
const HAUS = { id: "h1", name: "Musterweg 1", strasse: "Musterweg 1", plz: 1234, ort: "Musterstadt", groesse: "144" };
const WOHNUNG = { id: "w1", name: "EG", groesse: "72", miete: "850", haus_id: "h1" };
const MIETER = {
  id: "m1", einzug: "2024-01-01", auszug: null, nebenkosten: [{ id: "n", amount: 60, date: "2024-01-01" }],
  person: { vorname: "Alex", nachname: "Beispiel" }, Wohnungen: WOHNUNG,
};

/** Queue of answers per table; every query records its filters. */
function client(antworten: Record<string, Antwort[]>) {
  const log: string[] = [];
  const from = (table: string) => {
    const antwort = { data: [], error: null, ...antworten[table]?.shift() };
    const query: Record<string, unknown> = { then: (ok: never, fail: never) => Promise.resolve(antwort).then(ok, fail) };
    for (const method of ["select", "not", "in", "eq", "order", "limit", "single"]) {
      query[method] = (...args: unknown[]) => {
        if (method === "in" || method === "eq") log.push(`${table}.${method}(${JSON.stringify(args)})`);
        return query;
      };
    }
    return query;
  };
  return { supabase: { from: jest.fn(from) }, log };
}
const load = (mock: ReturnType<typeof client>) => loadOnboardingProgress(mock.supabase as never);

beforeEach(() => {
  (getAccessibleHaeuserIds as jest.Mock).mockResolvedValue(null);
  (hasPermission as jest.Mock).mockResolvedValue(true);
});

it("beschreibt einen neuen Nutzer", async () => {
  await expect(load(client({}))).resolves.toEqual({
    canCreate: true, haus: null, wohnung: null, mieter: null, hatAbrechnung: false, wohnungsflaeche: 0, mieterInWohnung: 0,
  });
});

it("liefert Haus, Wohnung und Mieter, die zusammengehören, als Zahlen und mit führender Null in der PLZ", async () => {
  const progress = await load(client({
    Mieter: [{ data: [MIETER] }, { count: 1 }],
    Wohnungen: [{ data: [{ ...WOHNUNG, id: "andere" }] }, { data: [{ groesse: "72" }, { groesse: 30.5 }] }],
    Haeuser: [{ data: [HAUS] }],
    Nebenkosten: [{ data: [{ id: "nk" }] }],
  }));
  expect(progress).toEqual({
    canCreate: true,
    haus: { ...HAUS, plz: "01234", groesse: 144 },
    wohnung: { id: "w1", name: "EG", groesse: 72, miete: 850 },
    mieter: { id: "m1", vorname: "Alex", nachname: "Beispiel", einzug: "2024-01-01", auszug: null, vorauszahlungen: [{ amount: "60", date: "2024-01-01" }] },
    hatAbrechnung: true,
    wohnungsflaeche: 102.5,
    mieterInWohnung: 1,
  });
});

it("lädt das Haus der Wohnung, wenn es nicht das älteste ist", async () => {
  const mock = client({ Wohnungen: [{ data: [WOHNUNG] }], Haeuser: [{ data: [{ ...HAUS, id: "h0" }] }, { data: HAUS as never }] });
  expect((await load(mock)).haus?.id).toBe("h1");
  expect(mock.log).toContain('Haeuser.eq(["id","h1"])');
});

it("beachtet, welche Häuser ein Mitglied sehen darf", async () => {
  (getAccessibleHaeuserIds as jest.Mock).mockResolvedValue(["h1"]);
  const mock = client({});
  await load(mock);
  expect(mock.log).toEqual([
    'Mieter.in(["Wohnungen.haus_id",["h1"]])', 'Wohnungen.in(["haus_id",["h1"]])', 'Haeuser.in(["id",["h1"]])', 'Nebenkosten.in(["haeuser_id",["h1"]])',
  ]);
});

it.each(["haeuser", "wohnungen", "mieter", "betriebskosten"])("fragt ohne das Recht, %s zu erstellen, keine Daten ab", async (modul) => {
  (hasPermission as jest.Mock).mockImplementation(async (name: string) => name !== modul);
  const mock = client({ Haeuser: [{ data: [HAUS] }] });
  expect(await load(mock)).toMatchObject({ canCreate: false, haus: null });
  expect(mock.supabase.from).not.toHaveBeenCalled();
});

it.each(["Mieter", "Wohnungen", "Haeuser", "Nebenkosten"])("scheitert, wenn die Abfrage von %s scheitert", async (table) => {
  await expect(load(client({ [table]: [{ data: null, error: { message: "db" } }] }))).rejects.toThrow("db");
});
