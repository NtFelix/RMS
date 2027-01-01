import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ObjekteRahmenFrame, mockPathname } from "@/__tests__/utils/objekte-rahmen";
import type { House } from "@/components/tables/house-table";
import { useModalStore } from "@/hooks/use-modal-store";
import { berechneAuswertung } from "@/lib/objekte-auswertung";
import type { HaeuserListe } from "@/lib/server/haeuser-liste";
import HaeuserClientView from "../haeuser/client-wrapper";
import { ObjekteClientView } from "./client-wrapper";

// Der echte Hook liest die Adresse über den hier festen useSearchParams-Mock und würde den Tab sofort zurücksetzen
jest.mock("@/hooks/use-tab-params", () => {
  const { useState } = jest.requireActual("react");
  return { useTabParams: (start: string) => useState(start) };
});

// Synthetische Platzhalter
const HAEUSER: House[] = [
  { id: "1", name: "Haus Alpha", ort: "Musterstadt", totalApartments: 2, freeApartments: 1, belegung: [true, false] },
  { id: "2", name: "Haus Beta", ort: "Beispielort", totalApartments: 0, freeApartments: 0, belegung: [] },
];
const RECHTE = { canCreate: true, canEdit: true, canDelete: true };
const AUSWERTUNG = berechneAuswertung([{ id: "1", name: "Haus Alpha", ort: null }], [], { haeuserAnsehen: true, wohnungenAnsehen: true });
const liste = (rechte: Partial<typeof RECHTE> = {}): HaeuserListe => ({ status: "ok", haeuser: HAEUSER, rechte: { ...RECHTE, ...rechte } });

const alpha = () => screen.queryByRole("link", { name: "Haus Alpha, 1 von 2 belegt" });
const beta = () => screen.getByRole("link", { name: "Haus Beta, Keine Wohnungen" });
const openHouseModal = jest.fn();

function zeige(haeuser: HaeuserListe = liste(), auswertung: typeof AUSWERTUNG | null = AUSWERTUNG) {
  const pfad = mockPathname("/objekte");
  return { pfad, ...render(<ObjekteRahmenFrame><ObjekteClientView haeuser={haeuser} auswertung={auswertung} /></ObjekteRahmenFrame>) };
}

beforeEach(() => {
  openHouseModal.mockClear();
  const store = { openHouseModal };
  (useModalStore as unknown as jest.Mock).mockImplementation((waehle?: (s: typeof store) => unknown) => (waehle ? waehle(store) : store));
});
afterEach(() => jest.restoreAllMocks());

describe("Tabs von /objekte", () => {
  it("öffnet mit der Karte und schaltet ohne Seitenwechsel zur Übersicht und zurück", async () => {
    zeige();
    expect(screen.getByRole("button", { name: "Karte" })).toHaveAttribute("aria-pressed", "true");
    expect(alpha()).toHaveAttribute("href", "/haeuser/1");
    expect(screen.getByTestId("filter-all")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Übersicht" }));
    expect(screen.getByTestId("objekte-auswertung")).toBeInTheDocument();
    expect(alpha()).not.toBeInTheDocument();
    expect(screen.queryByTestId("filter-all")).not.toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveTextContent("ObjekteÜbersicht");

    await userEvent.click(screen.getByRole("button", { name: "Karte" }));
    expect(alpha()).toBeInTheDocument();
  });

  it("zeigt ohne haeuser:ansehen nur die Übersicht, ohne Neues Haus und ohne Umschalter", () => {
    zeige({ status: "keinRecht" });
    expect(screen.getByTestId("objekte-auswertung")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Haus hinzufügen" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Karte" })).toHaveAttribute("href", "/objekte");
  });

  it("meldet einen Ladefehler der Häuser, die Übersicht bleibt erreichbar", async () => {
    zeige({ status: "fehler" });
    expect(screen.getByRole("alert")).toHaveTextContent("Fehler beim Laden der Häuser");
    await userEvent.click(screen.getByRole("button", { name: "Übersicht" }));
    expect(screen.getByTestId("objekte-auswertung")).toBeInTheDocument();
  });

  it("meldet fehlende Zahlen in der Übersicht statt Nullen", async () => {
    zeige(liste(), null);
    await userEvent.click(screen.getByRole("button", { name: "Übersicht" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Fehler beim Laden der Übersicht");
  });
});

describe("Karte", () => {
  it("filtert nach Suche und Belegung und nimmt beides in die Tabelle mit", async () => {
    const { pfad, rerender } = zeige();
    await userEvent.click(screen.getByTestId("filter-vacant"));
    expect(alpha()).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Haus Beta/ })).not.toBeInTheDocument();

    pfad.mockReturnValue("/haeuser");
    rerender(<ObjekteRahmenFrame><HaeuserClientView enrichedHaeuser={HAEUSER} /></ObjekteRahmenFrame>);
    expect(screen.getByTestId("filter-vacant")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Haus Beta")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Suchen" }));
    await userEvent.type(screen.getByTestId("search-input"), "gibt es nicht");
    pfad.mockReturnValue("/objekte");
    rerender(<ObjekteRahmenFrame><ObjekteClientView haeuser={liste()} auswertung={AUSWERTUNG} /></ObjekteRahmenFrame>);
    expect(screen.getByText("Kein Haus passt zu Suche und Filter")).toBeInTheDocument();
  });

  it("öffnet per Rechtsklick das Menü der Tabelle für dieses Haus", async () => {
    zeige(liste({ canDelete: false }));
    fireEvent.contextMenu(beta());
    expect(await screen.findByRole("menuitem", { name: "Löschen" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("menuitem", { name: "Bearbeiten" }));
    await waitFor(() => expect(openHouseModal).toHaveBeenCalledWith(expect.objectContaining({ name: "Haus Beta" }), expect.any(Function), false));
  });

  it("lässt das Menü nach langem Drücken offen, statt dem Link zu folgen", async () => {
    zeige();
    const haus = beta();
    fireEvent.contextMenu(haus);
    await screen.findByRole("menuitem", { name: "Bearbeiten" });
    // fireEvent liefert false, wenn der Klick abgefangen wurde
    expect(fireEvent.click(haus)).toBe(false);
    expect(screen.getByRole("menuitem", { name: "Bearbeiten" })).toBeInTheDocument();
  });

  it("sperrt Bearbeiten im Menü ohne Recht dazu", async () => {
    zeige(liste({ canEdit: false }));
    fireEvent.contextMenu(beta());
    expect(await screen.findByRole("menuitem", { name: "Bearbeiten" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menuitem", { name: "Löschen" })).not.toHaveAttribute("aria-disabled");
  });
});
