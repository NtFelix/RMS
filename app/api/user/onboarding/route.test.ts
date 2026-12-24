/** @jest-environment node */
import { NextResponse } from "next/server";
import { loadOnboardingProgress } from "@/lib/server/onboarding-progress";
import { requireAuthenticatedUserForApi } from "@/lib/server/route-access";
import { LEER } from "@/lib/onboarding/test-fixtures";
import { GET, POST } from "./route";

jest.mock("@/lib/server/route-access", () => ({ requireAuthenticatedUserForApi: jest.fn() }));
jest.mock("@/lib/server/onboarding-progress", () => ({ loadOnboardingProgress: jest.fn() }));

const auth = requireAuthenticatedUserForApi as jest.Mock;
const loadProgress = loadOnboardingProgress as jest.Mock;
const updateEq = jest.fn();
const update = jest.fn(() => ({ eq: updateEq }));
const single = jest.fn();
const get = (query = "") => GET({ url: `http://localhost/api/user/onboarding${query}` } as never);
const post = (json: () => Promise<unknown>) => POST({ json } as never);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  auth.mockResolvedValue({ user: { id: "user-1" }, supabase: { from: () => ({ update, select: () => ({ eq: () => ({ single }) }) }) } });
  updateEq.mockResolvedValue({ error: null });
  single.mockResolvedValue({ data: { onboarding_completed: false }, error: null });
  loadProgress.mockResolvedValue(LEER);
});

it("liefert den Fortschritt, solange die Einführung läuft", async () => {
  const response = await get();
  expect(await response.json()).toEqual({ completed: false, progress: LEER });
});

it("fragt den Fortschritt für fertige Nutzer nur auf Wunsch ab", async () => {
  single.mockResolvedValue({ data: { onboarding_completed: true }, error: null });
  expect(await (await get()).json()).toEqual({ completed: true, progress: null });
  expect(loadProgress).not.toHaveBeenCalled();
  expect(await (await get("?progress=always")).json()).toEqual({ completed: true, progress: LEER });
});

it("meldet Fehler, statt einen leeren Fortschritt zu liefern", async () => {
  loadProgress.mockRejectedValue(new Error("db"));
  const response = await get();
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "Failed to load onboarding progress" });
  single.mockResolvedValue({ data: null, error: { message: "db" } });
  expect((await get()).status).toBe(500);
});

it.each([true, false])("speichert completed=%s nur für den angemeldeten Nutzer", async (completed) => {
  expect((await post(async () => ({ completed }))).status).toBe(200);
  expect(update).toHaveBeenCalledWith({ onboarding_completed: completed });
  expect(updateEq).toHaveBeenCalledWith("id", "user-1");
});

it("lehnt ungültige Daten ab", async () => {
  expect((await post(async () => ({ completed: "ja" }))).status).toBe(400);
  expect((await post(async () => { throw new SyntaxError(); })).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});

it("verlangt eine Anmeldung", async () => {
  auth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  expect((await get()).status).toBe(401);
  expect((await post(async () => ({ completed: true }))).status).toBe(401);
  expect(update).not.toHaveBeenCalled();
});
