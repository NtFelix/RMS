import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TOUR_STATIONS } from "@/constants/tour-stations";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import { HAUS, MIETER, WOHNUNG, statusMit } from "@/lib/onboarding/test-fixtures";
import { FloatingTour, OnboardingStatusContainer } from "./status-container";

const toast = jest.fn();
let isDrawer = false;
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
jest.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => isDrawer }));

const FERTIG = statusMit({ haus: HAUS, wohnung: WOHNUNG, mieter: MIETER, hatAbrechnung: true });
const show = (state: Partial<ReturnType<typeof useOnboardingStore.getState>>) => {
  useOnboardingStore.setState({ status: null, isQuickStartOpen: false, stationIndex: null, isTourPaused: false, stations: TOUR_STATIONS, isCollapsed: false, ...state });
  return render(<><OnboardingStatusContainer /><FloatingTour /></>);
};
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  isDrawer = false;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
});

it.each([
  ["noch nichts geladen ist", null],
  ["die Einführung beendet ist", { ...FERTIG, completed: true }],
  ["der Schnellstart noch nie geschlossen wurde", statusMit({}, { setupCompleted: false })],
])("zeigt nichts, wenn %s", (_, status) => {
  const { container } = show({ status });
  expect(container).toBeEmptyDOMElement();
});

it("zeigt nach „Später weitermachen“ den Stand und führt zurück", async () => {
  show({ status: statusMit({ haus: HAUS }) });
  expect(screen.getByText("2 von 5 erledigt")).toBeInTheDocument();
  expect(screen.getByText("Als Nächstes: Wohnung")).toBeInTheDocument();
  await click("Weitermachen");
  expect(useOnboardingStore.getState().isQuickStartOpen).toBe(true);
});

it("lässt sich ein- und ausklappen", async () => {
  show({ status: statusMit({ haus: HAUS }) });
  await click("Einklappen");
  expect(screen.queryByText("Als Nächstes: Wohnung")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Erste Abrechnung/ }));
  expect(screen.getByText("Als Nächstes: Wohnung")).toBeInTheDocument();
});

it("„Ausblenden“ beendet die Einführung und sagt, wo es weitergeht", async () => {
  const { container } = show({ status: statusMit() });
  await click("Ausblenden");
  expect(container).toBeEmptyDOMElement();
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining("Einstellungen") }));
  expect(global.fetch).toHaveBeenCalledWith("/api/user/onboarding", expect.objectContaining({ body: '{"completed":true}' }));
});

it("bietet am Ende den Rundgang an und führt hindurch", async () => {
  const { container } = show({ status: FERTIG });
  expect(screen.getByText("Alles angelegt")).toBeInTheDocument();
  await click("Rundgang starten");
  expect(screen.getByText("Rundgang, 1 von 3")).toBeInTheDocument();
  await click("Weiter");
  await click("Zurück");
  await click("Weiter");
  await click("Weiter");
  expect(screen.getByText("Ihr Überblick")).toBeInTheDocument();
  await click("Fertig");
  expect(container).toBeEmptyDOMElement();
});

it("begrüßt Mitglieder ohne Rechte zum Anlegen nicht mit „Alles angelegt“", () => {
  show({ status: statusMit({ canCreate: false }), stations: TOUR_STATIONS.slice(2) });
  expect(screen.getByText("Neu hier?")).toBeInTheDocument();
  expect(screen.getByText("Ein kurzer Blick auf Ihr Dashboard.")).toBeInTheDocument();
});

it("zeigt den laufenden Rundgang genau einmal, auch wenn die Leiste eingeklappt ist", () => {
  isDrawer = true;
  show({ status: FERTIG });
  act(() => useOnboardingStore.getState().startTour());
  expect(screen.getAllByText("Rundgang, 1 von 3")).toHaveLength(1);
});

it("zeigt abseits des Rundgangs nicht den Text der Station, sondern den Weg zurück", () => {
  show({ status: FERTIG, stationIndex: 0, isTourPaused: true });
  expect(screen.getByText("Rundgang pausiert")).toBeInTheDocument();
  expect(screen.queryByText(/Hier stehen alle Mieter/)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Rundgang fortsetzen" })).toHaveAttribute("href", "/mieter");
});
