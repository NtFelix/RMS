"use client";

import { useModalStore } from "@/hooks/use-modal-store";
import type { BereichErgebnis, HausZaehler } from "@/lib/server/haus-bereiche";
import type { HausVerbrauch } from "@/lib/server/haus-verbrauch";
import { getZaehlerLabel, type ZaehlerTyp } from "@/lib/zaehler-types";
import { cn } from "@/lib/utils";
import { datum, zahl } from "./format";
import { BereichFehler, BereichSeite } from "./haus-bereich-seite";
import { DATEN_FLAECHE_CLASS, DetailKarte } from "./haus-detail-ui";
import { VerbrauchKarte } from "./haus-verbrauch-karte";
import { farbeVon, PUNKT_CLASS, punktStil } from "./verbrauch-farben";

function ZaehlerInhalt({ zaehler, mitWohnung }: { zaehler: HausZaehler; mitWohnung: boolean }) {
  const { letzteAblesung } = zaehler;
  return (
    <>
      <span className="flex min-w-0 items-center gap-3">
        <span className={PUNKT_CLASS} style={punktStil(farbeVon(zaehler.typ))} aria-hidden="true" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">
            {getZaehlerLabel(zaehler.typ as ZaehlerTyp)}
            {!zaehler.aktiv && <span className="ml-1.5 font-normal text-muted-foreground">(inaktiv)</span>}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {[mitWohnung && zaehler.wohnung?.name, zaehler.nummer && `Nr. ${zaehler.nummer}`].filter(Boolean).join(" · ") || "Ohne Nummer"}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col text-right">
        <span className="font-semibold tabular-nums">
          {letzteAblesung?.stand == null ? "–" : `${zahl(letzteAblesung.stand)} ${zaehler.einheit}`}
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {letzteAblesung?.datum ? `abgelesen ${datum(letzteAblesung.datum)}` : "keine Ablesung"}
        </span>
      </span>
    </>
  );
}

/** Zähler als Zeilen mit letztem Stand; ein Klick öffnet die Zähler der Wohnung. */
export function ZaehlerZeilen({ zaehler, mitWohnung = true }: { zaehler: HausZaehler[]; mitWohnung?: boolean }) {
  const openZaehlerModal = useModalStore((s) => s.openZaehlerModal);
  const zeile = "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm";
  return (
    <ul className={cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle overflow-hidden")}>
      {zaehler.map((z) => {
        const { wohnung } = z;
        return (
          <li key={z.id}>
            {wohnung ? (
              <button
                type="button"
                className={cn(zeile, "cursor-pointer transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none")}
                onClick={() => openZaehlerModal(wohnung.id, wohnung.name)}
                title={`Zähler der Wohnung ${wohnung.name} öffnen`}
              >
                <ZaehlerInhalt zaehler={z} mitWohnung={mitWohnung} />
              </button>
            ) : (
              <div className={zeile}>
                <ZaehlerInhalt zaehler={z} mitWohnung={mitWohnung} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ZaehlerListe({ zaehler }: { zaehler: HausZaehler[] }) {
  return (
    <DetailKarte titel={`Zähler (${zaehler.length})`}>
      {zaehler.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          In diesem Haus sind noch keine Zähler angelegt. Du legst sie unter „Wohnungen & Mieter“ über das Zähler-Symbol einer Wohnung an.
        </p>
      ) : (
        <ZaehlerZeilen zaehler={zaehler} />
      )}
    </DetailKarte>
  );
}

/** /haeuser/[id]/zaehler: Verbrauch je Jahr und alle Zähler des Hauses mit ihrem letzten Stand. */
export function HausZaehlerBereich({
  haus,
  ergebnis,
  verbrauch,
}: {
  haus: { id: string; name: string };
  ergebnis: BereichErgebnis<HausZaehler[]>;
  verbrauch: Promise<HausVerbrauch>;
}) {
  return (
    <BereichSeite haus={haus} titel="Zähler">
      {ergebnis.status === "ok" ? (
        <>
          {ergebnis.daten.length > 0 && <VerbrauchKarte verbrauch={verbrauch} className="min-h-80" />}
          <ZaehlerListe zaehler={ergebnis.daten} />
        </>
      ) : (
        <BereichFehler titel="Zähler" />
      )}
    </BereichSeite>
  );
}
