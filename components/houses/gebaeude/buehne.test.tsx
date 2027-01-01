import { act, render, screen, within } from "@testing-library/react";
import { wohnungAusPfad } from "@/components/houses/detail/pfade";
import { HausBuehne, type BuehnenHaus } from "./buehne";

const haus: BuehnenHaus = {
  id: "h1",
  name: "Musterhaus",
  anschrift: "Musterweg 1, 12345 Musterstadt",
  flaeche: 180,
  wohnungen: [
    { id: "w1", name: "EG", groesse: 60, miete: 600, belegt: true, mieter: 2 },
    { id: "w2", name: "1. OG", groesse: 60, miete: 650, belegt: false, mieter: 0 },
    { id: "w3", name: "2. OG", groesse: 60, miete: 700, belegt: true, mieter: 1 },
  ],
};

let mockPfad = "/";
jest.mock("next/navigation", () => ({
  ...jest.requireActual("next/navigation"),
  usePathname: () => mockPfad,
}));
const aufPfad = (pfad: string) => {
  mockPfad = pfad;
};
const schubladen = (c: HTMLElement) => c.querySelectorAll(".gebaeude-schublade");

describe("HausBuehne", () => {
  afterEach(() => jest.useRealTimers());

  it("zeigt das ganze Haus, jede Wohnung ist anklickbar", () => {
    aufPfad("/haeuser/h1");
    const { container } = render(<HausBuehne haus={haus} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Musterhaus");
    expect(screen.getByText("3 Wohnungen, 1 frei")).toBeInTheDocument();
    const zeilen = within(screen.getByRole("list", { name: "Wohnungen im Haus" })).getAllByRole("link");
    expect(zeilen.map((l) => l.getAttribute("href"))).toEqual(["/haeuser/h1/wohnungen/w1", "/haeuser/h1/wohnungen/w2", "/haeuser/h1/wohnungen/w3"]);
    expect(zeilen.map((l) => l.textContent)).toEqual(["EG60 m² · 2 Mieter600 €", "1. OG60 m² · frei650 €", "2. OG60 m² · 1 Mieter700 €"].map((t) => t.replace(/ €/, "\u00a0€")));
    expect([...container.querySelectorAll("svg.gebaeude a")].map((a) => a.getAttribute("href"))).toEqual([
      "/haeuser/h1/wohnungen/w1",
      "/haeuser/h1/wohnungen/w2",
      "/haeuser/h1/wohnungen/w3",
    ]);
    expect(schubladen(container)).toHaveLength(0);
  });

  it("fährt die Wohnung aus dem Pfad heraus und die vorige zurück, ohne das Haus neu aufzubauen", () => {
    jest.useFakeTimers();
    aufPfad("/haeuser/h1");
    const { container, rerender } = render(<HausBuehne haus={haus} />);
    const gebaeude = container.querySelector("svg.gebaeude");

    aufPfad("/haeuser/h1/wohnungen/w2");
    rerender(<HausBuehne haus={{ ...haus }} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("1. OG");
    expect(screen.getByRole("link", { name: "Ganzes Haus zeigen" })).toHaveAttribute("href", "/haeuser/h1");
    expect(container.querySelectorAll(".ist-offen")).toHaveLength(1);

    aufPfad("/haeuser/h1/wohnungen/w3");
    rerender(<HausBuehne haus={{ ...haus }} />);
    expect(schubladen(container)).toHaveLength(2);
    expect(container.querySelectorAll(".ist-offen")).toHaveLength(1);

    act(() => jest.runAllTimers());
    expect(schubladen(container)).toHaveLength(1);
    expect(container.querySelector("svg.gebaeude")).toBe(gebaeude);
  });

  it("zeigt auf dem Mietvertrag den schmalen Kopf der Wohnung mit dem Weg zurück zu ihr", () => {
    aufPfad("/haeuser/h1/wohnungen/w2/vertrag/v1");
    const { container } = render(<HausBuehne haus={haus} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("1. OG");
    expect(screen.getByRole("link", { name: "Zur Wohnung" })).toHaveAttribute("href", "/haeuser/h1/wohnungen/w2");
    expect(screen.queryByRole("link", { name: "Ganzes Haus zeigen" })).not.toBeInTheDocument();
    expect(schubladen(container)).toHaveLength(0);
  });

  it("kürzt die Liste eines großen Hauses, freie Wohnungen zuerst, und verweist auf alle", () => {
    aufPfad("/haeuser/h1");
    const wohnungen = Array.from({ length: 6 }, (_, i) => ({ id: `w${i}`, name: `Whg ${i}`, groesse: 50, miete: 500, belegt: i !== 5, mieter: i === 5 ? 0 : 1 }));
    render(<HausBuehne haus={{ ...haus, wohnungen }} />);
    const namen = within(screen.getByRole("list", { name: "Wohnungen im Haus" })).getAllByText(/^Whg/);
    expect(namen.map((n) => n.textContent)).toEqual(["Whg 5", "Whg 0", "Whg 1", "Whg 2"]);
    expect(screen.getByRole("link", { name: "Alle 6 Wohnungen" })).toHaveAttribute("href", "/haeuser/h1/wohnungen");
  });

  it("nennt ohne Recht auf Mieter nur den Status, keine Anzahl", () => {
    const ohneMieter = { ...haus, wohnungen: haus.wohnungen!.map((w) => ({ ...w, mieter: null })) };
    aufPfad("/haeuser/h1");
    const { rerender } = render(<HausBuehne haus={ohneMieter} />);
    expect(screen.getAllByText(/vermietet$/)).toHaveLength(2);
    aufPfad("/haeuser/h1/finanzen");
    rerender(<HausBuehne haus={{ ...ohneMieter }} />);
    expect(screen.queryByText(/Mieter/)).not.toBeInTheDocument();
  });

  it("zeigt in einem Bereich die Eckdaten statt der Wohnungsliste", () => {
    aufPfad("/haeuser/h1/finanzen");
    render(<HausBuehne haus={haus} />);
    expect(screen.queryByRole("list", { name: "Wohnungen im Haus" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Eckdaten" })).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["3 Wohnungen", "3 Mieter", "180 m²"]);
  });

  it("verrät ohne Recht auf Wohnungen weder Anzahl noch Belegung", () => {
    aufPfad("/haeuser/h1");
    const { container } = render(<HausBuehne haus={{ ...haus, wohnungen: null }} />);
    expect(container.querySelectorAll("svg.gebaeude a")).toHaveLength(0);
    expect(screen.queryByText(/belegt|Wohnung|vermietet/)).not.toBeInTheDocument();
  });

  it("liest die Wohnung nur aus einem Wohnungspfad", () => {
    expect(wohnungAusPfad("/haeuser/h1/wohnungen/w2")).toBe("w2");
    expect(wohnungAusPfad("/haeuser/h1")).toBeNull();
    expect(wohnungAusPfad(null)).toBeNull();
  });
});
