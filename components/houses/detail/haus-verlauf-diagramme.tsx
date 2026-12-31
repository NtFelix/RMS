"use client";

// Wird nur über haus-verlauf-diagramme-lazy.tsx nachgeladen, recharts steckt also schon in einem eigenen Chunk
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import
import { Bar, BarChart, ReferenceLine, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import type { VerbrauchArt } from "@/lib/server/haus-verbrauch";
import type { ZeigerHandler } from "./use-aktiver-index";
import { AUSGABEN_FARBE, EINNAHMEN_FARBE, farbeVon } from "./verbrauch-farben";

const EINNAHMEN_CONFIG = { betrag: { label: "Einnahmen", theme: EINNAHMEN_FARBE } } satisfies ChartConfig;

/** Einnahmen je Monat mit der Soll-Miete als gestrichelter Linie. */
export function EinnahmenDiagramm({
  punkte,
  sollMiete,
  handlers,
}: {
  punkte: { monat: string; betrag: number }[];
  sollMiete: number;
  handlers: ZeigerHandler;
}) {
  return (
    <ChartContainer config={EINNAHMEN_CONFIG} className="absolute inset-0 aspect-auto">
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
  );
}

const FINANZEN_CONFIG = {
  einnahmen: { label: "Einnahmen", theme: EINNAHMEN_FARBE },
  ausgaben: { label: "Ausgaben", theme: AUSGABEN_FARBE },
} satisfies ChartConfig;

/** Einnahmen und Ausgaben nebeneinander je Monat. */
export function FinanzenDiagramm({
  punkte,
  handlers,
}: {
  punkte: { monat: string; einnahmen: number; ausgaben: number }[];
  handlers: ZeigerHandler;
}) {
  return (
    <ChartContainer config={FINANZEN_CONFIG} className="absolute inset-0 aspect-auto">
      <BarChart data={punkte} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%" barGap={2} {...handlers}>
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
        <Bar dataKey="einnahmen" fill="var(--color-einnahmen)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        <Bar dataKey="ausgaben" fill="var(--color-ausgaben)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/** Ein Balkensegment mit 2 px Abstand zur Karte; nur das oberste Segment des Stapels ist oben abgerundet. */
interface SegmentProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
}

function Segment({ x = 0, y = 0, width = 0, height = 0, fill, oberstes }: SegmentProps & { oberstes: boolean }) {
  if (height <= 0 || width <= 0) return null;
  const r = oberstes ? Math.min(4, width / 2, height) : 0;
  return (
    <path
      d={`M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`}
      fill={fill}
      stroke="hsl(var(--surface-outer))"
      strokeWidth={2}
    />
  );
}

/** Verbrauch je Jahr, gestapelt nach Zählerart; alle Arten in derselben Einheit. */
export function VerbrauchDiagramm({ jahre, arten, handlers }: { jahre: number[]; arten: VerbrauchArt[]; handlers: ZeigerHandler }) {
  const punkte = jahre.map((jahr, i) => ({
    jahr: String(jahr),
    ...Object.fromEntries(arten.map((art) => [art.typ, art.summen[i]])),
  }));
  const config = Object.fromEntries(
    arten.map((art) => [art.typ, { label: art.label, theme: farbeVon(art.typ) }]),
  ) satisfies ChartConfig;

  return (
    <ChartContainer config={config} className="absolute inset-0 aspect-auto">
      <BarChart data={punkte} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%" {...handlers}>
        <XAxis dataKey="jahr" tickLine={false} axisLine={false} tickMargin={6} interval={0} fontSize={11} />
        <ChartTooltip cursor={{ fill: "hsl(var(--muted-foreground) / 0.2)", radius: 6 }} content={() => null} />
        {arten.map((art, artIndex) => (
          <Bar
            key={art.schluessel}
            dataKey={art.typ}
            stackId="verbrauch"
            fill={`var(--color-${art.typ})`}
            maxBarSize={36}
            isAnimationActive={false}
            shape={(props: unknown) => {
              const { payload, ...geometrie } = props as SegmentProps & { payload?: Record<string, number> };
              return (
                <Segment
                  {...geometrie}
                  oberstes={arten.slice(artIndex + 1).every((spaeter) => !((payload?.[spaeter.typ] ?? 0) > 0))}
                />
              );
            }}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}
