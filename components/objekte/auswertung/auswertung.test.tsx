import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { berechneAuswertung } from "@/lib/objekte-auswertung";
import type { BestandWohnung, ObjekteRechte } from "@/lib/server/objekte-bestand";
import { AuswertungAnsicht } from "./auswertung";

const haus = (n: number) => ({ id: `h${n}`, name: `Haus ${n}`, ort: "Musterstadt" });
const wohnung = (id: string, hausId: string | null, rest: Partial<BestandWohnung> = {}): BestandWohnung => ({
  id, name: `Wohnung ${id}`, hausId, groesse: 50, miete: 500, belegt: true, ...rest,
});
const BESTAND = [
  wohnung("a", "h1", { miete: 1000 }),
  wohnung("b", "h1", { miete: 200, belegt: false }),
  wohnung("c", "h2", { miete: 600, belegt: false }),
  wohnung("d", "h3", { miete: 900 }),
];

function zeige(haeuser = [haus(1), haus(2), haus(3)], wohnungen = BESTAND, rechte: Partial<ObjekteRechte> = {}) {
  render(<AuswertungAnsicht auswertung={berechneAuswertung(haeuser, wohnungen, { haeuserAnsehen: true, wohnungenAnsehen: true, ...rechte })} />);
}
const block = (name: string) => within(screen.getByRole("region", { name }));
const hausZeilen = () =>
  block("Häuser im Vergleich").getAllByRole("link").filter((l) => /^\/haeuser\/[^/]+$/.test(l.getAttribute("href")!)).map((l) => l.textContent);

