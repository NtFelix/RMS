import React from "react"
import { act, render, screen } from "@testing-library/react"
import { useModalStore } from "@/hooks/use-modal-store"
import { GlobalModals } from "./global-modals"

// Each window loaded via next/dynamic becomes a marker named after its module, so the tests see which windows are
// mounted (and therefore which chunks next/dynamic would load) without pulling in the windows themselves.
jest.mock("next/dynamic", () => (loader: () => unknown) => {
  const name = String(loader).match(/components\/[\w/-]+/)?.[0] ?? "unknown"
  const DynamicMarker = () => <div data-testid={`dyn:${name}`} />
  DynamicMarker.displayName = `Dynamic(${name})`
  return DynamicMarker
})

// The global setup mocks the store; these tests need the real one
jest.mock("@/hooks/use-modal-store", () => jest.requireActual("@/hooks/use-modal-store"))
jest.mock("@/app/mieter-actions", () => ({ handleSubmit: jest.fn() }))
jest.mock("@/app/(dashboard)/haeuser/actions", () => ({ handleSubmit: jest.fn() }))
jest.mock("@/app/finanzen-actions", () => ({ financeServerAction: jest.fn() }))
jest.mock("@/app/wohnungen-actions", () => ({ wohnungServerAction: jest.fn() }))
jest.mock("@/app/todos-actions", () => ({ aufgabeServerAction: jest.fn() }))
jest.mock("@/components/kaution/kaution-auswahl-dialog", () => ({ KautionAuswahlDialog: () => null }))
jest.mock("@/components/ui/confirmation-dialog", () => ({
  ConfirmationDialog: ({ title, onConfirm }: { title: string; onConfirm: () => void }) => (
    <button type="button" onClick={onConfirm}>
      {title}
    </button>
  ),
}))

const initialState = useModalStore.getState()
const mounted = (module: string) => screen.queryByTestId(`dyn:components/${module}`)

beforeEach(() => {
  useModalStore.setState(initialState, true)
})

describe("GlobalModals", () => {
  it("zeigt den globalen Bestätigungsdialog, sobald der Store ihn öffnet", () => {
    const onConfirm = jest.fn()
    render(<GlobalModals />)
    expect(screen.queryByText("Wirklich löschen?")).toBeNull()

    act(() => {
      useModalStore.getState().openConfirmationModal({ title: "Wirklich löschen?", description: "", onConfirm })
    })
    act(() => screen.getByText("Wirklich löschen?").click())

    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it("rendert bei Store-Änderungen, die es nicht anzeigt, nicht neu", () => {
    const commits = jest.fn()
    render(
      <React.Profiler id="modals" onRender={commits}>
        <GlobalModals />
      </React.Profiler>,
    )
    const before = commits.mock.calls.length

    act(() => {
      useModalStore.setState({ isTenantModalDirty: true })
    })

    expect(commits.mock.calls.length).toBe(before)

    act(() => {
      useModalStore.setState({ isTrashBinModalOpen: true })
    })
    expect(commits.mock.calls.length).toBe(before + 1)
  })
})
