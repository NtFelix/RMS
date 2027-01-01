import { act, render, renderHook } from "@testing-library/react";
import { useFeatureFlagEnabled } from "posthog-js/react";
import { VorlagenRechtSync } from "@/components/templates/vorlagen-recht-sync";
import { KEINE_VORLAGEN_RECHTE, useModalStore } from "@/hooks/use-modal-store";
import { useVorlagenSichtbar } from "./use-vorlagen-sichtbar";

// `jest.setup.js` ersetzt den Store global durch einen Mock: hier läuft der echte Store.
jest.mock("@/hooks/use-modal-store", () => jest.requireActual("@/hooks/use-modal-store"));
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }));
const mockFlag = useFeatureFlagEnabled as jest.Mock;
const NUR_ANSEHEN = { ...KEINE_VORLAGEN_RECHTE, ansehen: true };

describe("useVorlagenSichtbar", () => {
  afterEach(() => act(() => useModalStore.getState().setVorlagenRechte(KEINE_VORLAGEN_RECHTE)));

  it.each([
    [true, NUR_ANSEHEN, true],
    [true, KEINE_VORLAGEN_RECHTE, false],
    [true, { ...KEINE_VORLAGEN_RECHTE, bearbeiten: true }, false],
    [false, NUR_ANSEHEN, false],
    [undefined, NUR_ANSEHEN, false],
  ])("Flag %s, Rechte %j: %s", (flag, rechte, erwartet) => {
    mockFlag.mockReturnValue(flag);
    act(() => useModalStore.getState().setVorlagenRechte(rechte));
    expect(renderHook(() => useVorlagenSichtbar()).result.current).toBe(erwartet);
  });

  it("VorlagenRechtSync schreibt die Rechte und nimmt sie beim Verlassen zurück", () => {
    const { unmount } = render(<VorlagenRechtSync rechte={NUR_ANSEHEN} userId="user-1" />);
    expect(useModalStore.getState().vorlagenRechte).toEqual(NUR_ANSEHEN);
    unmount();
    expect(useModalStore.getState().vorlagenRechte).toEqual(KEINE_VORLAGEN_RECHTE);
  });
});
