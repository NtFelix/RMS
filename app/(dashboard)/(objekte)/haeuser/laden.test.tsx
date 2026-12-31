import { render, screen } from "@testing-library/react";
import { createObjekteUebersicht, mockPathname } from "@/__tests__/utils/objekte-rahmen";
import { merkeHaeuserAnsicht, vergissHaeuserAnsicht, type HaeuserAnsicht } from "@/components/houses/ansicht";
import { ObjekteRahmenProvider, useObjekteSteuerung } from "@/components/objekte/objekte-rahmen";
import { ObjekteTopBar } from "@/components/objekte/objekte-top-bar";
import { HaeuserLaden } from "./laden";

jest.mock("./skeleton", () => ({ HaeuserSkeleton: () => <p>Tabelle lädt</p>, HaeuserKarteSkeleton: () => <p>Karte lädt</p> }));

const nichts = () => {};
function Haeuserseite({ ansicht }: { ansicht: HaeuserAnsicht }) {
  useObjekteSteuerung({ liste: "haeuser", tab: ansicht, setTab: nichts, filter: "all", setFilter: nichts, filterCounts: {} });
  return null;
}

beforeEach(vergissHaeuserAnsicht);
afterEach(() => jest.restoreAllMocks());

describe("HaeuserLaden", () => {
  it.each([
    [null, "Karte lädt"],
    ["portfolio", "Karte lädt"],
    ["houses", "Tabelle lädt"],
    ["overview", "Tabelle lädt"],
  ] as const)("gemerkte Ansicht %s: %s", (ansicht, platzhalter) => {
    mockPathname("/haeuser");
    if (ansicht) merkeHaeuserAnsicht(ansicht);
    render(
      <ObjekteRahmenProvider daten={createObjekteUebersicht()}>
        <HaeuserLaden />
      </ObjekteRahmenProvider>,
    );
    expect(screen.getByText(platzhalter)).toBeInTheDocument();
  });
});

describe("Breadcrumb in einem Haus", () => {
  it.each(["portfolio", "houses", "overview"] as const)("führt nach %s zurück, wenn man von dort kam", (ansicht) => {
    const pfad = mockPathname("/haeuser");
    const seite = (inhalt: React.ReactNode) => (
      <ObjekteRahmenProvider daten={createObjekteUebersicht({ hausNamen: { h1: "Musterhaus" } })}>
        <ObjekteTopBar />
        {inhalt}
      </ObjekteRahmenProvider>
    );
    const { rerender } = render(seite(<Haeuserseite ansicht={ansicht} />));
    pfad.mockReturnValue("/haeuser/h1");
    rerender(seite(null));
    expect(screen.getByRole("link", { name: "Häuser" })).toHaveAttribute("href", `/haeuser?tab=${ansicht}`);
  });
});
