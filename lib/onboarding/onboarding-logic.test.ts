import { calculateCompleteTenantResult } from "@/utils/abrechnung-calculations";
import { STANDARD_KOSTEN, felderAusStatus, pruefeSchritt, zeitraumHinweis, type Felder } from "./felder";
import { alsErgebnis, berechneVorschau, type VorschauEingabe } from "./preview";
import { availableSteps, nextOpenStep } from "./progress";
import { HAUS, LEER, MIETER, WOHNUNG, statusMit } from "./test-fixtures";
import { parseZahl } from "./zahlen";

const HEUTE = new Date(2026, 11, 24);

describe("parseZahl", () => {
  it.each([
    ["72", 72], ["72,5", 72.5], ["72.5", 72.5], ["1.200", 1200], ["1.234,56", 1234.56], ["1.234.567", 1234567],
    [" 480,00 € ", 480], ["0", 0], ["1234,5", 1234.5],
  ])("liest %s", (eingabe, zahl) => expect(parseZahl(eingabe)).toBe(zahl));
  it.each(["", "abc", "-5", "1,2,3", "12.34.5", "1e5", ","])("lehnt „%s“ ab", (eingabe) => expect(parseZahl(eingabe)).toBeNull());
});

describe("nextOpenStep", () => {
  it("geht der Reihe nach durch die offenen Fragen", () => {
    expect(nextOpenStep(statusMit({}, { setupCompleted: false }))).toBe("absender");
    expect(nextOpenStep(statusMit())).toBe("haus");
    expect(nextOpenStep(statusMit({ haus: HAUS }))).toBe("wohnung");
    expect(nextOpenStep(statusMit({ haus: HAUS, wohnung: WOHNUNG }))).toBe("mieter");
    expect(nextOpenStep(statusMit({ haus: HAUS, wohnung: WOHNUNG, mieter: MIETER }))).toBe("kosten");
    expect(nextOpenStep(statusMit({ haus: HAUS, wohnung: WOHNUNG, mieter: MIETER, hatAbrechnung: true }))).toBeNull();
  });

  it("fragt ohne Anschrift nach dem Absender, aber nicht mehr, wenn es schon ein Haus gibt", () => {
    expect(nextOpenStep(statusMit({}, { billingAddress: null }))).toBe("absender");
    expect(nextOpenStep(statusMit({}, { billingAddress: null }), "absender")).toBe("haus");
    expect(nextOpenStep(statusMit({ haus: HAUS }, { billingAddress: null }))).toBe("wohnung");
    expect(nextOpenStep(statusMit({}, { billingAddress: null, stripeCustomerId: null }))).toBe("haus");
  });

  it("bietet ohne Rechte zum Anlegen nur den Absender an", () => {
    const status = statusMit({ canCreate: false });
    expect(availableSteps(status)).toEqual(["absender"]);
    expect(nextOpenStep(status)).toBeNull();
  });
});

const EINGABE: VorschauEingabe = {
  jahr: 2025,
  hausflaeche: 144,
  wohnungsflaeche: 72,
  wohnung: { name: "EG links", groesse: 72 },
  mieter: { einzug: "2024-01-01", auszug: null, vorauszahlungen: [{ amount: "60", date: "2024-01-01" }] },
  kosten: [{ art: "Grundsteuer", betrag: 480 }, { art: "Müllabfuhr", betrag: 312 }, { art: "Gebäudeversicherung", betrag: 540 }],
};

