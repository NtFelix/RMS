import Link from "next/link";
import { mieterAm, type HausVertrag } from "@/lib/mietvertrag";
import { cn } from "@/lib/utils";
import { datum, euro } from "./format";
import { DATEN_FLAECHE_CLASS } from "./haus-detail-ui";

/** Mehrere Verträge einer Wohnung (WG mit Einzelverträgen, frühere Verträge): je Vertrag eine Zeile, die ihn öffnet. */
export function MehrereVertraege({
  vertraege,
  pfad,
  label,
  heute,
}: {
  vertraege: HausVertrag[];
  pfad: (id: string) => string;
  label: string;
  /** Gesetzt: nur wer an diesem Tag noch dazugehört; sonst alle Mieter. */
  heute?: string;
}) {
  return (
    <ul className={cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle overflow-hidden")} aria-label={label}>
      {vertraege.map((v) => (
        <li key={v.id}>
          <Link href={pfad(v.id)} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors hover:bg-muted/60">
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{(heute ? mieterAm(v, heute) : v.mieter).map((m) => m.name).join(", ") || "Ohne Mieter"}</span>
              <span className="truncate text-xs tabular-nums text-muted-foreground">
                {v.stand.text} · seit {datum(v.beginn)}
              </span>
            </span>
            {v.miete !== null && <span className="shrink-0 font-semibold tabular-nums">{euro(v.miete)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
