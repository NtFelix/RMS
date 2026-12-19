import { formatDueDate } from "./due-date";

describe("formatDueDate", () => {
  const originalTz = process.env.TZ;

  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it.each(["Pacific/Auckland", "America/Los_Angeles", "UTC", "Europe/Berlin"])(
    "zeigt den Tag eines reinen Datums in %s unverändert",
    (tz) => {
      process.env.TZ = tz;
      expect(formatDueDate("2026-12-18")).toBe("18. Dez.");
      expect(formatDueDate("2026-01-01")).toBe("01. Jan.");
    }
  );

  it("gibt den Eingabewert bei ungültigem Datum zurück", () => {
    expect(formatDueDate("kein-datum")).toBe("kein-datum");
  });
});
