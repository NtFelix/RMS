"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Building2, Euro, Home, KeyRound, MapPin, Ruler } from "lucide-react";
import { ViewTransition } from "@/components/common/view-transition";
import { euroKurz, qm, zahl } from "@/components/houses/detail/format";
import { hausPfad, wohnungPfad } from "@/components/houses/detail/use-haus-detail-aktionen";
import { WohnungStatusBadge } from "@/components/houses/detail/wohnung-status-badge";
import { useObjekteRahmen, type HausVorschau } from "@/components/objekte/objekte-rahmen";
import { Skeleton } from "@/components/ui/skeleton";
import { BodenRaster } from "./boden-raster";
import { planeGebaeude, type Bauplan, type Einheit } from "./bauplan";
import { Gebaeude, type Schublade } from "./gebaeude";
import { planVon } from "./insel";
import { Legende } from "./portfolio";
import { HAUS_WANDERT_KLASSE } from "./uebergang";
import { projiziere, type Rahmen } from "./zeichner";
import { zeichneGebaeude, zeichneSchublade } from "./zeichnung";

export interface BuehnenWohnung {
  id: string;
  name: string;
  groesse: number;
  miete: number;
  belegt: boolean;
}

export interface BuehnenHaus {
  id: string;
  name: string;
  anschrift: string;
  flaeche: number;
  /** In der Reihenfolge von sortiereFuerGebaeude; null ohne Recht, Wohnungen zu sehen. */
  wohnungen: BuehnenWohnung[] | null;
}

/** So lange fährt eine Wohnung zurück ins Haus (siehe .gebaeude-schublade in styles/gebaeude.css). */
const SCHLIESSEN_MS = 1000;
interface Kamera {
  zoom: number;
  /** Verschiebung in Prozent der Szene. */
  x: number;
  y: number;
}
const TOTALE: Kamera = { zoom: 1, x: 0, y: 0 };

/** Kamera, die auf die herausgefahrene Wohnung blickt und etwas vom Haus rechts daneben im Bild lässt. */
export function kameraAuf(rahmen: Rahmen, ziel: Rahmen): Kamera {
  const zoom = Math.min(3, Math.max(1, Math.min((rahmen.h * 0.86) / ziel.h, (rahmen.h * 1.1) / ziel.w)));
  const cx = (ziel.x + ziel.w * 0.56 - rahmen.x) / rahmen.w;
  const cy = (ziel.y + ziel.h / 2 - rahmen.y) / rahmen.h;
  return { zoom, x: (0.5 - zoom * cx) * 100, y: (0.5 - zoom * cy) * 100 };
}

/** Offene Wohnung plus die, die gerade noch zurückfährt. */
function useSchubladen(aktivId: string | null, wohnungen: readonly BuehnenWohnung[]): Schublade[] {
  const [vorige, setVorige] = useState(aktivId);
  const [schliessend, setSchliessend] = useState<string[]>([]);
  if (vorige !== aktivId) {
    setVorige(aktivId);
    setSchliessend((alt) => [...alt.filter((id) => id !== aktivId && id !== vorige), ...(vorige ? [vorige] : [])]);
  }
  useEffect(() => {
    if (schliessend.length === 0) return;
    const ende = setTimeout(() => setSchliessend([]), SCHLIESSEN_MS);
    return () => clearTimeout(ende);
  }, [schliessend]);

  return useMemo(
    () =>
      [...schliessend, ...(aktivId ? [aktivId] : [])].map((id) => ({
        id,
        groesse: wohnungen.find((w) => w.id === id)?.groesse ?? 0,
        offen: id === aktivId,
      })),
    [schliessend, aktivId, wohnungen],
  );
}

