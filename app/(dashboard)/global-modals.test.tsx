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
jest.mock("@/app/(dashboard)/(objekte)/haeuser/actions", () => ({ handleSubmit: jest.fn() }))
jest.mock("@/app/finanzen-actions", () => ({ financeServerAction: jest.fn() }))
jest.mock("@/app/wohnungen-actions", () => ({ wohnungServerAction: jest.fn() }))
jest.mock("@/app/todos-actions", () => ({ aufgabeServerAction: jest.fn() }))
// Preloaded when idle: stand-ins, so the timer flush after each test does not load the real windows
jest.mock("@/components/tenants/tenant-edit-modal", () => ({ TenantEditModal: () => null }))
jest.mock("@/components/houses/house-edit-modal", () => ({ HouseEditModal: () => null }))
jest.mock("@/components/apartments/wohnung-edit-modal", () => ({ WohnungEditModal: () => null }))
jest.mock("@/components/kaution/kaution-auswahl-dialog", () => ({ KautionAuswahlDialog: () => null }))
// Counts its renders: React.Profiler does not reliably report re-renders caused by store updates
const mockConfirmationRenders = jest.fn()
jest.mock("@/components/ui/confirmation-dialog", () => ({
  ConfirmationDialog: ({ title, onConfirm }: { title: string; onConfirm: () => void }) => {
    mockConfirmationRenders()
    return (
      <button type="button" onClick={onConfirm}>
        {title}
      </button>
    )
  },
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
    render(<GlobalModals />)
    act(() => {
      useModalStore.getState().openConfirmationModal({ title: "Wirklich löschen?", description: "", onConfirm: jest.fn() })
    })
    const before = mockConfirmationRenders.mock.calls.length
    expect(before).toBeGreaterThan(0)

    act(() => {
      useModalStore.setState({ isTenantModalDirty: true })
    })
    expect(mockConfirmationRenders.mock.calls.length).toBe(before)

    act(() => {
      useModalStore.getState().openConfirmationModal({ title: "Doch löschen?", description: "", onConfirm: jest.fn() })
    })
    expect(mockConfirmationRenders.mock.calls.length).toBeGreaterThan(before)
    expect(screen.getByText("Doch löschen?")).toBeInTheDocument()
  })

  it.each([
    ["tenants/tenant-edit-modal", "openTenantModal"],
    ["houses/house-edit-modal", "openHouseModal"],
    ["finance/finance-edit-modal", "openFinanceModal"],
    ["apartments/wohnung-edit-modal", "openWohnungModal"],
    ["tasks/aufgabe-edit-modal", "openAufgabeModal"],
  ] as const)("hängt %s erst beim ersten Öffnen ein und lässt es danach eingehängt", (module, open) => {
    render(<GlobalModals />)
    expect(mounted(module)).toBeNull()

    act(() => {
      ;(useModalStore.getState()[open] as () => void)()
    })
    const node = mounted(module)
    expect(node).not.toBeNull()

    // Closing keeps the window mounted (closing animation, no second load)
    act(() => {
      useModalStore.setState({
        isTenantModalOpen: false,
        isHouseModalOpen: false,
        isFinanceModalOpen: false,
        isWohnungModalOpen: false,
        isAufgabeModalOpen: false,
      })
    })
    expect(mounted(module)).toBe(node)
  })

  it("hängt das Betriebskosten-Fenster erst beim ersten Öffnen ein", () => {
    render(<GlobalModals />)
    expect(mounted("finance/betriebskosten-edit-modal")).toBeNull()
    act(() => {
      useModalStore.setState({ isBetriebskostenModalOpen: true })
    })
    expect(mounted("finance/betriebskosten-edit-modal")).not.toBeNull()
  })

  it("lädt die häufigsten Bearbeiten-Fenster vor, sobald der Browser untätig ist", () => {
    let idle: (() => void) | undefined
    window.requestIdleCallback = jest.fn((cb: IdleRequestCallback) => {
      idle = () => cb({ didTimeout: false, timeRemaining: () => 50 })
      return 1
    })
    window.cancelIdleCallback = jest.fn()
    try {
      render(<GlobalModals />)
      expect(window.requestIdleCallback).toHaveBeenCalledTimes(1)
      expect(idle).toBeDefined()
    } finally {
      // @ts-expect-error cleanup of the test double
      delete window.requestIdleCallback
    }
  })

  it.each([
    ["meters/zaehler-modal", { isZaehlerModalOpen: true }],
    ["meters/ablesungen-modal", { isAblesungenModalOpen: true }],
    ["cloud-storage/file-upload-modal", { isUploadModalOpen: true }],
    ["templates/templates-modal", { isTemplatesModalOpen: true }],
    ["tenants/tenant-mail-templates-modal", { isTenantMailTemplatesModalOpen: true }],
    ["tenants/tenant-payment-edit-modal", { isTenantPaymentEditModalOpen: true }],
    ["tenants/tenant-payment-overview-modal", { isTenantPaymentOverviewModalOpen: true }],
  ] as const)("lädt %s erst beim ersten Öffnen", (module, open) => {
    render(<GlobalModals />)
    expect(mounted(module)).toBeNull()
    act(() => {
      useModalStore.setState(open)
    })
    expect(mounted(module)).not.toBeNull()
  })

  it("rendert ohne geöffnetes Fenster keines der globalen Fenster", () => {
    render(<GlobalModals />)
    expect(screen.queryAllByTestId(/^dyn:/)).toHaveLength(0)
  })
})
