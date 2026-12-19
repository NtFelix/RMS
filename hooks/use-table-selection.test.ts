import { act, renderHook } from "@testing-library/react"
import { useTableSelection } from "./use-table-selection"

describe("useTableSelection", () => {
  it("drops hidden rows from the internal selection without bringing them back once they are visible again", () => {
    const all = ["a", "b", "c"]
    const onlyA = ["a"]
    const { result, rerender } = renderHook(({ visible }) => useTableSelection(visible, undefined, undefined), {
      initialProps: { visible: all },
    })

    act(() => result.current.handleSelectAll(true))
    expect(result.current.selected).toEqual(new Set(all))
    expect(result.current.allSelected).toBe(true)

    rerender({ visible: onlyA })
    expect(result.current.selected).toEqual(new Set(["a"]))

    rerender({ visible: [...all] })
    expect(result.current.selected).toEqual(new Set(["a"]))
    expect(result.current.partiallySelected).toBe(true)
  })

  it("reports hidden rows of a controlled selection to the parent and leaves an unaffected selection alone", () => {
    const onSelectionChange = jest.fn()
    const selected = new Set(["a", "b"])
    const { rerender } = renderHook(({ visible }) => useTableSelection(visible, selected, onSelectionChange), {
      initialProps: { visible: ["a", "b", "c"] },
    })
    expect(onSelectionChange).not.toHaveBeenCalled()

    rerender({ visible: ["b", "c"] })
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(["b"]))
  })

  it("writes single toggles through onSelectionChange when controlled", () => {
    const onSelectionChange = jest.fn()
    const visible = ["a", "b"]
    const { result } = renderHook(() => useTableSelection(visible, new Set(["a"]), onSelectionChange))

    act(() => result.current.handleSelectOne("b", true))
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(["a", "b"]))
    act(() => result.current.handleSelectOne("a", false))
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set())
  })
})
