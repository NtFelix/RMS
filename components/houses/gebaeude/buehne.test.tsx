import { act, render, screen } from "@testing-library/react";
import { wohnungAusPfad } from "@/components/houses/detail/use-haus-detail-aktionen";
import { HausBuehne, type BuehnenHaus } from "./buehne";

const haus: BuehnenHaus = {
  id: "h1",
  name: "Musterhaus",
  anschrift: "Musterweg 1, 12345 Musterstadt",
  flaeche: 180,
  wohnungen: [
    { id: "w1", name: "EG", groesse: 60, miete: 600, belegt: true },
    { id: "w2", name: "1. OG", groesse: 60, miete: 650, belegt: false },
    { id: "w3", name: "2. OG", groesse: 60, miete: 700, belegt: true },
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
    expect(screen.getByText("2 von 3 belegt")).toBeInTheDocument();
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
