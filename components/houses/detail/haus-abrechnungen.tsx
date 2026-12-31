"use client";

import { FileText, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModalStore } from "@/hooks/use-modal-store";
import type { BereichErgebnis } from "@/lib/server/haus-bereiche";
import { sumAllZaehlerValues } from "@/lib/zaehler-utils";
import { cn } from "@/lib/utils";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { datum, euro } from "./format";
import { BereichFehler, BereichSeite } from "./haus-bereich-seite";
import { DatenGruppe, DatenZeile, DetailKarte } from "./haus-detail-ui";

function AbrechnungKarte({ abrechnung }: { abrechnung: OptimizedNebenkosten }) {
  const openUebersicht = useModalStore((s) => s.openOperatingCostsOverviewModal);
  const zeitraum = `${datum(abrechnung.startdatum)} – ${datum(abrechnung.enddatum)}`;
  const betraege = (abrechnung.betrag ?? []).map((b) => Number(b) || 0);
  const zaehlerkosten = sumAllZaehlerValues(abrechnung.zaehlerkosten);
  const gesamt = betraege.reduce((summe, b) => summe + b, 0) + zaehlerkosten;
  const flaeche = Number(abrechnung.gesamt_flaeche) || 0;

  return (
    <DetailKarte className="h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h2 className="text-sm font-medium tabular-nums text-muted-foreground">{zeitraum}</h2>
          <p className="text-2xl font-semibold tabular-nums tracking-tight">{euro(gesamt)}</p>
          {flaeche > 0 && <p className="text-xs tabular-nums text-muted-foreground">{euro(gesamt / flaeche)} pro m²</p>}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 cursor-pointer gap-1.5 rounded-full"
          onClick={() => openUebersicht(abrechnung)}
          aria-label={`Abrechnung ${zeitraum} öffnen`}
        >
          <FileText className="size-4" aria-hidden="true" />
          Öffnen
        </Button>
      </div>
      <DatenGruppe titel="Kosten" icon={<ReceiptText aria-hidden="true" />}>
        {betraege.length === 0 && zaehlerkosten === 0 && <DatenZeile label="Noch keine Kosten erfasst">–</DatenZeile>}
        {betraege.map((betrag, i) => (
          // Kostenarten können doppelt vorkommen, ihre Reihenfolge ist fest
          // react-doctor-disable-next-line react-doctor/no-array-index-as-key
          <DatenZeile key={i} label={abrechnung.nebenkostenart?.[i] || "Ohne Bezeichnung"}>
            {euro(betrag)}
          </DatenZeile>
        ))}
        {zaehlerkosten !== 0 && <DatenZeile label="Zählerkosten">{euro(zaehlerkosten)}</DatenZeile>}
      </DatenGruppe>
    </DetailKarte>
  );
}

/** /haeuser/[id]/abrechnungen: Betriebskostenabrechnungen des Hauses, neueste zuerst. */
export function HausAbrechnungenBereich({
  haus,
  ergebnis,
}: {
  haus: { id: string; name: string };
  ergebnis: BereichErgebnis<OptimizedNebenkosten[]>;
}) {
  return (
    <BereichSeite haus={haus} titel="Abrechnungen" modul={{ href: "/betriebskosten", label: "Alle Abrechnungen" }}>
      {ergebnis.status !== "ok" ? (
        <BereichFehler titel="Abrechnungen" />
      ) : ergebnis.daten.length === 0 ? (
        <DetailKarte titel="Abrechnungen">
          <p className="text-sm text-muted-foreground">
            Für dieses Haus gibt es noch keine Betriebskostenabrechnung. Neue Abrechnungen legst du unter Betriebskosten an.
          </p>
        </DetailKarte>
      ) : (
        <ul className={cn("grid grid-cols-1 gap-4", ergebnis.daten.length > 1 && "xl:grid-cols-2")} aria-label="Abrechnungen des Hauses">
          {ergebnis.daten.map((abrechnung) => (
            <li key={abrechnung.id}>
              <AbrechnungKarte abrechnung={abrechnung} />
            </li>
          ))}
        </ul>
      )}
    </BereichSeite>
  );
}
