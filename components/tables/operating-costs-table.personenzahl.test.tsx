import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { getAbrechnungModalDataAction } from "@/app/betriebskosten-actions";
import { useModalStore } from "@/hooks/use-modal-store";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { OperatingCostsTable } from "./operating-costs-table";

// Stands in for the lazily loaded modals: shows the notes it gets
jest.mock("next/dynamic", () => () => {
  const ModalStub = ({ personenzahlHinweise }: { personenzahlHinweise?: unknown }) => (
    <div data-testid="modal">{JSON.stringify(personenzahlHinweise)}</div>
  );
  return ModalStub;
});

// Synthetic placeholder data only
const item = {
  id: "nk1", startdatum: "2025-01-01", enddatum: "2025-12-31", nebenkostenart: ["Müll"], betrag: [900], berechnungsart: ["pro Mieter"],
  zaehlerkosten: null, zaehlerverbrauch: null, haeuser_id: "h1", erstellt_von: "u1", haus_name: "Haus A", gesamt_flaeche: 100,
  anzahl_wohnungen: 2, anzahl_mieter: 3,
} as OptimizedNebenkosten;

it("passes the notes on the person count from the loaded data to the Abrechnung modal", async () => {
  const state = { openOperatingCostsOverviewModal: jest.fn() };
  (useModalStore as unknown as jest.Mock).mockImplementation((selector?: (s: unknown) => unknown) => (selector ? selector(state) : state));
  const hinweise = [{ art: "nicht_geladen" }];
  (getAbrechnungModalDataAction as jest.Mock).mockResolvedValue({
    success: true,
    data: { nebenkosten_data: item, tenants: [], rechnungen: [], meters: [], readings: [], personenzahlHinweise: hinweise },
  });
  const user = userEvent.setup();
  render(<OperatingCostsTable nebenkosten={[item]} onDeleteItem={jest.fn()} ownerName="Owner" allHaeuser={[]} />);

  await user.pointer({ keys: "[MouseRight]", target: screen.getByText("Haus A") });
  await user.click(await screen.findByText("Abrechnung erstellen"));

  expect(await screen.findByTestId("modal")).toHaveTextContent(JSON.stringify(hinweise));
});
