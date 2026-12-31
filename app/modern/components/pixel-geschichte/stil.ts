/** Inline-Styles, die eigene CSS-Variablen setzen */
export type Vars = React.CSSProperties & Record<`--${string}`, string | number>

export const UEBERSCHRIFT = "text-[clamp(2rem,3.8vw,3.375rem)] font-bold leading-[1.05] tracking-[-0.035em] text-balance"
export const FLIESSTEXT = "max-w-[32em] text-lg leading-relaxed"

export const begrenzt = (wert: number) => Math.min(1, Math.max(0, wert))
/** Überschrift einer Spalte oder eines Kastens */
export const ZWISCHENTITEL = "text-[clamp(1.5rem,2.2vw,1.875rem)] font-bold leading-[1.15] tracking-[-0.02em] text-balance"

/** Stelle im Bild, in Kunstpixeln: links, oben, Breite, Höhe */
export type Stelle = readonly [number, number, number, number]
export const stelle = ([l, t, b, h]: Stelle): Vars => ({ "--l": l, "--t": t, "--b": b, "--h": h })
