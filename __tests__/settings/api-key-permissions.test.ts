import {
  getColumnState,
  getModuleState,
  normalizeHouseScope,
  normalizePermissions,
  resolveExpiry,
  setAction,
  setColumn,
  setModule,
  summarizePermissions,
} from "@/components/settings/api-keys/permissions";

describe("API-Key-Rechte", () => {
  it("liest beide gespeicherten Formate und verwirft nicht gesetzte Aktionen", () => {
    expect(
      normalizePermissions({ module: { haeuser: ["ansehen"], mieter: { ansehen: true, loeschen: false }, finanzen: {} } })
    ).toEqual({ haeuser: { ansehen: true }, mieter: { ansehen: true } });
    expect(normalizePermissions(null)).toEqual({});
  });

  it("unterscheidet alle Häuser (null) von keinem Haus (leere Liste)", () => {
    expect(normalizeHouseScope({ haeuser: null })).toBeNull();
    expect(normalizeHouseScope({})).toBeNull();
    expect(normalizeHouseScope({ haeuser: [] })).toEqual([]);
  });

  it("setzt mit einem Schreibrecht das Leserecht und entzieht mit dem Leserecht alle Rechte", () => {
    const withWrite = setAction({}, "haeuser", "bearbeiten", true);
    expect(withWrite).toEqual({ haeuser: { bearbeiten: true, ansehen: true } });
    expect(setAction(withWrite, "haeuser", "ansehen", false)).toEqual({});
  });

  it("vergibt weder einzeln noch spaltenweise Rechte außerhalb der Obergrenze", () => {
    const limit = { haeuser: { ansehen: true } };
    expect(setAction({}, "haeuser", "loeschen", true, limit)).toEqual({});
    expect(setColumn({}, "ansehen", true, limit)).toEqual({ haeuser: { ansehen: true } });
    expect(getColumnState({ haeuser: { ansehen: true } }, "ansehen", limit)).toBe(true);
    expect(getColumnState({ haeuser: { ansehen: true } }, "ansehen")).toBe("indeterminate");
  });

  it("gibt und entzieht einem Modul alle Rechte auf einmal, nur innerhalb der Obergrenze", () => {
    const other = { mieter: { ansehen: true } };
    const full = setModule(other, "haeuser", true);
    expect(full).toEqual({ ...other, haeuser: { ansehen: true, erstellen: true, bearbeiten: true, loeschen: true } });
    expect(getModuleState(full, "haeuser")).toBe(true);
    expect(getModuleState(full, "mieter")).toBe("indeterminate");
    expect(setModule(full, "haeuser", false)).toEqual(other);

    const limit = { haeuser: { ansehen: true, bearbeiten: true } };
    const limited = setModule({}, "haeuser", true, limit);
    expect(limited).toEqual(limit);
    expect(getModuleState(limited, "haeuser", limit)).toBe(true);
    expect(setModule({}, "finanzen", true, limit)).toEqual({});
  });

  it("fasst Rechte lesbar zusammen und zeigt auch unbekannte Module", () => {
    const all = { ansehen: true, erstellen: true, bearbeiten: true, loeschen: true };
    expect(summarizePermissions({ neu: { ansehen: true }, haeuser: all })).toEqual([
      { id: "haeuser", label: "Häuser", actions: "Vollzugriff", canWrite: true },
      { id: "neu", label: "neu", actions: "Ansehen", canWrite: false },
    ]);
  });

  it("lässt Schlüssel am Ende des gewählten Tages ablaufen, nicht am Anfang", () => {
    const now = new Date(2026, 0, 10, 8, 0);
    expect(resolveExpiry("30", undefined, now)).toEqual(new Date(2026, 1, 9, 23, 59, 59));
    expect(resolveExpiry("custom", new Date(2026, 2, 23), now)).toEqual(new Date(2026, 2, 23, 23, 59, 59));
    expect(resolveExpiry("custom", undefined, now)).toBeUndefined();
    expect(resolveExpiry("never", undefined, now)).toBeNull();
  });
});
