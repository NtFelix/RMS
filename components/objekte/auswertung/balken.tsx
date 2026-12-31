import { cn } from "@/lib/utils";
import { KACHEL_CLASS, Leer } from "./block";
import { BALKEN_FLAECHE } from "./format";

export interface BalkenWert {
  id: string;
  name: string;
  wert: number;
  text: string;
}

const anteil = (wert: number, max: number) => `${max > 0 ? (wert / max) * 100 : 0}%`;

/** Stehende Säulen für wenige geordnete Klassen, der Wert steht über jeder Säule. */
export function Saeulen({ werte, leer }: { werte: BalkenWert[]; leer: string }) {
  const max = Math.max(0, ...werte.map((w) => w.wert));
  if (max === 0) return <div className={cn(KACHEL_CLASS, "flex flex-1")}><Leer>{leer}</Leer></div>;
  return (
    <ul className={cn(KACHEL_CLASS, "flex flex-1 items-stretch gap-3 px-4 pb-3.5 pt-4")}>
      {werte.map((w) => (
        <li key={w.id} className="flex min-w-0 flex-1 flex-col text-center">
          {/* mt-6: Platz für den Wert über der höchsten Säule */}
          <div className="mt-6 flex h-36 items-end justify-center border-b border-border-subtle">
            <div data-testid="saeule" className={cn("relative w-full max-w-14 rounded-t", BALKEN_FLAECHE)} style={{ height: anteil(w.wert, max) }}>
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap pb-1 text-sm font-semibold tabular-nums">{w.text}</span>
            </div>
          </div>
          <span className="pt-2 text-xs leading-tight">{w.name}</span>
        </li>
      ))}
    </ul>
  );
}

/** Liegende Balken, optional mit einem Strich auf einem Vergleichswert (z. B. dem Durchschnitt). */
export function BalkenListe({ werte, vergleich, leer }: { werte: BalkenWert[]; vergleich?: number; leer: string }) {
  const max = Math.max(0, vergleich ?? 0, ...werte.map((w) => w.wert));
  if (werte.length === 0) return <div className={cn(KACHEL_CLASS, "flex flex-1")}><Leer>{leer}</Leer></div>;
  return (
    <ul className={cn(KACHEL_CLASS, "@container flex flex-1 flex-col justify-around px-4 py-2")}>
      {werte.map((w) => (
        <li key={w.id} className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-x-3 gap-y-1 py-2 text-sm @md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4rem]">
          <span className="truncate @max-md:col-span-2" title={w.name}>{w.name}</span>
          <div aria-hidden="true" className="relative h-2.5">
            <div className="absolute inset-0 rounded-full bg-muted" />
            <div className={cn("absolute inset-y-0 left-0 rounded-full", BALKEN_FLAECHE)} style={{ width: anteil(w.wert, max) }} />
            {vergleich !== undefined && (
              <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-foreground ring-2 ring-surface-container" style={{ left: anteil(vergleich, max) }} />
            )}
          </div>
          <span className="text-right font-semibold tabular-nums">{w.text}</span>
        </li>
      ))}
    </ul>
  );
}
