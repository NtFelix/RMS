/** Inline-Styles, die eigene CSS-Variablen setzen */
export type Vars = React.CSSProperties & Record<`--${string}`, string | number>

export const UEBERSCHRIFT = "text-[clamp(2rem,3.8vw,3.375rem)] font-bold leading-[1.05] tracking-[-0.035em] text-balance"
export const FLIESSTEXT = "max-w-[32em] text-lg leading-relaxed"

export const begrenzt = (wert: number) => Math.min(1, Math.max(0, wert))
