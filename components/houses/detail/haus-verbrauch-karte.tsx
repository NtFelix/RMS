"use client";

import { Suspense, use, useMemo, useState } from "react";
import { Bar, BarChart, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import type { HausVerbrauch, VerbrauchArt } from "@/lib/server/haus-verbrauch";
import { cn } from "@/lib/utils";
import { DetailKarte } from "./haus-detail-ui";
import { zahl } from "./format";
import {
  MiniBalken,
  VerlaufKachel,
  VerlaufKachelHinweis,
  VerlaufKachelSkeleton,
  VerlaufKarte,
  useAktiverIndex,
} from "./haus-verlauf-bausteine";

/**
 * Farbe je Zählerart (die Farbe gehört zur Art, nicht zur Position: sie ändert sich nicht, wenn eine Art fehlt).
 * Die Reihenfolge ist die des validierten Kategorienschemas (blau, orange, aqua, gelb, magenta, grün); im Dark Mode
 * die zugehörigen dunklen Stufen.
 */
const ART_FARBEN: Record<string, { light: string; dark: string }> = {
  kaltwasser: { light: "#257de0", dark: "#338ced" },
  warmwasser: { light: "#f47230", dark: "#e76624" },
  gas: { light: "#00b894", dark: "#00a888" },
  strom: { light: "#f2a600", dark: "#d28e05" },
  waermemenge: { light: "#ee7fac", dark: "#e24d8b" },
  heizkostenverteiler: { light: "#008a17", dark: "#0aac23" },
};
const UNBEKANNT_FARBE = { light: "#6a4ce2", dark: "#9887ef" };
const farbeVon = (typ: string) => ART_FARBEN[typ] ?? UNBEKANNT_FARBE;

/** Ein Balkensegment mit 2 px Abstand zur Karte; nur das oberste Segment des Stapels ist oben abgerundet. */
interface SegmentProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
}

function Segment({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill,
  oberstes,
  gedimmt,
}: SegmentProps & { oberstes: boolean; gedimmt: boolean }) {
  if (height <= 0 || width <= 0) return null;
  const r = oberstes ? Math.min(4, width / 2, height) : 0;
  return (
    <path
      d={`M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`}
      fill={fill}
      fillOpacity={gedimmt ? 0.35 : 1}
      stroke="hsl(var(--surface-outer))"
      strokeWidth={2}
    />
  );
}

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

