import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { Nebenkosten } from "@/lib/types";
import { AbrechnungModal } from "./abrechnung-modal";

jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: jest.fn() }), toast: jest.fn() }));

// Synthetic placeholder data only
const nebenkosten = (berechnungsart: string) => ({
  id: "nk-1", startdatum: "2025-01-01", enddatum: "2025-12-31", nebenkostenart: ["Müll"], betrag: [900],
  berechnungsart: [berechnungsart], haeuser_id: "haus-1", zaehlerkosten: {}, Haeuser: { name: "Musterhaus" }, gesamtFlaeche: 100,
}) as unknown as Nebenkosten;

// Stable references: the calculation effect depends on them
const LEER: never[] = [];

const zeige = (berechnungsart: string) => render(
  <AbrechnungModal
    isOpen
    onClose={jest.fn()}
    nebenkostenItem={nebenkosten(berechnungsart)}
    tenants={LEER}
    rechnungen={LEER}
    meters={LEER}
    readings={LEER}
    actualPayments={LEER}
    ownerName="Test"
    ownerAddress="Test"
    personenzahlHinweise={[{ art: "auszug", mieter: "Test Eins", ab: "2025-07-01", anzahl: 3 }]}
  />
);

describe("AbrechnungModal, notes on the person count", () => {
  it("shows the note for a cost item split pro Mieter", () => {
    zeige("pro Mieter");
    expect(screen.getByText(/Test Eins: Nach einem Auszug zählen ab 1\.7\.2025 weiter 3 Personen/)).toBeVisible();
  });

  it("does not show it without such a cost item", () => {
    zeige("pro Fläche");
    expect(screen.queryByText(/Nach einem Auszug/)).not.toBeInTheDocument();
  });
});
