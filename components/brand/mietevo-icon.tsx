import { cn } from "@/lib/utils"
import styles from "./mietevo-icon.module.css"
import zeichen from "./mietevo-zeichen.json"

/**
 * The Mietevo mark as inline SVG: a house whose windows are the eyes, blinking every few seconds. Only for places in
 * the app that greet the user, such as the setup guide. Everywhere else use `LOGO_URL`, the still version of the mark.
 * Decorative: put the brand name next to it as text.
 */
export function MietevoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1600 1600" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="1600" height="1600" rx={zeichen.ecke} fill={zeichen.farbe} />
      <g fill="#fff">
        {zeichen.haus.map((d, i) => (
          <path key={d} d={d} {...(i === 0 && { stroke: "#fff", strokeWidth: zeichen.dachkante, strokeLinejoin: "round" as const })} />
        ))}
      </g>
      <g fill={zeichen.farbe} className={styles.augen}>
        {zeichen.augen.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={zeichen.augenradius} />
        ))}
      </g>
    </svg>
  )
}