describe("AuswertungAnsicht", () => {
  it("zeigt Soll-Miete, vermieteten Teil und Leerstand, die zusammenpassen", () => {
    zeige();
    const kennzahlen = screen.getByRole("region", { name: "Miete und Leerstand" });
    expect(kennzahlen).toHaveTextContent(/2\.700\s€Soll-Miete im Monat/);
    expect(kennzahlen).toHaveTextContent(/1\.900\s€davon vermietet70 % der Soll-Miete/);
    expect(kennzahlen).toHaveTextContent(/800\s€entgeht durch Leerstand2 freie Wohnungen/);
  });

  it("sortiert die Häuser nach Leerstand und auf Klick nach jeder Spalte", async () => {
    zeige();
    expect(hausZeilen()).toEqual(["Haus 2", "Haus 1", "Haus 3"]);
    expect(screen.getByRole("columnheader", { name: "Leerstand" })).toHaveAttribute("aria-sort", "descending");

    await userEvent.click(screen.getByRole("button", { name: "Soll-Miete" }));
    expect(hausZeilen()).toEqual(["Haus 1", "Haus 3", "Haus 2"]);
    await userEvent.click(screen.getByRole("button", { name: "Soll-Miete" }));
    expect(hausZeilen()).toEqual(["Haus 2", "Haus 3", "Haus 1"]);
    await userEvent.click(screen.getByRole("button", { name: "Haus" }));
    expect(hausZeilen()).toEqual(["Haus 1", "Haus 2", "Haus 3"]);
  });

  it("klappt ein Haus zu seinen Wohnungen auf und wieder zu", async () => {
    zeige();
    const tabelle = block("Häuser im Vergleich");
    const knopf = tabelle.getByRole("button", { name: "Wohnungen von Haus 1" });
    // Der Pfeil steht vor dem Namen des Hauses
    expect(knopf.compareDocumentPosition(tabelle.getByRole("link", { name: "Haus 1" }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(tabelle.queryByText("Wohnung a")).not.toBeInTheDocument();
    await userEvent.click(knopf);
    expect(knopf).toHaveAttribute("aria-expanded", "true");
    expect(tabelle.getByRole("link", { name: "Wohnung a" })).toHaveAttribute("href", "/haeuser/h1/wohnungen/a");
    expect(tabelle.queryByText("Wohnung c")).not.toBeInTheDocument();
    await userEvent.click(knopf);
    expect(tabelle.queryByText("Wohnung a")).not.toBeInTheDocument();
  });

  it("hält Wohnungen ohne Haus am Ende und ohne Link", async () => {
    zeige([haus(1)], [wohnung("a", "h1"), wohnung("x", null, { miete: 5000, belegt: false })]);
    const zeilen = block("Häuser im Vergleich").getAllByRole("row");
    expect(zeilen.at(-1)).toHaveTextContent("Ohne Haus");
    await userEvent.click(screen.getByRole("button", { name: "Wohnungen von Ohne Haus" }));
    expect(screen.queryByRole("link", { name: "Wohnung x" })).not.toBeInTheDocument();
  });

  it("zeigt bei vielen Häusern zuerst zehn", async () => {
    const viele = Array.from({ length: 12 }, (_, i) => haus(i + 1));
    zeige(viele, viele.map((h) => wohnung(h.id, h.id)));
    expect(hausZeilen()).toHaveLength(10);
    await userEvent.click(screen.getByRole("button", { name: "Alle 12 anzeigen" }));
    expect(hausZeilen()).toHaveLength(12);
  });

  it.each([
    [5, 5, null],
    [6, 6, null],
    [8, 6, "3 weitere"],
  ])("Miete nach Haus: %i Häuser ergeben %i Teile", (anzahl, teile, rest) => {
    const viele = Array.from({ length: anzahl }, (_, i) => haus(i + 1));
    zeige(viele, viele.map((h, i) => wohnung(h.id, h.id, { miete: 1000 - i * 100 })));
    const ring = block("Miete nach Haus");
    expect(ring.getAllByTestId("ring-teil")).toHaveLength(teile);
    if (rest) expect(ring.getByText(rest)).toBeInTheDocument();
    else expect(ring.queryByText(/weitere/)).not.toBeInTheDocument();
  });

  it("zeigt den Wert eines Ringteils in der Mitte, solange der Zeiger darauf steht", async () => {
    zeige();
    const ring = block("Belegung");
    expect(ring.getByText("belegt")).toBeInTheDocument();
    await userEvent.hover(ring.getAllByTestId("ring-teil")[1]);
    expect(ring.getAllByText("Frei")).toHaveLength(2);
    expect(ring.queryByText("belegt")).not.toBeInTheDocument();
  });

  it("zeichnet die Säulen im Verhältnis ihrer Werte", () => {
    zeige([haus(1)], [wohnung("a", "h1"), wohnung("b", "h1"), wohnung("c", "h1", { groesse: 80 })]);
    const hoehen = block("Wohnungen nach Größe").getAllByTestId("saeule").map((s) => s.style.height);
    expect(hoehen).toEqual(["0%", "100%", "50%", "0%"]);
  });

  it("zeigt ohne wohnungen:ansehen nur die Zahlen je Haus", () => {
    zeige(undefined, undefined, { wohnungenAnsehen: false });
    expect(hausZeilen()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Wohnungen von/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Haus");
    for (const name of ["Wohnungen nach Größe", "Miete pro m² nach Wohnungsgröße", "Teuerster Leerstand"]) {
      expect(screen.queryByRole("region", { name })).not.toBeInTheDocument();
    }
  });

  it("zeigt ohne haeuser:ansehen keine Zahlen je Haus und keine Links dorthin", () => {
    zeige(undefined, undefined, { haeuserAnsehen: false });
    for (const name of ["Miete nach Haus", "Häuser im Vergleich", "Miete pro m² nach Haus"]) {
      expect(screen.queryByRole("region", { name })).not.toBeInTheDocument();
    }
    expect(block("Teuerster Leerstand").getByText("Wohnung c")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("bleibt ohne Bestand verständlich", () => {
    zeige([], []);
    expect(screen.getByText("Noch keine Häuser angelegt.")).toBeInTheDocument();
    expect(screen.getByText("Noch keine Wohnungen angelegt.")).toBeInTheDocument();
    expect(screen.getByText("Keine freie Wohnung.")).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  });
});
