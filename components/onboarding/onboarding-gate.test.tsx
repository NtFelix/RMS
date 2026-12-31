import { act, render, screen, waitFor } from "@testing-library/react";
import { TOUR_STATIONS } from "@/constants/tour-stations";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import { statusMit } from "@/lib/onboarding/test-fixtures";
import { OnboardingGate } from "./onboarding-gate";

const push = jest.fn();
const router = { push };
let pathname = "/dashboard";
jest.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => pathname }));
jest.mock("next/dynamic", () => () => () => <div data-testid="quick-start" />);
jest.mock("./status-container", () => ({ FloatingTour: () => null }));

const load = jest.fn();
const originalWidth = window.innerWidth;
const setWidth = (width: number) => Object.defineProperty(window, "innerWidth", { configurable: true, value: width });

beforeEach(() => {
  jest.clearAllMocks();
  pathname = "/dashboard";
  setWidth(1280);
  Element.prototype.getClientRects = () => [{}] as never;
  useOnboardingStore.setState({ status: statusMit(), isQuickStartOpen: false, stationIndex: null, isTourPaused: false, stations: TOUR_STATIONS, load });
});
afterEach(() => {
  setWidth(originalWidth);
  delete (Element.prototype as Partial<Element>).getClientRects;
});

it("öffnet den Schnellstart für neue Nutzer von selbst", async () => {
  load.mockResolvedValue(statusMit({}, { setupCompleted: false }));
  render(<OnboardingGate allowedModules={null} />);
  expect(await screen.findByTestId("quick-start")).toBeInTheDocument();
});

it.each([["bestehende Nutzer", statusMit()], ["einen Ladefehler", null]])("öffnet nichts für %s", async (_, status) => {
  load.mockResolvedValue(status);
  render(<OnboardingGate allowedModules={null} />);
  await act(async () => undefined);
  expect(screen.queryByTestId("quick-start")).not.toBeInTheDocument();
});

it("lädt auf dem Handy nichts und bricht beim Verlassen ab", () => {
  setWidth(375);
  render(<OnboardingGate allowedModules={null} />);
  expect(load).not.toHaveBeenCalled();
  setWidth(1280);
  load.mockResolvedValue(null);
  const { unmount } = render(<OnboardingGate allowedModules={null} />);
  const { signal } = load.mock.calls[0][0];
  unmount();
  expect(signal.aborted).toBe(true);
});

it("Rundgang: öffnet die Seite, markiert die Zeile, sobald sie da ist, und räumt auf", async () => {
  load.mockResolvedValue(null);
  const seite = document.body.appendChild(document.createElement("div"));
  seite.innerHTML = '<button data-tour="mieter-anlegen"></button>';
  const { rerender } = render(<OnboardingGate allowedModules={null} />);
  act(() => useOnboardingStore.getState().startTour());
  expect(push).toHaveBeenCalledWith("/mieter");
  const knopf = seite.querySelector("button")!;
  expect(knopf).not.toHaveAttribute("data-tour-active");

  pathname = "/mieter";
  rerender(<OnboardingGate allowedModules={null} />);
  await waitFor(() => expect(knopf).toHaveAttribute("data-tour-active"));
  const zeile = seite.appendChild(document.createElement("div"));
  zeile.dataset.tenantId = "1";
  // The attribute is set after the element was added, so the next DOM change finds it
  seite.appendChild(document.createElement("i"));
  await waitFor(() => expect(zeile).toHaveAttribute("data-tour-active"));
  expect(knopf).not.toHaveAttribute("data-tour-active");

  act(() => useOnboardingStore.setState({ stationIndex: null }));
  expect(document.querySelector("[data-tour-active]")).toBeNull();
  expect(push).toHaveBeenCalledTimes(1);
  seite.remove();
});

it("Rundgang: folgt dem Nutzer auf die Seite einer Station und pausiert auf anderen, ohne ihn zurückzuholen", () => {
  load.mockResolvedValue(null);
  const { rerender } = render(<OnboardingGate allowedModules={null} />);
  const oeffne = (seite: string) => {
    pathname = seite;
    rerender(<OnboardingGate allowedModules={null} />);
    return useOnboardingStore.getState();
  };
  act(() => useOnboardingStore.getState().startTour());
  expect(useOnboardingStore.getState()).toMatchObject({ stationIndex: 0, isTourPaused: false });
  expect(oeffne("/mieter")).toMatchObject({ stationIndex: 0, isTourPaused: false });
  expect(oeffne("/haeuser")).toMatchObject({ stationIndex: 0, isTourPaused: true });
  expect(push).toHaveBeenCalledTimes(1);
  expect(oeffne("/betriebskosten")).toMatchObject({ stationIndex: 1, isTourPaused: false });
});
