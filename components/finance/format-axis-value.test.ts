import { formatAxisValue } from "./format-axis-value"

describe("formatAxisValue", () => {
  it.each([
    [0, "0"],
    [950, "950"],
    [1_000, "1\u00a0Tsd."],
    [12_500, "12,5\u00a0Tsd."],
    [1_400_000, "1,4\u00a0Mio."],
    [-350_000, "-350\u00a0Tsd."],
  ])("kürzt %d auf „%s“", (value, expected) => {
    expect(formatAxisValue(value)).toBe(expected)
  })
})
