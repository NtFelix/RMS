import { Home, MapPin, Ruler } from "lucide-react";
import { cn } from "@/lib/utils";
import { qm, zahl } from "./format";

/** Isometrische Zeichnung eines Mehrfamilienhauses (helles Theme, auf das Gebäude zugeschnitten). */
const MEHRFAMILIENHAUS_BILD = { src: "/illustrationen/mehrfamilienhaus.svg", breite: 532, hoehe: 548 };

/**
 * Richtungen der Bodenkanten in der Zeichnung (aus ihren Polygonen, normiert). Das Raster im Hintergrund läuft
 * entlang dieser Achsen, damit das Haus auf ihm zu stehen scheint; die Zeichnung ist kein exaktes Isometrie-Raster
 * (die Kanten steigen mit etwa 20° und 31°), deshalb keine 30°-Annahme.
 */
const BODEN_U = { x: 0.939, y: 0.344 };
const BODEN_V = { x: -0.857, y: 0.515 };
const RASTER = 26;

/** Lageplan-Raster auf der Bodenebene des Hauses; zum Rand hin ausgeblendet. Reine Dekoration. */
function BodenRaster() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-foreground [mask-image:radial-gradient(ellipse_55%_70%_at_72%_62%,black_20%,transparent_75%)] max-sm:[mask-image:radial-gradient(ellipse_80%_45%_at_50%_32%,black_20%,transparent_75%)]"
    >
      <defs>
        <pattern
          id="haus-hero-raster"
          width={RASTER}
          height={RASTER}
          patternUnits="userSpaceOnUse"
          patternTransform={`matrix(${BODEN_U.x} ${BODEN_U.y} ${BODEN_V.x} ${BODEN_V.y} 0 0)`}
        >
          <path d={`M0 0H${RASTER}M0 0V${RASTER}`} fill="none" stroke="currentColor" strokeOpacity={0.13} strokeWidth={1} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#haus-hero-raster)" />
    </svg>
  );
}

function EckdatenPille({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1.5 text-sm font-medium [&_svg]:size-4 [&_svg]:text-muted-foreground">
      {icon}
      {children}
    </li>
  );
}

/**
 * Kopf der Hausansicht: große Zeichnung des Hauses auf einem Lageplan-Raster, daneben Name, Anschrift und die
 * Eckdaten als Pillen. Vorerst zeigt jedes Haus dasselbe Mehrfamilienhaus; die Zeichnung ist Dekoration (alt="").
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
  const voll = wohnungen > 0 && belegt >= wohnungen;

  return (
    <header className="group relative isolate overflow-hidden rounded-[40px] bg-surface-outer">
      <BodenRaster />
      <div className="relative grid grid-cols-1 items-center gap-2 px-6 pt-4 pb-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-6 sm:py-6 sm:pr-4 sm:pl-9">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-balance break-words hyphens-auto sm:text-5xl">{name}</h1>
            <p className="flex min-w-0 items-start gap-1.5 text-base text-muted-foreground sm:items-center">
              <MapPin className="mt-1 size-4 shrink-0 sm:mt-0" aria-hidden="true" />
              <span className="min-w-0 sm:truncate">{anschrift || "Keine Adresse hinterlegt"}</span>
            </p>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Eckdaten">
            <EckdatenPille icon={<Home aria-hidden="true" />}>
              {zahl(wohnungen)} {wohnungen === 1 ? "Wohnung" : "Wohnungen"}
            </EckdatenPille>
            <EckdatenPille icon={<Ruler aria-hidden="true" />}>{qm(flaeche)}</EckdatenPille>
            {wohnungen > 0 && (
              <EckdatenPille
                icon={
                  <span
                    className={cn("size-2 rounded-full", voll ? "bg-emerald-500" : "bg-amber-500")}
                    aria-hidden="true"
                  />
                }
              >
                {belegt} von {wohnungen} belegt
              </EckdatenPille>
            )}
          </ul>
        </div>

        {/* Natives img: statisches, schon kleines SVG aus /public; next/image würde SVG ohnehin nicht optimieren */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={MEHRFAMILIENHAUS_BILD.src}
          width={MEHRFAMILIENHAUS_BILD.breite}
          height={MEHRFAMILIENHAUS_BILD.hoehe}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="order-first h-60 w-auto justify-self-center drop-shadow-[0_18px_24px_rgb(0_0_0/0.08)] transition-transform duration-700 ease-out motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:group-hover:-translate-y-1.5 sm:order-none sm:h-72 lg:h-[22rem] dark:brightness-[0.78] dark:contrast-[1.05]"
        />
      </div>
    </header>
  );
}
