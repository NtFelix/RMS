"use client";

import { Suspense } from "react";
import { Euro, Plus, Ruler } from "lucide-react";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";
import { useMietverhaeltnisSichtbar } from "@/hooks/use-mietverhaeltnis-flag";
import type { VertragsStaende } from "@/lib/mietvertrag";
import type { HausDetail } from "@/lib/server/haus-detail";
import { belegungKurz, euro, qm } from "./format";
import { BereichSeite } from "./haus-bereich-seite";
import { DatenGruppe, DatenZeile, DetailKarte } from "./haus-detail-ui";
import { wohnungPfad } from "./pfade";
import { useHausDetailAktionen } from "./use-haus-detail-aktionen";
import { VertragInZeile } from "./vertrag-in-zeile";
import { WohnungZeile } from "./wohnung-zeile";

function MieteUndFlaechen({ haus, kennzahlen }: Pick<HausDetail, "haus" | "kennzahlen">) {
  return (
    <DetailKarte titel="Miete und Flächen">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <DatenGruppe titel="Miete pro Monat" icon={<Euro aria-hidden="true" />}>
          <DatenZeile label="Soll">{euro(kennzahlen.sollMiete)}</DatenZeile>
          <DatenZeile label="Ist">{euro(kennzahlen.istMiete)}</DatenZeile>
          <DatenZeile label="Leerstand">
            <span className={kennzahlen.leerstandMiete > 0 ? "text-amber-700 dark:text-amber-400" : undefined}>
              {euro(kennzahlen.leerstandMiete)}
            </span>
          </DatenZeile>
          <DatenZeile label="Pro m²">{kennzahlen.mieteProQm > 0 ? euro(kennzahlen.mieteProQm) : "–"}</DatenZeile>
        </DatenGruppe>
        <DatenGruppe titel="Flächen" icon={<Ruler aria-hidden="true" />}>
          <DatenZeile label="Hausgröße">
            {qm(kennzahlen.flaeche)}
            {haus.groesse === null && <span className="ml-1 font-normal text-muted-foreground">(Whg.)</span>}
          </DatenZeile>
          <DatenZeile label="Wohnfläche">{qm(kennzahlen.wohnflaeche)}</DatenZeile>
          <DatenZeile label="Ø Wohnung">{qm(kennzahlen.wohnflaeche / kennzahlen.wohnungen)}</DatenZeile>
        </DatenGruppe>
      </div>
    </DetailKarte>
  );
}

/** /haeuser/[id]/wohnungen: alle Wohnungen des Hauses mit ihren Mietern, anlegen und bearbeiten direkt hier. */
export function HausWohnungenBereich({
  detail,
  vertraege = null,
}: {
  detail: HausDetail;
  /** null ohne Leserecht für Mieter. */
  vertraege?: Promise<VertragsStaende | null> | null;
}) {
  const { haus, wohnungen, kennzahlen, rechte, wohnungsLimit } = detail;
  const { wohnungHinzufuegen, wohnungBearbeiten, mieterHinzufuegen } = useHausDetailAktionen(detail);
  const vertraegeSichtbar = useMietverhaeltnisSichtbar(rechte.mieterAnsehen);

  return (
    <BereichSeite
      haus={haus}
      titel="Wohnungen & Mieter"
      aktion={
        <ToolbarPrimaryButton
          icon={Plus}
          onClick={wohnungHinzufuegen}
          disabled={!!wohnungsLimit.sperrgrund}
          title={wohnungsLimit.sperrgrund || undefined}
        >
          Wohnung hinzufügen
        </ToolbarPrimaryButton>
      }
    >
      <DetailKarte
        titel="Wohnungen und Mieter"
        aktion={
          kennzahlen.wohnungen > 0 && (
            <span className="shrink-0 text-sm text-muted-foreground">{belegungKurz(kennzahlen.wohnungen, kennzahlen.belegt)}</span>
          )
        }
      >
        {wohnungen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Lege die erste Wohnung an, danach kannst du hier Mieter eintragen.</p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Wohnungen im Haus">
            {wohnungen.map((w) => (
              <li key={w.id}>
                <WohnungZeile
                  wohnung={w}
                  href={wohnungPfad(haus.id, w.id)}
                  rechte={rechte}
                  onBearbeiten={() => wohnungBearbeiten(w)}
                  onMieterHinzufuegen={() => mieterHinzufuegen(w)}
                  vertrag={
                    vertraegeSichtbar && vertraege ? (
                      <Suspense>
                        <VertragInZeile hausId={haus.id} wohnung={w} rechte={rechte} vertraege={vertraege} />
                      </Suspense>
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </DetailKarte>
      {wohnungen.length > 0 && <MieteUndFlaechen haus={haus} kennzahlen={kennzahlen} />}
    </BereichSeite>
  );
}
