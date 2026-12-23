import {
  capHouseScope,
  capPermissions,
  describeDiff,
  getAdditions,
  getColumnState,
  getModuleState,
  getUnavailable,
  hasDiff,
  normalizeHouseScope,
  normalizePermissions,
  parseApprovalLimit,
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

describe("Ergänzen bei der Freigabe", () => {
  const requested = { module: { haeuser: ["ansehen"] }, haeuser: ["haus-1"] };

  it("liest die Obergrenze und lässt ohne ausdrückliche Zusage kein Ergänzen zu", () => {
    expect(parseApprovalLimit({ erweiterbar: true, berechtigungen: { all: true }, haeuser: null })).toEqual({
      permissions: null,
      houses: null,
    });
    expect(
      parseApprovalLimit({ erweiterbar: true, berechtigungen: { module: { mieter: { ansehen: true } } }, haeuser: ["haus-1"] })
    ).toEqual({ permissions: { mieter: { ansehen: true } }, houses: ["haus-1"] });
    // Fehlende Rechte sind keine unbegrenzten Rechte.
    expect(parseApprovalLimit({ erweiterbar: true })?.permissions).toEqual({});
    expect(parseApprovalLimit({ erweiterbar: false, berechtigungen: { all: true } })).toBeNull();
    expect(parseApprovalLimit({ success: true })).toBeNull();
    expect(parseApprovalLimit(null)).toBeNull();
  });

  it("erkennt ergänzte Aktionen, Module und Häuser", () => {
    const additions = getAdditions(
      { haeuser: { ansehen: true, bearbeiten: true }, mieter: { ansehen: true, loeschen: false } },
      ["haus-1", "haus-2"],
      requested
    );
    expect(additions).toEqual({ permissions: { haeuser: { bearbeiten: true }, mieter: { ansehen: true } }, houses: ["haus-2"] });
    expect(hasDiff(additions)).toBe(true);
    expect(getAdditions({}, null, requested).houses).toBeNull();
    expect(hasDiff(getAdditions({}, null, requested))).toBe(true);
  });

  it("wertet Einschränken nicht als Ergänzen", () => {
    expect(hasDiff(getAdditions({ haeuser: { ansehen: true } }, ["haus-1"], requested))).toBe(false);
    expect(hasDiff(getAdditions({}, [], requested))).toBe(false);
    expect(hasDiff(getAdditions({}, ["haus-2"], { module: {} }))).toBe(false);
    expect(hasDiff(getAdditions({ mieter: { ansehen: true } }, null, null))).toBe(false);
  });

  it("entfernt Rechte und Häuser, die der Antragsteller nicht mehr hat", () => {
    expect(capPermissions({ haeuser: { ansehen: true, loeschen: true }, mieter: { ansehen: true } }, { haeuser: { ansehen: true } })).toEqual({
      haeuser: { ansehen: true },
    });
    expect(capPermissions({ mieter: { ansehen: true } }, null)).toEqual({ mieter: { ansehen: true } });
    expect(capHouseScope(null, ["haus-1"])).toEqual(["haus-1"]);
    expect(capHouseScope(["haus-1", "haus-2"], ["haus-1"])).toEqual(["haus-1"]);
    expect(capHouseScope(["haus-2"], null)).toEqual(["haus-2"]);
  });

  it("nennt beantragte Rechte, die der Antragsteller selbst nicht hat", () => {
    const antrag = { module: { haeuser: ["ansehen", "loeschen"], mieter: ["ansehen"] }, haeuser: ["haus-1", "haus-2"] };
    const missing = getUnavailable(antrag, { permissions: { haeuser: { ansehen: true } }, houses: ["haus-1"] });
    expect(missing).toEqual({ permissions: { haeuser: { loeschen: true }, mieter: { ansehen: true } }, houses: ["haus-2"] });
    expect(describeDiff(missing, [{ id: "haus-2", name: "Musterhaus B" }])).toBe("Häuser (Löschen), Mieter (Ansehen), Musterhaus B");
    expect(hasDiff(getUnavailable(antrag, { permissions: null, houses: null }))).toBe(false);
    expect(getUnavailable({ module: {} }, { permissions: null, houses: ["haus-1"] }).houses).toBeNull();
  });
});