function Szene({ hausId, plan, wohnungen, aktivId }: { hausId: string; plan: Bauplan; wohnungen: readonly BuehnenWohnung[]; aktivId: string | null }) {
  const schubladen = useSchubladen(aktivId, wohnungen);
  const [gezeigt, setGezeigt] = useState<string | null>(null);
  const rahmen = useMemo(() => zeichneGebaeude(plan, "voll").rahmen, [plan]);

  const aktiv = plan.einheiten.find((e) => e.id === aktivId);
  const kamera = useMemo(
    () => (aktiv ? kameraAuf(rahmen, zeichneSchublade(plan, aktiv, 0).ziel) : TOTALE),
    [aktiv, plan, rahmen],
  );

  const wohnungHuelle = (einheit: Einheit, bild: React.ReactNode) => {
    if (!wohnungen.some((w) => w.id === einheit.id)) return bild;
    // Für Tastatur und Screenreader führen die Karten unter der Bühne zu denselben Seiten
    return (
      <Link
        href={wohnungPfad(hausId, einheit.id)}
        scroll={false}
        tabIndex={-1}
        onPointerEnter={() => setGezeigt(einheit.id)}
        onPointerLeave={() => setGezeigt((id) => (id === einheit.id ? null : id))}
        onClick={() => setGezeigt(null)}
      >
        {bild}
      </Link>
    );
  };

  const infoEinheit = plan.einheiten.find((e) => e.id === gezeigt && e.id !== aktivId);
  const info = infoEinheit && wohnungen.find((w) => w.id === infoEinheit.id);
  const infoPunkt = infoEinheit && projiziere([(infoEinheit.x0 + infoEinheit.x1) / 2, plan.tiefe, infoEinheit.z1]);

  return (
    <div className="relative h-full max-w-full" style={{ aspectRatio: `${rahmen.w} / ${rahmen.h}` }}>
      <ViewTransition name={`haus-${hausId}`} share={HAUS_WANDERT_KLASSE} default="none">
        <div className="size-full">
          <div
            className="haus-kamera size-full origin-top-left"
            data-nah={aktiv ? true : undefined}
            style={{ transform: `translate(${kamera.x}%, ${kamera.y}%) scale(${kamera.zoom})` }}
          >
            <Gebaeude plan={plan} schubladen={schubladen} einheitHuelle={wohnungHuelle} />
          </div>
        </div>
      </ViewTransition>
      {info && infoPunkt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 flex -translate-x-1/2 -translate-y-[calc(100%+10px)] flex-col gap-0.5 whitespace-nowrap rounded-2xl border border-border-subtle bg-surface-container px-3.5 py-2 text-sm shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95"
          style={{
            left: `${kamera.x + ((infoPunkt[0] - rahmen.x) / rahmen.w) * 100 * kamera.zoom}%`,
            top: `${kamera.y + ((infoPunkt[1] - rahmen.y) / rahmen.h) * 100 * kamera.zoom}%`,
          }}
        >
          <span className="flex items-center gap-2 font-medium">
            {info.name}
            <WohnungStatusBadge status={info.belegt ? "vermietet" : "frei"} />
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {qm(info.groesse)} · {euroKurz(info.miete)}
          </span>
        </div>
      )}
    </div>
  );
}

function EckdatenPille({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1.5 text-sm font-medium tabular-nums [&_svg]:size-4 [&_svg]:text-muted-foreground">
      {icon}
      {children}
    </li>
  );
}

const TITEL_CLASS = "text-3xl font-semibold tracking-tight text-balance break-words hyphens-auto sm:text-4xl lg:text-5xl";
const TEXT_CLASS = "flex min-w-0 flex-col items-start gap-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-2 motion-safe:duration-500";

function HausText({ name, anschrift, children }: { name: string; anschrift: string; children?: React.ReactNode }) {
  return (
    <div className={TEXT_CLASS}>
      <div className="flex min-w-0 max-w-full flex-col gap-2">
        <h1 className={TITEL_CLASS}>{name}</h1>
        <p className="flex min-w-0 items-start gap-1.5 text-base text-muted-foreground">
          <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{anschrift || "Keine Adresse hinterlegt"}</span>
        </p>
      </div>
      {children}
    </div>
  );
}

function WohnungText({ haus, wohnung }: { haus: BuehnenHaus; wohnung: BuehnenWohnung }) {
  return (
    <div className={TEXT_CLASS}>
      <Link
        href={hausPfad(haus.id)}
        scroll={false}
        className="pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-full bg-surface-container py-1.5 pr-3.5 pl-2.5 text-sm font-medium transition-colors hover:bg-foreground hover:text-background"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Ganzes Haus zeigen
      </Link>
      <div className="flex min-w-0 max-w-full flex-col gap-2">
        <h1 className={TITEL_CLASS}>{wohnung.name}</h1>
        <div className="flex min-w-0 items-center gap-1.5 text-base text-muted-foreground">
          <Building2 className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{haus.name}</span>
          <WohnungStatusBadge status={wohnung.belegt ? "vermietet" : "frei"} className="ml-1" />
        </div>
      </div>
      <ul className="flex flex-wrap gap-2" aria-label="Eckdaten">
        <EckdatenPille icon={<Ruler aria-hidden="true" />}>{qm(wohnung.groesse)}</EckdatenPille>
        <EckdatenPille icon={<Euro aria-hidden="true" />}>{euroKurz(wohnung.miete)} kalt</EckdatenPille>
      </ul>
    </div>
  );
}

