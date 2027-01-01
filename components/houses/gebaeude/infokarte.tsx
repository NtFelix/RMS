import { euro, euroKurz, qm } from "@/components/houses/detail/format";
import { cn } from "@/lib/utils";
import type { PortfolioHaus } from "./insel";

function Wert({ label, warnt, children }: { label: string; warnt?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse rounded-xl bg-surface-container px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-sm font-semibold tabular-nums", warnt && "text-amber-700 dark:text-amber-400")}>{children}</dd>
    </div>
  );
}

/** Was die Karte sonst nicht zeigt; Name und Belegung stehen schon am Schild, der Name dort aber oft gekürzt. */
export function HausInfokarte({ haus }: { haus: PortfolioHaus }) {
  const { anschrift, flaeche, mieten, belegung } = haus;
  const leer = belegung.length === 0;
  return (
    <div data-testid="haus-infokarte" className="flex flex-col gap-2 p-1.5">
      <div className="px-2 pt-1.5">
        <p className="text-sm font-semibold break-words">{haus.name}</p>
        {anschrift && <p className="text-xs break-words text-muted-foreground">{anschrift}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-1.5">
        {mieten && !leer && (
          <>
            <Wert label="Soll-Miete/Monat">{euroKurz(mieten.soll)}</Wert>
            <Wert label="Miete pro m²">{mieten.proQm > 0 ? euro(mieten.proQm) : "–"}</Wert>
          </>
        )}
        <Wert label="Größe">{flaeche ? qm(flaeche) : "–"}</Wert>
        {mieten && !leer && (
          <Wert label="Leerstand/Monat" warnt={mieten.leerstand > 0}>
            {euroKurz(mieten.leerstand)}
          </Wert>
        )}
        {leer && <Wert label="Wohnungen">Noch keine</Wert>}
      </dl>
    </div>
  );
}
