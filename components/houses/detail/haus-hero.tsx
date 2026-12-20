import { MapPin } from "lucide-react";
import { qm, zahl } from "./format";

/** Isometrische Zeichnung eines Mehrfamilienhauses (helles Theme, auf das Gebäude zugeschnitten). */
const MEHRFAMILIENHAUS_BILD = { src: "/illustrationen/mehrfamilienhaus.svg", breite: 532, hoehe: 548 };

/**
 * Kopf der Hausansicht: Zeichnung des Hauses, Name, Anschrift und eine Zeile mit den Eckdaten. Vorerst zeigt jedes
 * Haus dasselbe Mehrfamilienhaus; die Zeichnung ist reine Dekoration (alt="").
 */
export function HausHero({
  name,
  anschrift,
  wohnungen,
  flaeche,
  belegt,
}: {
  name: string;
  anschrift: string;
  wohnungen: number;
  flaeche: number;
  belegt: number;
}) {
  const eckdaten = [
    `${zahl(wohnungen)} ${wohnungen === 1 ? "Wohnung" : "Wohnungen"}`,
    qm(flaeche),
    wohnungen > 0 ? `${belegt} von ${wohnungen} belegt` : null,
  ].filter(Boolean);

  return (
    <header className="flex flex-col gap-4 rounded-[40px] bg-surface-outer p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-6">
      {/* Natives img: statisches, schon kleines SVG aus /public; next/image würde SVG ohnehin nicht optimieren */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={MEHRFAMILIENHAUS_BILD.src}
        width={MEHRFAMILIENHAUS_BILD.breite}
        height={MEHRFAMILIENHAUS_BILD.hoehe}
        alt=""
        decoding="async"
        fetchPriority="high"
        className="h-40 w-auto shrink-0 self-center sm:h-52 dark:brightness-[0.78] dark:contrast-[1.05]"
      />
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{name}</h1>
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground sm:text-base">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{anschrift || "Keine Adresse hinterlegt"}</span>
          </p>
        </div>
        <p className="text-sm font-medium text-muted-foreground">{eckdaten.join(" · ")}</p>
      </div>
    </header>
  );
}
