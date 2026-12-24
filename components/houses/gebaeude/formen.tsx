import type { Form } from "./zeichner";

const KONTUR = { 1: 0.5, 2: 0.32 } as const;

/** Zeichnet gesammelte Flächen in ihrer Reihenfolge. Farben kommen als CSS-Variablen aus styles/gebaeude.css. */
export function Formen({ formen }: { formen: readonly Form[] }) {
  return formen.map((f, i) => (
    <path
      // Die Liste ist aus demselben Plan immer gleich und wird nie umsortiert
      // react-doctor-disable-next-line react-doctor/no-array-index-as-key
      key={i}
      d={f.d}
      fill={f.t === "none" ? "none" : `var(--g-${f.t})`}
      stroke={f.s === 0 ? undefined : "var(--g-strich)"}
      strokeWidth={f.s === 0 ? undefined : KONTUR[f.s]}
    />
  ));
}