function EinheitAuswahl({
  einheiten,
  aktiv,
  onWaehlen,
}: {
  einheiten: string[];
  aktiv: string;
  onWaehlen: (einheit: string) => void;
}) {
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

function VerbrauchKarteInhalt({ daten }: { daten: HausVerbrauch }) {
  const [gewaehlteEinheit, setGewaehlteEinheit] = useState<string | null>(null);
  const { aktiv, setAktiv, handlers } = useAktiverIndex();
  const gruppen = useMemo(() => (daten.status === "ok" ? gruppiereNachEinheit(daten.arten) : []), [daten]);

  if (daten.status === "keinZugriff") return null;
  if (daten.status === "fehler") {
    return <VerlaufKachelHinweis titel="Verbrauch">Der Verbrauch konnte nicht geladen werden.</VerlaufKachelHinweis>;
  }
  if (gruppen.length === 0) {
    return (
      <VerlaufKachel
        titel="Verbrauch je Jahr"
        vorschau={
          <MiniBalken serien={[{ schluessel: "leer", farbe: UNBEKANNT_FARBE, werte: daten.jahre.map(() => 0) }]} />
        }
        tabellenTitel="Verbrauch je Jahr"
        tabelle={
          <tbody>
            <tr>
              <td>Keine Zähler angelegt</td>
            </tr>
          </tbody>
        }
      >
        <DetailKarte titel="Verbrauch" className="gap-3">
          <p className="flex min-h-28 items-center justify-center rounded-xl bg-surface-container px-4 text-center text-sm text-muted-foreground">
            In diesem Haus sind noch keine Zähler angelegt. Zähler verwaltest du über das Menü einer Wohnung.
          </p>
        </DetailKarte>
      </VerlaufKachel>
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

  const punkte = jahre.map((jahr, i) => ({
    jahr: String(jahr),
    ...Object.fromEntries(gruppe.arten.map((art) => [art.typ, art.summen[i]])),
  }));
  const config = Object.fromEntries(
    gruppe.arten.map((art) => [art.typ, { label: art.label, theme: farbeVon(art.typ) }]),
  ) satisfies ChartConfig;

  const tabellenTitel = `Verbrauch je Jahr in ${gruppe.einheit}`;
  const tabelle = (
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
  );

  return (
    <VerlaufKachel
      titel={`Verbrauch je Jahr · ${gruppe.einheit}`}
      vorschau={
        <MiniBalken
          serien={gruppe.arten.map((art) => ({
            schluessel: art.schluessel,
            farbe: farbeVon(art.typ),
            werte: art.summen,
          }))}
          aktiv={aktiv}
          onAktiv={setAktiv}
        />
      }
      tabellenTitel={tabellenTitel}
      tabelle={tabelle}
    >
      <VerlaufKarte
        titel={`Verbrauch ${jahre[index]}`}
        wert={`${zahl(gesamt[index])} ${gruppe.einheit}`}
        zusatz={
          <>
            {veraenderung === null
              ? "Kein Vorjahreswert"
              : `${veraenderung > 0 ? "+" : ""}${veraenderung} % zu ${jahre[index - 1]}`}
            <br />
            {zaehlerGesamt} Zähler im Haus
          </>
        }
        auswahl={
          <>
            <EinheitAuswahl
              einheiten={gruppen.map((g) => g.einheit)}
              aktiv={gruppe.einheit}
              onWaehlen={setGewaehlteEinheit}
            />
            {/* Legende mit dem Wert des Jahres unter dem Zeiger; Text in Textfarbe, die Farbe trägt nur der Punkt */}
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {gruppe.arten.map((art) => (
                <li key={art.schluessel} className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: farbeVon(art.typ).light }}
                    aria-hidden="true"
                  />
                  <span className="text-muted-foreground">{art.label}</span>
                  <span className="font-semibold tabular-nums">
                    {art.summen[index] > 0 ? zahl(art.summen[index]) : "–"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        }
        chart={
          hatWerte ? (
            <ChartContainer config={config} className="aspect-auto h-28 w-full">
              <BarChart
                data={punkte}
                margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
                barCategoryGap="22%"
                {...handlers}
              >
                <XAxis dataKey="jahr" tickLine={false} axisLine={false} tickMargin={6} interval={0} fontSize={11} />
                <ChartTooltip cursor={{ fill: "hsl(var(--muted-foreground) / 0.2)", radius: 6 }} content={() => null} />
                {gruppe.arten.map((art, artIndex) => (
                  <Bar
                    key={art.schluessel}
                    dataKey={art.typ}
                    stackId="verbrauch"
                    fill={`var(--color-${art.typ})`}
                    maxBarSize={36}
                    isAnimationActive={false}
                    shape={(props: unknown) => {
                      const {
                        payload,
                        index: punktIndex,
                        ...geometrie
                      } = props as SegmentProps & {
                        payload?: Record<string, number>;
                        index?: number;
                      };
                      return (
                        <Segment
                          {...geometrie}
                          gedimmt={aktiv !== null && aktiv !== punktIndex}
                          oberstes={gruppe.arten
                            .slice(artIndex + 1)
                            .every((spaeter) => !((payload?.[spaeter.typ] ?? 0) > 0))}
                        />
                      );
                    }}
                  />
                ))}
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="flex h-28 items-center justify-center rounded-xl bg-surface-container px-4 text-center text-sm text-muted-foreground">
              Für diese Zähler liegen seit {jahre[0]} keine Ablesungen vor.
            </p>
          )
        }
      />
    </VerlaufKachel>
  );
}

function VerbrauchGeladen({ verbrauch }: { verbrauch: Promise<HausVerbrauch> }) {
  return <VerbrauchKarteInhalt daten={use(verbrauch)} />;
}

/** Kachel mit dem Verbrauch der Zähler je Zählerart (gestapelt) und Jahr; bis die Daten gestreamt sind ein Platzhalter. */
export function VerbrauchKarte({ verbrauch }: { verbrauch: Promise<HausVerbrauch> }) {
  return (
    <Suspense fallback={<VerlaufKachelSkeleton />}>
      <VerbrauchGeladen verbrauch={verbrauch} />
    </Suspense>
  );
}