describe("berechneVorschau", () => {
  it("rechnet das Beispiel aus dem Entwurf: 50 % von 1.332 €, abzüglich 720 € Vorauszahlung", () => {
    const ergebnis = berechneVorschau(EINGABE);
    expect(ergebnis.posten.map(({ anteil }) => anteil)).toEqual([240, 156, 270]);
    expect(ergebnis).toMatchObject({ summeGesamt: 1332, summeAnteil: 666, vorauszahlung: 720, saldo: -54, tageBewohnt: 365, tageGesamt: 365 });
  });

  it("verteilt ohne Hausfläche auf die Summe der Wohnungen", () => {
    expect(berechneVorschau({ ...EINGABE, hausflaeche: null }).summeAnteil).toBe(1332);
    expect(berechneVorschau({ ...EINGABE, hausflaeche: null, wohnungsflaeche: 288 }).summeAnteil).toBe(333);
  });

  it("rechnet bei Einzug im Jahr nur die bewohnten Tage", () => {
    const ergebnis = berechneVorschau({ ...EINGABE, mieter: { ...EINGABE.mieter, einzug: "2025-07-01" } });
    expect(ergebnis.tageBewohnt).toBe(184);
    expect(ergebnis.summeAnteil).toBeCloseTo((666 * 184) / 365, 6);
    expect(ergebnis.vorauszahlung).toBe(360);
  });

  it("zeigt dieselben Beträge wie die Abrechnung mit den gespeicherten Datensätzen", () => {
    // Records as createAbrechnungCalculationAction loads them from the database after the quick start has saved them
    const tenant = {
      id: "mieter-1", wohnung_id: "wohnung-1", name: "Alex Beispiel", einzug: "2025-03-15", auszug: null,
      nebenkosten: [{ id: "x", amount: "87.5", date: "2025-03-15" }], Wohnungen: { name: "EG links", groesse: 71.35 },
    };
    const nebenkosten = {
      id: "nk-1", startdatum: "2025-01-01", enddatum: "2025-12-31", nebenkostenart: ["Grundsteuer", "Wasser"], betrag: [481.37, 903.11],
      berechnungsart: ["pro Flaeche", "pro Flaeche"], zaehlerkosten: null, zaehlerverbrauch: null, gesamtFlaeche: 213.8, anzahlWohnungen: 1, vorauszahlungs_art: "soll",
    };
    const echt = alsErgebnis(calculateCompleteTenantResult(tenant as never, nebenkosten as never, [tenant] as never, [], [], [], "scheduled", []));
    const vorschau = berechneVorschau({
      jahr: 2025, hausflaeche: 213.8, wohnungsflaeche: 71.35, wohnung: { name: "EG links", groesse: 71.35 },
      mieter: { einzug: "2025-03-15", auszug: null, vorauszahlungen: [{ amount: "87.5", date: "2025-03-15" }] },
      kosten: [{ art: "Grundsteuer", betrag: 481.37 }, { art: "Wasser", betrag: 903.11 }],
    });
    expect(vorschau).toEqual(echt);
  });
});

describe("felderAusStatus", () => {
  it("übernimmt gespeicherte Daten und schlägt das letzte volle Jahr vor", () => {
    const felder = felderAusStatus(statusMit({ haus: { ...HAUS!, groesse: 144.5 }, wohnung: WOHNUNG, mieter: MIETER }), HEUTE);
    expect(felder).toMatchObject({
      absenderVorname: "Maria", absenderOrt: "Musterstadt", hausPlz: "01234", hausFlaeche: "144,5", wohnungGroesse: "72",
      mieterEinzug: "2024-01-01", mieterVorauszahlung: "60", jahr: "2025", kosten: STANDARD_KOSTEN,
    });
  });
  it("schlägt das Einzugsjahr vor, wenn der Mieter später eingezogen ist, aber kein künftiges Jahr", () => {
    const jahr = (einzug: string) => felderAusStatus(statusMit({ mieter: { ...MIETER!, einzug } }), HEUTE).jahr;
    expect(jahr("2026-04-01")).toBe("2026");
    expect(jahr("2027-02-01")).toBe("2026");
  });
});

