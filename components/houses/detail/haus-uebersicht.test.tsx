import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { letzteMonate } from "@/lib/haus-verlauf";
import type { BereichErgebnis, HausFinanzverlauf } from "@/lib/server/haus-bereiche";
import type { HausDetail } from "@/lib/server/haus-detail";
import type { HausVerbrauch } from "@/lib/server/haus-verbrauch";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { HausUebersicht } from "./haus-uebersicht";

const monate = letzteMonate("2026-12-19", 12);
const detail = {
  haus: { id: "h1", name: "Testhaus" },
  wohnungen: [],
  haeuserAuswahl: [],
  wohnungsLimit: { anzahl: 0, limit: 10, berechtigt: true, sperrgrund: "" },
  rechte: {},
} as unknown as HausDetail;

interface Karten {
  finanzen?: BereichErgebnis<HausFinanzverlauf>;
  abrechnungen?: BereichErgebnis<OptimizedNebenkosten[]>;
  verbrauch?: HausVerbrauch;
}

// act(async): React löst die Promises der Karten (use) erst in einem späteren Tick auf
const rendern = async ({ finanzen, abrechnungen, verbrauch }: Karten) => {
  await act(async () => {
    render(
      <HausUebersicht
        detail={detail}
        finanzen={finanzen ? Promise.resolve(finanzen) : null}
        abrechnungen={abrechnungen ? Promise.resolve(abrechnungen) : null}
        verbrauch={verbrauch ? Promise.resolve(verbrauch) : null}
      />,
    );
  });
};
const verlauf = (einnahmen: number[], ausgaben: number[]): BereichErgebnis<HausFinanzverlauf> => ({
  status: "ok",
  daten: { monate, einnahmen, ausgaben, hatBuchungen: [...einnahmen, ...ausgaben].some((w) => w !== 0) },
});
const abrechnung = (jahr: number, betrag: number[]) =>
  ({
    id: `n${jahr}`, startdatum: `${jahr}-01-01`, enddatum: `${jahr}-12-31`, nebenkostenart: betrag.map((_, i) => `Art ${i}`), betrag,
    gesamt_flaeche: 100, anzahl_wohnungen: 4,
  }) as unknown as OptimizedNebenkosten;

