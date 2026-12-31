import { screen } from "@testing-library/react";
import { createObjekteUebersicht, renderInObjekteRahmen } from "@/__tests__/utils/objekte-rahmen";

afterEach(() => jest.restoreAllMocks());

describe("ObjekteRail: Kennzahlen", () => {
  it("zeigt die Zahlen des Servers, auch eine echte Null", () => {
    renderInObjekteRahmen(<div />, { pathname: "/haeuser", daten: createObjekteUebersicht({ haeuser: 3 }) });
    expect(screen.getByText("Häuser gesamt").parentElement).toHaveTextContent("3");
    expect(screen.getByText("Freie Wohnungen").parentElement).toHaveTextContent("0");
  });

  it("zeigt einen Strich statt einer falschen Null, wenn die Daten fehlen", () => {
    renderInObjekteRahmen(<div />, { pathname: "/haeuser", daten: createObjekteUebersicht({ verfuegbar: false }) });
    for (const label of ["Häuser gesamt", "Wohnungen gesamt", "Freie Wohnungen", "Ø Miete pro m²"]) {
      expect(screen.getByText(label).parentElement).toHaveTextContent("–");
    }
  });
});
