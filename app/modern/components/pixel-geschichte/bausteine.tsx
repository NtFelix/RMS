import { cn } from "@/lib/utils"
import styles from "./seite.module.css"
import type { Vars } from "./stil"

interface WahlProps {
  /** Name der Gruppe für Screenreader */
  name: string
  optionen: readonly string[]
  /** Nummer der gewählten Option, -1 für keine */
  gewaehlt: number
  onWahl: (nr: number) => void
  className?: string
}

/** Knopfreihe, aus der genau eine Option gewählt ist */
export function Wahl({ name, optionen, gewaehlt, onWahl, className }: WahlProps) {
  return (
    <div role="group" aria-label={name} className={cn(styles.wahl, className)}>
      {optionen.map((option, i) => (
        <button key={option} type="button" className={styles.taste} aria-pressed={i === gewaehlt} onClick={() => onWahl(i)}>
          {option}
        </button>
      ))}
    </div>
  )
}

/** Stelle im Bild, in Kunstpixeln: links, oben, Breite, Höhe */
export type Stelle = readonly [number, number, number, number]
export const stelle = ([l, t, b, h]: Stelle): Vars => ({ "--l": l, "--t": t, "--b": b, "--h": h })

interface SzeneProps {
  /** Klasse mit dem Hintergrundbild */
  bild: string
  beschreibung: string
  /** Auf diesen Kunstpixel fährt die Szene auf dem Handy */
  x: number
  className?: string
  children?: React.ReactNode
}

/** Bild über die ganze Fensterbreite. Darüber liegen die anklickbaren Stellen. */
export function Szene({ bild, beschreibung, x, className, children }: SzeneProps) {
  return (
    <div className={cn(styles.szene, className)}>
      <div className={cn(styles.film, bild)} style={{ "--x": x } as Vars}>
        <span role="img" aria-label={beschreibung} className="absolute inset-0" />
        {children}
      </div>
    </div>
  )
}

/** Bildstreifen am Ende eines Abschnitts. `hoehe` in Kunstpixeln */
export function Streifen({ bild, hoehe, beschreibung }: { bild: string; hoehe: number; beschreibung: string }) {
  return <div role="img" aria-label={beschreibung} className={cn(styles.streifen, bild)} style={{ "--h": hoehe } as Vars} />
}
