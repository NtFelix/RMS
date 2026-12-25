// Kurze Achsenwerte für schmale Schirme ("1,4 Mio.", "350 Tsd.")
export function formatAxisValue(value: number): string {
  const format = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 })
  if (Math.abs(value) >= 1_000_000) return `${format(value / 1_000_000)}\u00a0Mio.`
  if (Math.abs(value) >= 1_000) return `${format(value / 1_000)}\u00a0Tsd.`
  return format(value)
}
