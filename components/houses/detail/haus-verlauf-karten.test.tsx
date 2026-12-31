import { Suspense } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { letzteMonate } from "@/lib/haus-verlauf";
import type { HausDetail } from "@/lib/server/haus-detail";
import type { HausEinnahmen } from "@/lib/server/haus-einnahmen";
import type { HausVerbrauch } from "@/lib/server/haus-verbrauch";
import { VerlaufKarten } from "./haus-verlauf-karten";

const monate = letzteMonate("2026-12-19", 12);

function detailMit(ueberschreibungen: { finanzenAnsehen?: boolean; zaehlerAnsehen?: boolean } = {}): HausDetail {
  return {
    kennzahlen: { sollMiete: 4000 },
    rechte: { finanzenAnsehen: ueberschreibungen.finanzenAnsehen ?? true, zaehlerAnsehen: ueberschreibungen.zaehlerAnsehen ?? true },
  } as unknown as HausDetail;
}

// act(async): React löst das Promise der Einnahmen (use) erst in einem späteren Tick auf
const rendern = async (detail: HausDetail, einnahmen: Promise<HausEinnahmen> | null, verbrauch: Promise<HausVerbrauch> | null = null) => {
  await act(async () => {
    render(
      <Suspense fallback={<p>lädt</p>}>
        <VerlaufKarten detail={detail} einnahmen={einnahmen} verbrauch={verbrauch} />
      </Suspense>,
    );
  });
};

describe("VerlaufKarten", () => {
  it("zeigt nichts, wenn weder finanzen:ansehen noch zaehler:ansehen vorliegen", async () => {
    await rendern(
      detailMit({ finanzenAnsehen: false, zaehlerAnsehen: false }),
      Promise.resolve({ status: "ok", monate, summen: Array(12).fill(100) }),
      Promise.resolve({ status: "ok", jahre: [2026], arten: [] }),
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("lässt die Einnahmen-Karte ohne finanzen:ansehen weg", async () => {
    await rendern(detailMit({ finanzenAnsehen: false }), Promise.resolve({ status: "ok", monate, summen: Array(12).fill(100) }));
    expect(screen.queryByText(/Einnahmen der letzten 12 Monate/)).not.toBeInTheDocument();
  });

  it("summiert die Einnahmen und listet jeden Monat in der Tabelle", async () => {
    await rendern(detailMit(), Promise.resolve({ status: "ok", monate, summen: [100, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 700] }));

    expect(screen.getByRole("heading", { name: "Einnahmen der letzten 12 Monate" })).toBeInTheDocument();
    expect(screen.getByText(/1\.000,00\s€/)).toBeInTheDocument();
    const tabelle = screen.getByRole("table", { name: /Einnahmen der letzten 12 Monate/ });
    expect(within(tabelle).getAllByRole("row")).toHaveLength(12);
  });

  it("erklärt, wenn keine Einnahmen gebucht sind", async () => {
    await rendern(detailMit(), Promise.resolve({ status: "ok", monate, summen: Array(12).fill(0) }));
    expect(screen.getByText(/noch keine Einnahmen gebucht/)).toBeInTheDocument();
  });

  it("meldet einen Ladefehler der Einnahmen", async () => {
    await rendern(detailMit(), Promise.resolve({ status: "fehler" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Einnahmen konnten nicht geladen werden");
  });

  describe("Verbrauch", () => {
    const jahre = [2021, 2022, 2023, 2024, 2025, 2026];
    const verbrauch = (arten: Extract<HausVerbrauch, { status: "ok" }>["arten"]): Promise<HausVerbrauch> =>
      Promise.resolve({ status: "ok", jahre, arten });
    const kalt = { schluessel: "kaltwasser|m³", label: "Kaltwasser", typ: "kaltwasser", einheit: "m³", zaehler: 2, summen: [0, 80, 90, 100, 110, 0] };
    const warm = { schluessel: "warmwasser|m³", label: "Warmwasser", typ: "warmwasser", einheit: "m³", zaehler: 1, summen: [0, 20, 30, 40, 50, 0] };
    const strom = { schluessel: "strom|kWh", label: "Strom", typ: "strom", einheit: "kWh", zaehler: 1, summen: [0, 0, 0, 0, 5000, 0] };

    it("stapelt Arten gleicher Einheit: Summe im Kopf, Wert je Art in der Legende, Veränderung zum Vorjahr", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, verbrauch([kalt, warm]));
      expect(screen.getByRole("heading", { name: "Verbrauch 2025" })).toBeInTheDocument();
      // Der Wert steht im Kopf der Karte; die Tabelle für Screenreader nennt ihn nicht als Summe
      expect(screen.getByText("160 m³").tagName).toBe("P");
      expect(screen.getByText(/\+14 % zu 2024/)).toBeInTheDocument();
      expect(screen.getByText(/3 Zähler im Haus/)).toBeInTheDocument();
      const legende = screen.getAllByRole("list").find((l) => within(l).queryByText("Kaltwasser"));
      expect(legende).toHaveTextContent("Kaltwasser110");
      expect(legende).toHaveTextContent("Warmwasser50");
    });

    it("bietet die Einheitenauswahl nur bei mehreren Einheiten an und stapelt nie m³ mit kWh", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, verbrauch([kalt, warm, strom]));
      const auswahl = screen.getByRole("group", { name: "Einheit" });
      expect(within(auswahl).getAllByRole("button").map((b) => b.textContent)).toEqual(["m³", "kWh"]);
      expect(screen.queryByText("Strom")).not.toBeInTheDocument();

      fireEvent.click(within(auswahl).getByRole("button", { name: "kWh" }));
      expect(screen.getByText(/5\.000 kWh/, { selector: "p" })).toBeInTheDocument();
      expect(screen.queryByText("Kaltwasser", { selector: "span" })).not.toBeInTheDocument();
      expect(within(auswahl).getByRole("button", { name: "kWh" })).toHaveAttribute("aria-pressed", "true");
    });

    it("zeigt bei einer einzigen Einheit keine Auswahl", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, verbrauch([kalt, warm]));
      expect(screen.queryByRole("group", { name: "Einheit" })).not.toBeInTheDocument();
    });

    it("liefert die Tabelle für Screenreader mit einer Spalte je Art", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, verbrauch([kalt, warm]));
      const tabelle = screen.getByRole("table", { name: "Verbrauch je Jahr in m³" });
      expect(within(tabelle).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Jahr", "Kaltwasser", "Warmwasser"]);
      expect(within(tabelle).getByRole("row", { name: /2024/ })).toHaveTextContent("100 m³40 m³");
    });

    it("lässt die Karte ohne zaehler:ansehen weg", async () => {
      await rendern(detailMit({ finanzenAnsehen: false, zaehlerAnsehen: false }), null, verbrauch([kalt]));
      expect(screen.queryByRole("heading", { name: /Verbrauch/ })).not.toBeInTheDocument();
    });

    it("erklärt, wenn das Haus keine Zähler hat", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, verbrauch([]));
      expect(screen.getByText(/noch keine Zähler angelegt/)).toBeInTheDocument();
    });

    it("erklärt, wenn die Zähler keine Ablesungen im Zeitraum haben", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, verbrauch([{ ...kalt, summen: Array(6).fill(0) }]));
      expect(screen.getByText(/liegen seit 2021 keine Ablesungen vor/)).toBeInTheDocument();
    });

    it("meldet einen Ladefehler", async () => {
      await rendern(detailMit({ finanzenAnsehen: false }), null, Promise.resolve({ status: "fehler" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Verbrauch konnte nicht geladen werden");
    });
  });
});
