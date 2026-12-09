import React from "react"
import { act, render } from "@testing-library/react"
import { NestedDialogProvider, useNestedDialog } from "./nested-dialog"

type Ctx = ReturnType<typeof useNestedDialog>

// Records the context value of every render of the probe (module state instead of a prop callback called in render)
let seen: Ctx[] = []
function Probe() {
  seen.push(useNestedDialog())
  return null
}

describe("NestedDialogProvider", () => {
  beforeEach(() => {
    seen = []
  })

  it("behält den Context-Wert bei, wenn der Elternteil neu rendert", () => {
    const MemoProbe = React.memo(Probe)
    const { rerender } = render(
      <NestedDialogProvider>
        <MemoProbe />
      </NestedDialogProvider>,
    )
    rerender(
      <NestedDialogProvider>
        <MemoProbe />
      </NestedDialogProvider>,
    )
    // The memoized consumer rendered once: the value did not change
    expect(seen).toHaveLength(1)
  })

  it("vergibt aufsteigende Ebenen, hält registerModal stabil und gibt Ebenen wieder frei", () => {
    render(
      <NestedDialogProvider>
        <Probe />
      </NestedDialogProvider>,
    )
    // Latest value the probe saw
    const ctx = () => seen[seen.length - 1]
    const register = ctx().registerModal
    let first = 0
    let second = 0
    act(() => {
      first = ctx().registerModal()
      second = ctx().registerModal()
    })
    expect([first, second]).toEqual([1, 2])
    expect(ctx().level).toBe(2)
    expect(ctx().registerModal).toBe(register)

    act(() => ctx().unregisterModal(second))
    expect(ctx().level).toBe(1)
    act(() => ctx().unregisterModal(first))
    expect(ctx().level).toBe(0)
  })
})
