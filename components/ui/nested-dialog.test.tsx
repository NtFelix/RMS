import React from "react"
import { act, render } from "@testing-library/react"
import { NestedDialogProvider, useNestedDialog } from "./nested-dialog"

type Ctx = ReturnType<typeof useNestedDialog>

function Probe({ onValue }: { onValue: (value: Ctx) => void }) {
  onValue(useNestedDialog())
  return null
}

describe("NestedDialogProvider", () => {
  it("behält den Context-Wert bei, wenn der Elternteil neu rendert", () => {
    const values: Ctx[] = []
    const MemoProbe = React.memo(Probe)
    const onValue = (value: Ctx) => values.push(value)
    const { rerender } = render(
      <NestedDialogProvider>
        <MemoProbe onValue={onValue} />
      </NestedDialogProvider>,
    )
    rerender(
      <NestedDialogProvider>
        <MemoProbe onValue={onValue} />
      </NestedDialogProvider>,
    )
    // The memoized consumer rendered once: the value did not change
    expect(values).toHaveLength(1)
  })

  it("vergibt aufsteigende Ebenen, hält registerModal stabil und gibt Ebenen wieder frei", () => {
    let ctx: Ctx | undefined
    render(
      <NestedDialogProvider>
        <Probe onValue={(value) => (ctx = value)} />
      </NestedDialogProvider>,
    )
    const register = ctx!.registerModal
    let first = 0
    let second = 0
    act(() => {
      first = ctx!.registerModal()
      second = ctx!.registerModal()
    })
    expect([first, second]).toEqual([1, 2])
    expect(ctx!.level).toBe(2)
    expect(ctx!.registerModal).toBe(register)

    act(() => ctx!.unregisterModal(second))
    expect(ctx!.level).toBe(1)
    act(() => ctx!.unregisterModal(first))
    expect(ctx!.level).toBe(0)
  })
})
