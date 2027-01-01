import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ObjekteRahmenFrame, mockPathname } from "@/__tests__/utils/objekte-rahmen";
import { useObjekteSteuerung } from "@/components/objekte/objekte-rahmen";
import { ObjekteLaden } from "./laden";

const nichts = () => {};
function FertigeUebersicht() {
  useObjekteSteuerung({ seite: "objekte", tab: "overview", setTab: nichts });
  return null;
}

afterEach(() => jest.restoreAllMocks());

describe("ObjekteLaden", () => {
  it("zeigt den Platzhalter des angeklickten Tabs, ein späterer Besuch beginnt wieder mit der Karte", async () => {
    const pfad = mockPathname("/haeuser");
    const { rerender } = render(<ObjekteRahmenFrame>{null}</ObjekteRahmenFrame>);
    await userEvent.click(screen.getByRole("link", { name: "Übersicht" }));

    pfad.mockReturnValue("/objekte");
    rerender(<ObjekteRahmenFrame><ObjekteLaden /></ObjekteRahmenFrame>);
    expect(screen.getByRole("status", { name: "Übersicht wird geladen" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Übersicht" })).toHaveAttribute("aria-current", "page");

    rerender(<ObjekteRahmenFrame><FertigeUebersicht /></ObjekteRahmenFrame>);
    rerender(<ObjekteRahmenFrame><ObjekteLaden /></ObjekteRahmenFrame>);
    expect(screen.getByRole("status", { name: "Häuser werden geladen" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Karte" })).toHaveAttribute("aria-current", "page");
  });
});