describe("HausUebersicht", () => {
  it("zeigt ohne Leserechte keine Karte", async () => {
    await rendern({});
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("führt von jeder Karte in ihren Bereich", async () => {
    await rendern({ finanzen: verlauf(Array(12).fill(0), Array(12).fill(0)), abrechnungen: { status: "ok", daten: [] }, verbrauch: { status: "ok", jahre: [2026], arten: [] } });
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => [h.textContent, within(h).getByRole("link").getAttribute("href")])).toEqual([
      ["Finanzen", "/haeuser/h1/finanzen"],
      ["Abrechnungen", "/haeuser/h1/abrechnungen"],
      ["Zähler", "/haeuser/h1/zaehler"],
    ]);
    expect(screen.getByText(/nichts gebucht/)).toBeInTheDocument();
    expect(screen.getByText(/noch keine Betriebskostenabrechnung/)).toBeInTheDocument();
  });

  it("nennt den Überschuss aus Einnahmen und Ausgaben, jeden Monat in der Tabelle", async () => {
    await rendern({ finanzen: verlauf([...Array(11).fill(0), 1000], [...Array(11).fill(0), 250]) });
    expect(screen.getByText(/^750,00\s€$/)).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Einnahmen und Ausgaben je Monat" })).getAllByRole("row")).toHaveLength(13);
  });

  it("fasst die neueste Abrechnung zusammen", async () => {
    await rendern({ abrechnungen: { status: "ok", daten: [abrechnung(2025, [800, 200]), abrechnung(2024, [5])] } });
    expect(screen.getByText(/^1\.000,00\s€$/)).toBeInTheDocument();
    expect(screen.getByText("01.01.2025 – 31.12.2025")).toBeInTheDocument();
    const wert = (label: string) => screen.getByText(label).nextElementSibling?.textContent?.replace(/\s/g, " ");
    expect([wert("Pro m²"), wert("Pro Wohnung"), wert("Kostenarten")]).toEqual(["10,00 €", "250,00 €", "2"]);
    expect(screen.getByText("1 ältere Abrechnung")).toBeInTheDocument();
  });

  it("meldet Ladefehler je Karte und lässt den Weg in den Bereich offen", async () => {
    await rendern({ finanzen: { status: "fehler" }, abrechnungen: { status: "fehler" }, verbrauch: { status: "fehler" } });
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual([
      "Die Finanzen konnten nicht geladen werden.",
      "Die Abrechnungen konnten nicht geladen werden.",
      "Der Verbrauch konnte nicht geladen werden.",
    ]);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
  });

  describe("Verbrauch", () => {
    const jahre = [2021, 2022, 2023, 2024, 2025, 2026];
    const verbrauch = (arten: Extract<HausVerbrauch, { status: "ok" }>["arten"]): HausVerbrauch => ({ status: "ok", jahre, arten });
    const kalt = { schluessel: "kaltwasser|m³", label: "Kaltwasser", typ: "kaltwasser", einheit: "m³", zaehler: 2, summen: [0, 80, 90, 100, 110, 0] };
    const warm = { schluessel: "warmwasser|m³", label: "Warmwasser", typ: "warmwasser", einheit: "m³", zaehler: 1, summen: [0, 20, 30, 40, 50, 0] };
    const strom = { schluessel: "strom|kWh", label: "Strom", typ: "strom", einheit: "kWh", zaehler: 1, summen: [0, 0, 0, 0, 5000, 0] };

    it("stapelt Arten gleicher Einheit: Summe im Kopf, Wert je Art in der Legende, Veränderung zum Vorjahr", async () => {
      await rendern({ verbrauch: verbrauch([kalt, warm]) });
      expect(screen.getByText("Verbrauch 2025")).toBeInTheDocument();
      // Der Wert steht im Kopf der Karte; die Tabelle für Screenreader nennt ihn nicht als Summe
      expect(screen.getByText("160 m³").tagName).toBe("P");
      expect(screen.getByText(/\+14 % zu 2024/)).toBeInTheDocument();
      expect(screen.getByText(/3 Zähler im Haus/)).toBeInTheDocument();
      const legende = screen.getAllByRole("list").find((l) => within(l).queryByText("Kaltwasser"));
      expect(legende).toHaveTextContent("Kaltwasser110");
      expect(legende).toHaveTextContent("Warmwasser50");
    });

    it("bietet die Einheitenauswahl nur bei mehreren Einheiten an und stapelt nie m³ mit kWh", async () => {
      await rendern({ verbrauch: verbrauch([kalt, warm, strom]) });
      const auswahl = screen.getByRole("group", { name: "Einheit" });
      expect(within(auswahl).getAllByRole("button").map((b) => b.textContent)).toEqual(["m³", "kWh"]);
      expect(screen.queryByText("Strom")).not.toBeInTheDocument();

      fireEvent.click(within(auswahl).getByRole("button", { name: "kWh" }));
      expect(screen.getByText(/5\.000 kWh/, { selector: "p" })).toBeInTheDocument();
      expect(screen.queryByText("Kaltwasser", { selector: "span" })).not.toBeInTheDocument();
      expect(within(auswahl).getByRole("button", { name: "kWh" })).toHaveAttribute("aria-pressed", "true");
    });

    it("zeigt bei einer einzigen Einheit keine Auswahl", async () => {
      await rendern({ verbrauch: verbrauch([kalt, warm]) });
      expect(screen.queryByRole("group", { name: "Einheit" })).not.toBeInTheDocument();
    });

    it("liefert die Tabelle für Screenreader mit einer Spalte je Art", async () => {
      await rendern({ verbrauch: verbrauch([kalt, warm]) });
      const tabelle = screen.getByRole("table", { name: "Verbrauch je Jahr in m³" });
      expect(within(tabelle).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Jahr", "Kaltwasser", "Warmwasser"]);
      expect(within(tabelle).getByRole("row", { name: /2024/ })).toHaveTextContent("100 m³40 m³");
    });

    it("erklärt, wenn das Haus keine Zähler hat", async () => {
      await rendern({ verbrauch: verbrauch([]) });
      expect(screen.getByText(/noch keine Zähler angelegt/)).toBeInTheDocument();
    });

    it("erklärt, wenn die Zähler keine Ablesungen im Zeitraum haben", async () => {
      await rendern({ verbrauch: verbrauch([{ ...kalt, summen: Array(6).fill(0) }]) });
      expect(screen.getByText(/liegen seit 2021 keine Ablesungen vor/)).toBeInTheDocument();
    });
  });
});
