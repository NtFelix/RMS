"use client";

import { Suspense, use, useMemo, useState } from "react";
import type { HausVerbrauch, VerbrauchArt } from "@/lib/server/haus-verbrauch";
import { cn } from "@/lib/utils";
import { DetailKarte, type Einstieg } from "./haus-detail-ui";
import { zahl } from "./format";
import { VerlaufHinweis, VerlaufKarte, VerlaufKarteSkeleton } from "./haus-verlauf-bausteine";
import { VerbrauchDiagramm } from "./haus-verlauf-diagramme-lazy";
import { useAktiverIndex } from "./use-aktiver-index";
import { farbeVon } from "./verbrauch-farben";

/** Gruppiert die Zählerarten nach Einheit: m³ und kWh lassen sich nicht auf einer Achse stapeln. */
function gruppiereNachEinheit(arten: VerbrauchArt[]) {
  const gruppen: { einheit: string; arten: VerbrauchArt[] }[] = [];
  for (const art of arten) {
    const gruppe = gruppen.find((g) => g.einheit === art.einheit);
    if (gruppe) gruppe.arten.push(art);
    else gruppen.push({ einheit: art.einheit, arten: [art] });
  }
  return gruppen;
}

function EinheitAuswahl({ einheiten, aktiv, onWaehlen }: { einheiten: string[]; aktiv: string; onWaehlen: (einheit: string) => void }) {
  if (einheiten.length < 2) return null;
  return (
    <div role="group" aria-label="Einheit" className="flex flex-wrap gap-1">
      {einheiten.map((einheit) => (
        <button
          key={einheit}
          type="button"
          aria-pressed={einheit === aktiv}
          onClick={() => onWaehlen(einheit)}
          className={cn(
            "cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors",
            einheit === aktiv
              ? "bg-surface-container font-semibold text-foreground"
              : "text-muted-foreground hover:bg-surface-container/60 hover:text-foreground",
          )}
        >
          {einheit}
        </button>
      ))}
    </div>
  );
}

interface KartenRahmen {
  /** Gesetzt auf der Übersicht, siehe VerlaufKarte. */
  einstieg?: Einstieg;
  className?: string;
}

function HinweisKarte({ einstieg, className, children }: KartenRahmen & { children: React.ReactNode }) {
  return (
    <DetailKarte titel={einstieg ? undefined : "Verbrauch"} einstieg={einstieg} className={cn("gap-3", className)}>
      {children}
    </DetailKarte>
  );
}

function VerbrauchKarteInhalt({ daten, ...rahmen }: KartenRahmen & { daten: HausVerbrauch }) {
  const [gewaehlteEinheit, setGewaehlteEinheit] = useState<string | null>(null);
  const { aktiv, handlers } = useAktiverIndex();
  const gruppen = useMemo(() => (daten.status === "ok" ? gruppiereNachEinheit(daten.arten) : []), [daten]);

  if (daten.status === "keinZugriff") return null;
  if (daten.status === "fehler") {
    return (
      <HinweisKarte {...rahmen}>
        <p role="alert" className="text-sm text-muted-foreground">
          Der Verbrauch konnte nicht geladen werden.
        </p>
      </HinweisKarte>
    );
  }
  if (gruppen.length === 0) {
    return (
      <HinweisKarte {...rahmen}>
        <VerlaufHinweis>
          In diesem Haus sind noch keine Zähler angelegt. Du legst sie unter „Wohnungen & Mieter“ über das Zähler-Symbol einer Wohnung an.
        </VerlaufHinweis>
      </HinweisKarte>
    );
  }

  const { jahre } = daten;
  const gruppe = gruppen.find((g) => g.einheit === gewaehlteEinheit) ?? gruppen[0];
  const gesamt = jahre.map((_, i) => gruppe.arten.reduce((summe, art) => summe + art.summen[i], 0));
  const hatWerte = gesamt.some((wert) => wert > 0);
  // Ohne Zeiger das jüngste Jahr mit Verbrauch: Ablesungen kommen meist einmal im Jahr, das laufende Jahr ist oft noch leer
  const letztesMitWert = gesamt.reduce((index, wert, i) => (wert > 0 ? i : index), -1);
  const index = aktiv ?? (letztesMitWert === -1 ? gesamt.length - 1 : letztesMitWert);
  const vorjahr = index > 0 ? gesamt[index - 1] : 0;
  const veraenderung = vorjahr > 0 ? Math.round(((gesamt[index] - vorjahr) / vorjahr) * 100) : null;
  const zaehlerGesamt = gruppe.arten.reduce((summe, art) => summe + art.zaehler, 0);

  return (
    <VerlaufKarte
      {...rahmen}
      titel={`Verbrauch ${jahre[index]}`}
      wert={`${zahl(gesamt[index])} ${gruppe.einheit}`}
      zusatz={
        <>
          {veraenderung === null ? "Kein Vorjahreswert" : `${veraenderung > 0 ? "+" : ""}${veraenderung} % zu ${jahre[index - 1]}`}
          <br />
          {zaehlerGesamt} Zähler im Haus
        </>
      }
      auswahl={
        <>
          <EinheitAuswahl einheiten={gruppen.map((g) => g.einheit)} aktiv={gruppe.einheit} onWaehlen={setGewaehlteEinheit} />
          {/* Legende mit dem Wert des Jahres unter dem Zeiger; Text in Textfarbe, die Farbe trägt nur der Punkt */}
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {gruppe.arten.map((art) => (
              <li key={art.schluessel} className="flex items-center gap-1.5">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: farbeVon(art.typ).light }} aria-hidden="true" />
                <span className="text-muted-foreground">{art.label}</span>
                <span className="font-semibold tabular-nums">{art.summen[index] > 0 ? zahl(art.summen[index]) : "–"}</span>
              </li>
            ))}
          </ul>
        </>
      }
      chart={
        hatWerte ? (
          <VerbrauchDiagramm jahre={jahre} arten={gruppe.arten} handlers={handlers} />
        ) : (
          <VerlaufHinweis>
            Für diese Zähler liegen seit {jahre[0]} keine Ablesungen vor.
          </VerlaufHinweis>
        )
      }
      tabellenTitel={`Verbrauch je Jahr in ${gruppe.einheit}`}
      tabelle={
        <>
          <thead>
            <tr>
              <th scope="col">Jahr</th>
              {gruppe.arten.map((art) => (
                <th key={art.schluessel} scope="col">
                  {art.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {jahre.map((jahr, i) => (
              <tr key={jahr}>
                <th scope="row">{jahr}</th>
                {gruppe.arten.map((art) => (
                  <td key={art.schluessel}>
                    {zahl(art.summen[i])} {gruppe.einheit}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </>
      }
    />
  );
}

function VerbrauchGeladen({ verbrauch, ...rahmen }: KartenRahmen & { verbrauch: Promise<HausVerbrauch> }) {
  return <VerbrauchKarteInhalt daten={use(verbrauch)} {...rahmen} />;
}

/** Verbrauch der Zähler im Haus je Zählerart (gestapelt) und Jahr; bis die Daten gestreamt sind ein Platzhalter. */
export function VerbrauchKarte({ verbrauch, ...rahmen }: KartenRahmen & { verbrauch: Promise<HausVerbrauch> }) {
  return (
    <Suspense fallback={<VerlaufKarteSkeleton className={rahmen.className} />}>
      <VerbrauchGeladen verbrauch={verbrauch} {...rahmen} />
    </Suspense>
  );
}