describe("pruefeSchritt", () => {
  const status = statusMit({ haus: HAUS });
  const basis = felderAusStatus(statusMit({ haus: HAUS, wohnung: WOHNUNG, mieter: MIETER }), HEUTE);
  const pruefe = (schritt: Parameters<typeof pruefeSchritt>[0], teil: Partial<Felder> = {}) =>
    Object.keys(pruefeSchritt(schritt, { ...basis, ...teil }, status));

  it("lässt vollständige Angaben durch", () => {
    for (const schritt of ["absender", "haus", "wohnung", "mieter"] as const) expect(pruefe(schritt)).toEqual([]);
  });
  it("Absender: Anschrift ganz oder gar nicht", () => {
    expect(pruefe("absender", { absenderStrasse: "", absenderPlz: "", absenderOrt: "" })).toEqual([]);
    expect(pruefe("absender", { absenderStrasse: "" })).toEqual(["absenderStrasse"]);
    expect(pruefe("absender", { absenderPlz: "123" })).toEqual(["absenderPlz"]);
    expect(pruefe("absender", { absenderVorname: " " })).toEqual(["absenderVorname"]);
  });
  it("Absender: fünf Ziffern nur bei deutscher Anschrift", () => {
    const wien = statusMit({}, { billingAddress: { address: { country: "AT" } } });
    expect(pruefeSchritt("absender", { ...basis, absenderPlz: "1010" }, wien)).toEqual({});
  });
  it("Haus: Fläche freiwillig, aber eine Zahl über 0", () => {
    expect(pruefe("haus", { hausFlaeche: "" })).toEqual([]);
    expect(pruefe("haus", { hausFlaeche: "0" })).toEqual(["hausFlaeche"]);
    expect(pruefe("haus", { hausFlaeche: "groß" })).toEqual(["hausFlaeche"]);
    expect(pruefe("haus", { hausPlz: "1234" })).toEqual(["hausPlz"]);
  });
  it("Wohnung: nicht größer als das Haus", () => {
    expect(pruefe("wohnung", { wohnungGroesse: "145" })).toEqual(["wohnungGroesse"]);
    expect(pruefe("wohnung", { wohnungGroesse: "144" })).toEqual([]);
    expect(pruefe("wohnung", { wohnungGroesse: "145", hausFlaeche: "" })).toEqual([]);
    expect(pruefe("wohnung", { wohnungMiete: "" })).toEqual(["wohnungMiete"]);
    expect(pruefe("wohnung", { wohnungMiete: "0" })).toEqual([]);
  });
  it("Mieter: ein Name und ein vollständiges Datum", () => {
    expect(pruefe("mieter", { mieterVorname: "" })).toEqual([]);
    expect(pruefe("mieter", { mieterVorname: "", mieterNachname: "" })).toEqual(["mieterNachname"]);
    expect(pruefe("mieter", { mieterEinzug: "0002-03-01" })).toEqual(["mieterEinzug"]);
    expect(pruefe("mieter", { mieterVorauszahlung: "" })).toEqual([]);
  });
  it("Kosten: leere Zeilen zählen nicht, mindestens ein Betrag", () => {
    expect(pruefe("kosten")).toEqual(["betrag-grundsteuer"]);
    expect(pruefe("kosten", { kosten: [{ id: "a", art: "Wasser", betrag: "10" }, { id: "b", art: "", betrag: "" }] })).toEqual([]);
    expect(pruefe("kosten", { kosten: [{ id: "a", art: " ", betrag: "10" }] })).toEqual(["art-a"]);
    expect(pruefe("kosten", { kosten: [{ id: "a", art: "Wasser", betrag: "zehn" }] })).toEqual(["betrag-a"]);
  });
  it("weist auf ein Jahr vor dem Einzug hin", () => {
    expect(zeitraumHinweis({ ...basis, mieterEinzug: "2026-02-01", jahr: "2025" })).toContain("1.2.2026");
    expect(zeitraumHinweis({ ...basis, mieterEinzug: "2025-02-01", jahr: "2025" })).toBeNull();
  });
});

it("LEER beschreibt einen neuen Nutzer", () => expect(nextOpenStep(statusMit(LEER))).toBe("haus"));