function BuehnenRahmen({ szene, children }: { szene: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="px-4 pt-4 sm:px-6 sm:pt-6">
      <header className="relative isolate overflow-hidden rounded-[40px] bg-surface-outer">
        <BodenRaster className="[mask-image:radial-gradient(ellipse_55%_70%_at_68%_62%,black_20%,transparent_75%)] max-sm:[mask-image:radial-gradient(ellipse_80%_45%_at_50%_32%,black_20%,transparent_75%)]" />
        <div className="relative flex h-80 justify-center px-4 pt-8 sm:absolute sm:inset-y-0 sm:right-0 sm:left-[36%] sm:h-auto sm:py-9 sm:[mask-image:linear-gradient(to_right,transparent,black_14%)]">
          {szene}
        </div>
        <div className="pointer-events-none relative flex flex-col justify-center px-6 pt-5 pb-7 sm:min-h-[27rem] sm:w-[44%] sm:py-8 sm:pl-9 lg:min-h-[31rem]">
          {children}
        </div>
      </header>
    </div>
  );
}

/** Wohnung aus dem Pfad /haeuser/[id]/wohnungen/[wohnungId]; auf der Hausseite null. */
export function wohnungAusPfad(pathname: string | null): string | null {
  const teile = (pathname ?? "").split("/");
  return teile[3] === "wohnungen" ? (teile[4] ?? null) : null;
}

/** Ohne Leserecht für Wohnungen steht hier ein neutrales Haus: seine Größe und die Fenster sagen nichts aus. */
const NEUTRAL = Array.from({ length: 6 }, (_, i) => ({ id: `neutral-${i}`, belegt: false }));

/**
 * Kopf von Haus und Wohnung. Liegt im Layout von /haeuser/[id]: beim Wechsel zwischen Haus und Wohnung bleibt das
 * Gebäude stehen, die Kamera fährt heran und die Wohnung kommt wie eine Schublade heraus.
 */
export function HausBuehne({ haus }: { haus: BuehnenHaus }) {
  const wohnungId = wohnungAusPfad(usePathname());
  const { id, wohnungen } = haus;
  const plan = useMemo(() => planeGebaeude(id, wohnungen ?? NEUTRAL), [id, wohnungen]);
  const liste = wohnungen ?? [];
  const wohnung = liste.find((w) => w.id === wohnungId);
  const belegt = liste.filter((w) => w.belegt).length;

  return (
    <BuehnenRahmen szene={<Szene hausId={id} plan={plan} wohnungen={liste} aktivId={wohnung?.id ?? null} />}>
      {wohnung ? (
        <WohnungText key={wohnung.id} haus={haus} wohnung={wohnung} />
      ) : (
        <HausText key="haus" name={haus.name} anschrift={haus.anschrift}>
          <ul className="flex flex-wrap gap-2" aria-label="Eckdaten">
            {wohnungen && (
              <EckdatenPille icon={<Home aria-hidden="true" />}>
                {zahl(liste.length)} {liste.length === 1 ? "Wohnung" : "Wohnungen"}
              </EckdatenPille>
            )}
            <EckdatenPille icon={<Ruler aria-hidden="true" />}>{qm(haus.flaeche)}</EckdatenPille>
            {liste.length > 0 && (
              <EckdatenPille icon={<KeyRound aria-hidden="true" />}>
                {belegt} von {liste.length} belegt
              </EckdatenPille>
            )}
          </ul>
          {liste.length > 0 && <Legende />}
        </HausText>
      )}
    </BuehnenRahmen>
  );
}

/** Bis die Hausdaten da sind: aus der Häuserseite bekannte Häuser stehen schon, sonst ein Platzhalter. */
export function HausBuehneVorschau() {
  const hausId = (usePathname() ?? "").split("/")[2] ?? "";
  const vorschau = useObjekteRahmen()?.hausVorschau.get(hausId);
  if (!vorschau) {
    return (
      <div className="px-4 pt-4 sm:px-6 sm:pt-6" aria-hidden="true">
        <Skeleton className="h-[30rem] rounded-[40px] sm:h-[27rem] lg:h-[31rem]" />
      </div>
    );
  }
  return <BekanntesHaus vorschau={vorschau} />;
}

function BekanntesHaus({ vorschau }: { vorschau: HausVorschau }) {
  const plan = useMemo(() => planVon(vorschau), [vorschau]);
  return (
    <BuehnenRahmen szene={<Szene hausId={vorschau.id} plan={plan} wohnungen={[]} aktivId={null} />}>
      <HausText name={vorschau.name} anschrift={vorschau.anschrift}>
        <Skeleton className="h-8 w-64 max-w-full rounded-full" />
      </HausText>
    </BuehnenRahmen>
  );
}
