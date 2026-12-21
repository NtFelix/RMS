"use client";

import { Suspense, use } from "react";
import { Bar, BarChart, ReferenceLine, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import type { HausDetail } from "@/lib/server/haus-detail";
import type { HausEinnahmen } from "@/lib/server/haus-einnahmen";
import type { HausVerbrauch } from "@/lib/server/haus-verbrauch";
import type { VerlaufMonat } from "@/lib/haus-verlauf";
import { euro, euroKurz } from "./format";
import { DetailKarte } from "./haus-detail-ui";
import { SERIEN_FARBE, VerlaufKarte, VerlaufKarteSkeleton, useAktiverIndex } from "./haus-verlauf-bausteine";
import { VerbrauchKarte } from "./haus-verbrauch-karte";

const kurzFormat = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" });
const langFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });

const monatsDatum = (m: VerlaufMonat) => new Date(Date.UTC(m.jahr, m.monat - 1, 1));
/** "Dez" statt "Dez." für die Achse. */
const monatKurz = (m: VerlaufMonat) => kurzFormat.format(monatsDatum(m)).replace(/\.$/, "");
const monatLang = (m: VerlaufMonat) => langFormat.format(monatsDatum(m));

function EinnahmenKarteInhalt({
  daten,
  sollMiete,
  className,
}: {
  daten: HausEinnahmen;
  sollMiete: number;
  className?: string;
}) {
  const { aktiv, handlers } = useAktiverIndex();

  if (daten.status === "keinZugriff") return null;
  if (daten.status === "fehler") {
    return (
      <DetailKarte titel="Einnahmen" className={className}>
        <p role="alert" className="text-sm text-muted-foreground">
          Die Einnahmen konnten nicht geladen werden.
        </p>
      </DetailKarte>
    );
  }

  const { monate, summen } = daten;
  const gesamt = summen.reduce((summe, wert) => summe + wert, 0);
  const punkte = monate.map((m, i) => ({ monat: monatKurz(m), betrag: summen[i] }));
  const hatEinnahmen = gesamt !== 0;
  const config = { betrag: { label: "Einnahmen", theme: SERIEN_FARBE } } satisfies ChartConfig;

  return (
    <VerlaufKarte
      className={className}
      titel={aktiv === null ? "Einnahmen der letzten 12 Monate" : `Einnahmen im ${monatLang(monate[aktiv])}`}
      wert={euro(aktiv === null ? gesamt : summen[aktiv])}
      zusatz={
        hatEinnahmen ? (
          <>
            Ø {euroKurz(gesamt / monate.length)} / Monat
            <br />
            Soll {euroKurz(sollMiete)} / Monat
          </>
        ) : null
      }
      chart={
        hatEinnahmen ? (
          <ChartContainer config={config} className="aspect-auto h-28 w-full">
            <BarChart data={punkte} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%" {...handlers}>
              {/* Alle zwölf Monate, wenn sie passen; auf schmalen Karten jeder zweite statt ineinanderlaufender Namen */}
              <XAxis
                dataKey="monat"
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                interval="equidistantPreserveStart"
                minTickGap={4}
                fontSize={11}
              />
              <ChartTooltip cursor={{ fill: "hsl(var(--muted-foreground) / 0.2)", radius: 6 }} content={() => null} />
              {/* extendDomain: die Soll-Linie liegt immer im Plot, auch über der höchsten Säule */}
              <ReferenceLine
                y={sollMiete}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 4"
                strokeOpacity={0.6}
                ifOverflow="extendDomain"
              />
              <Bar dataKey="betrag" fill="var(--color-betrag)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="flex h-28 items-center justify-center rounded-xl bg-surface-container px-4 text-center text-sm text-muted-foreground">
            In den letzten 12 Monaten sind für dieses Haus noch keine Einnahmen gebucht.
          </p>
        )
      }
      tabellenTitel="Einnahmen der letzten 12 Monate"
      tabelle={
        <tbody>
          {monate.map((m, i) => (
            <tr key={m.schluessel}>
              <th scope="row">{monatLang(m)}</th>
              <td>{euro(summen[i])}</td>
            </tr>
          ))}
        </tbody>
      }
    />
  );
}

/** Wartet auf die gestreamten Einnahmen; bis dahin steht der Platzhalter der Karte. */
function EinnahmenKarte({ einnahmen, sollMiete, className }: { einnahmen: Promise<HausEinnahmen>; sollMiete: number; className?: string }) {
  return (
    <Suspense fallback={<VerlaufKarteSkeleton className={className} />}>
      <EinnahmenGeladen einnahmen={einnahmen} sollMiete={sollMiete} className={className} />
    </Suspense>
  );
}

function EinnahmenGeladen({ einnahmen, sollMiete, className }: { einnahmen: Promise<HausEinnahmen>; sollMiete: number; className?: string }) {
  return <EinnahmenKarteInhalt daten={use(einnahmen)} sollMiete={sollMiete} className={className} />;
}

/**
 * Zusammenfassungskarten über der Haus-Übersicht: Einnahmen der letzten 12 Monate und Verbrauch der Zähler je Jahr.
 * Beide kommen als Promise (eigene Abfragen, nur mit finanzen- bzw. zaehler:ansehen) und streamen nach; ohne Recht
 * fehlt die Karte, ohne beide Rechte die ganze Reihe. Das Raster passt sich der Zahl der Karten an. Die Belegung
 * zeigt schon die Karte „Belegung“ der Übersicht.
 */
export function VerlaufKarten({
  detail,
  einnahmen,
  verbrauch,
}: {
  detail: HausDetail;
  einnahmen: Promise<HausEinnahmen> | null;
  verbrauch: Promise<HausVerbrauch> | null;
}) {
  const zeigeEinnahmen = einnahmen !== null && detail.rechte.finanzenAnsehen;
  const zeigeVerbrauch = verbrauch !== null && detail.rechte.zaehlerAnsehen;
  if (!zeigeEinnahmen && !zeigeVerbrauch) return null;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
      {zeigeEinnahmen && <EinnahmenKarte einnahmen={einnahmen} sollMiete={detail.kennzahlen.sollMiete} />}
      {zeigeVerbrauch && <VerbrauchKarte verbrauch={verbrauch} />}
    </div>
  );
}
