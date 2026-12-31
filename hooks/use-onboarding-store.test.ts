import { useOnboardingStore } from "./use-onboarding-store";
import { TOUR_STATIONS } from "@/constants/tour-stations";
import { HAUS, MIETER, WOHNUNG, statusMit } from "@/lib/onboarding/test-fixtures";

const fetchMock = jest.fn();
const FERTIG = { haus: HAUS, wohnung: WOHNUNG, mieter: MIETER, hatAbrechnung: true };
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url, init]) => [url, JSON.parse(init.body)]);

/** Answers the two GET requests with this status. */
function serve({ setup, completed, progress }: ReturnType<typeof statusMit>) {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => ({
    ok: true,
    json: async () => (init?.method === "POST" ? {} : url === "/api/user/setup" ? setup : { completed, progress }),
  }));
}

beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  fetchMock.mockReset();
  global.fetch = fetchMock;
  useOnboardingStore.setState({ status: null, isQuickStartOpen: false, stationIndex: null, stations: TOUR_STATIONS, isCollapsed: false });
});
afterEach(() => jest.restoreAllMocks());

const store = () => useOnboardingStore.getState();

it("lädt Einrichtung und Fortschritt", async () => {
  serve(statusMit({ haus: HAUS }));
  await expect(store().load()).resolves.toEqual(statusMit({ haus: HAUS }));
  expect(store().status?.progress?.haus).toEqual(HAUS);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/user/setup", "/api/user/onboarding"]);
});

it("behält den alten Stand, wenn das Laden scheitert", async () => {
  const vorher = statusMit();
  useOnboardingStore.setState({ status: vorher });
  fetchMock.mockResolvedValue({ ok: false, status: 500 });
  await expect(store().load()).resolves.toBeNull();
  expect(store().status).toBe(vorher);
});

it("verwirft das Ergebnis eines abgebrochenen Ladens", async () => {
  serve(statusMit());
  const controller = new AbortController();
  const laden = store().load({ signal: controller.signal });
  controller.abort();
  await expect(laden).resolves.toBeNull();
  expect(store().status).toBeNull();
});

it("aktualisiert nach dem Speichern in Formularen nur, solange die Einführung läuft", () => {
  serve(statusMit());
  store().refresh();
  useOnboardingStore.setState({ status: { ...statusMit(null), completed: true } });
  store().refresh();
  expect(fetchMock).not.toHaveBeenCalled();
  useOnboardingStore.setState({ status: statusMit() });
  store().refresh();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("merkt sich beim ersten „Später weitermachen“, dass die Seite nicht mehr von selbst aufgeht", () => {
  serve(statusMit());
  useOnboardingStore.setState({ status: statusMit({}, { setupCompleted: false }), isQuickStartOpen: true });
  store().pauseQuickStart();
  expect(store()).toMatchObject({ isQuickStartOpen: false, status: { completed: false, setup: { setupCompleted: true } } });
  expect(posts()).toEqual([["/api/user/setup", { skipSetup: true }]]);
  store().pauseQuickStart();
  expect(posts()).toHaveLength(1);
});

it("lässt niemanden auf der Seite gefangen, wenn das Merken scheitert", () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  useOnboardingStore.setState({ status: statusMit({}, { setupCompleted: false }), isQuickStartOpen: true });
  store().pauseQuickStart();
  expect(store().isQuickStartOpen).toBe(false);
});

it("beendet den Rundgang dauerhaft", () => {
  serve(statusMit(FERTIG));
  useOnboardingStore.setState({ status: statusMit(FERTIG) });
  store().startTour();
  store().goToStation(1);
  store().goToStation(99);
  expect(store().stationIndex).toBe(1);
  store().finish("completed");
  expect(store()).toMatchObject({ stationIndex: null, status: { completed: true } });
  expect(posts()).toEqual([["/api/user/onboarding", { completed: true }]]);
});

it("startet in den Einstellungen neu: offene Fragen führen zum Schnellstart, sonst der Rundgang", async () => {
  serve({ ...statusMit({ haus: HAUS }), completed: true });
  await expect(store().restart()).resolves.toBe(true);
  expect(store()).toMatchObject({ isQuickStartOpen: true, stationIndex: null, status: { completed: false } });
  expect(fetchMock.mock.calls[1][0]).toBe("/api/user/onboarding?progress=always");
  expect(posts()).toEqual([["/api/user/onboarding", { completed: false }]]);

  serve({ ...statusMit(FERTIG), completed: true });
  await store().restart();
  expect(store()).toMatchObject({ isQuickStartOpen: false, stationIndex: 0 });
});

it("meldet einen gescheiterten Neustart", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  await expect(store().restart()).resolves.toBe(false);
  expect(store()).toMatchObject({ isQuickStartOpen: false, stationIndex: null });
});

it("speichert im Browser nur, ob der Container eingeklappt ist", () => {
  useOnboardingStore.setState({ status: statusMit(FERTIG) });
  store().setCollapsed(true);
  expect(JSON.parse(localStorage.getItem("onboarding-storage")!).state).toEqual({ isCollapsed: true });
});

it("eine ältere Antwort überschreibt weder das Beenden noch einen neueren Stand", async () => {
  useOnboardingStore.setState({ status: statusMit() });
  serve(statusMit({ haus: HAUS }));
  const vorDemBeenden = store().load();
  store().finish("declined");
  await vorDemBeenden;
  expect(store().status?.completed).toBe(true);

  const antworten: (() => void)[] = [];
  const spaeter = (status: ReturnType<typeof statusMit>) =>
    fetchMock.mockImplementation((url: string) => new Promise((resolve) => {
      antworten.push(() => resolve({ ok: true, json: async () => (url === "/api/user/setup" ? status.setup : { completed: false, progress: status.progress }) }));
    }));
  spaeter(statusMit());
  const alt = store().load();
  spaeter(statusMit({ haus: HAUS }));
  const neu = store().load();
  antworten.slice(2).forEach((antworte) => antworte());
  await neu;
  antworten.slice(0, 2).forEach((antworte) => antworte());
  await alt;
  expect(store().status?.progress?.haus).toEqual(HAUS);
});
