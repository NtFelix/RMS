import { cn } from "@/lib/utils"
import { hausgroesse } from "./plaene"
import styles from "./tarifhaus.module.css"

/** Haus in der Größe eines Tarifs. `nachts` zeigt es in beiden Designs bei Nacht. */
export function Tarifhaus({ wohnungen, nachts = false }: { wohnungen: number | null; nachts?: boolean }) {
  return <div aria-hidden="true" className={cn(styles.haus, styles[`haus${hausgroesse(wohnungen)}`], nachts && styles.nachts)} />
}
