"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, Euro, Home, MapPin, Ruler, Users } from "lucide-react";
import { ViewTransition } from "@/components/common/view-transition";
import { belegungText, euroKurz, qm, zahl } from "@/components/houses/detail/format";
import { bereichPfad } from "@/components/houses/detail/haus-bereiche";
import { hausPfad, wohnungAusPfad, wohnungPfad } from "@/components/houses/detail/pfade";
import { WohnungStatusBadge } from "@/components/houses/detail/wohnung-status-badge";
import { useObjekteRahmen, type HausVorschau } from "@/components/objekte/objekte-rahmen";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { BodenRaster } from "./boden-raster";
import { planeGebaeude, type Bauplan, type Einheit } from "./bauplan";
import { Gebaeude, type Schublade } from "./gebaeude";
import { planVon } from "./insel";
import { TOTALE, kameraAuf } from "./kamera";
import { HAUS_WANDERT_KLASSE } from "./uebergang";
import { projiziere } from "./zeichner";
import { zeichneGebaeude, zeichneSchublade } from "./zeichnung";

export interface BuehnenWohnung {
  id: string;
  name: string;
  groesse: number;
  miete: number;
  belegt: boolean;
  /** Wie viele Mieter dort wohnen; null ohne Recht, Mieter zu sehen. */
  mieter: number | null;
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

const TITEL_CLASS = "font-semibold tracking-tight text-balance break-words hyphens-auto";
const TITEL_GROSS_CLASS = "text-3xl sm:text-4xl lg:text-5xl";
const TEXT_CLASS = "flex min-w-0 flex-col items-start gap-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-2 motion-safe:duration-500";

function HausText({ name, anschrift, klein = false, children }: { name: string; anschrift: string; klein?: boolean; children?: React.ReactNode }) {
  return (
    <div className={cn(TEXT_CLASS, klein ? "gap-4" : "grow justify-between gap-7")}>
      <div className={cn("flex min-w-0 max-w-full flex-col", klein ? "gap-1" : "gap-2")}>
        <h1 className={cn(TITEL_CLASS, klein ? "text-2xl sm:text-3xl" : TITEL_GROSS_CLASS)}>{name}</h1>
        <p className={cn("flex min-w-0 items-start gap-1.5 text-muted-foreground", klein ? "text-sm" : "text-base")}>
          <MapPin className={cn("size-4 shrink-0", klein ? "mt-0.5" : "mt-1")} aria-hidden="true" />
          <span className="min-w-0">{anschrift || "Keine Adresse hinterlegt"}</span>
        </p>
      </div>
      {klein ? (
        children
      ) : (
        // Klappt beim Wechsel aus einem Bereich auf, sonst spränge der Kopf sofort auf die Höhe der Liste
        <div className="grid w-full grid-rows-[1fr] motion-safe:transition-[grid-template-rows] motion-safe:duration-500 motion-safe:ease-out motion-safe:starting:grid-rows-[0fr]">
          <div className="min-h-0 overflow-hidden sm:-ml-3 sm:pl-3">{children}</div>
        </div>
      )}
    </div>
  );
}

/** So viele Wohnungen zeigt der Kopf, damit das Haus seine Höhe behält; alle stehen unter „Wohnungen & Mieter“. */
const LISTE_MAX = 4;

function bewohnt({ belegt, mieter }: BuehnenWohnung): string {
  if (!belegt) return "frei";
  return mieter === null ? "vermietet" : `${mieter} Mieter`;
}

/** Wohnungen im Kopf der Übersicht; passen nicht alle hinein, stehen die freien vorn. */
function WohnungsListe({ hausId, wohnungen }: { hausId: string; wohnungen: readonly BuehnenWohnung[] }) {
  const gekuerzt = wohnungen.length > LISTE_MAX;
  const gezeigt = gekuerzt
    ? [...wohnungen.filter((w) => !w.belegt), ...wohnungen.filter((w) => w.belegt)].slice(0, LISTE_MAX)
    : wohnungen;
  const sollMiete = wohnungen.reduce((summe, w) => summe + w.miete, 0);

  return (
    <div className="pointer-events-auto flex w-full max-w-[22rem] flex-col gap-2 sm:-ml-3 max-sm:max-w-none">
      <p className="flex items-baseline justify-between gap-3 px-3 text-sm font-medium text-muted-foreground">
        <span>{belegungText(wohnungen.length, wohnungen.filter((w) => w.belegt).length)}</span>
        {wohnungen.length > 0 && (
          <span className="shrink-0 tabular-nums">
            {euroKurz(sollMiete)}
            <span className="sr-only"> Soll-Miete pro Monat</span>
          </span>
        )}
      </p>
      {wohnungen.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Wohnungen im Haus">
          {gezeigt.map((w) => (
            <li key={w.id}>
              <Link
                href={wohnungPfad(hausId, w.id)}
                scroll={false}
                className="flex items-center gap-3.5 rounded-3xl border border-transparent bg-surface-container py-2.5 pr-4 pl-4 transition-colors hover:border-primary/30"
              >
                {/* Wie die Fenster am Haus: Licht an, wenn jemand dort wohnt */}
                <span className={cn("size-2.5 shrink-0 rounded-full ring-3", w.belegt ? "bg-amber-400 ring-amber-400/25" : "bg-muted-foreground/35 ring-muted-foreground/15")} aria-hidden="true" />
                <span className="flex min-w-0 grow flex-col">
                  <span className="truncate text-sm font-semibold">{w.name}</span>
                  <span className="truncate text-xs tabular-nums text-muted-foreground">
                    {qm(w.groesse)} · {bewohnt(w)}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{euroKurz(w.miete)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {gekuerzt && (
        <Link
          href={bereichPfad(hausId, "wohnungen")}
          scroll={false}
          className="flex min-h-9 items-center gap-1.5 self-start rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Alle {wohnungen.length} Wohnungen
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/** Eckdaten im schmalen Kopf der Bereiche. */
function HausEckdaten({ haus }: { haus: BuehnenHaus }) {
  const { wohnungen } = haus;
  const mieter = wohnungen?.reduce<number | null>((summe, w) => (summe === null || w.mieter === null ? null : summe + w.mieter), 0) ?? null;
  return (
    <ul className="flex flex-wrap gap-2 max-sm:gap-1.5 max-sm:*:px-2.5 max-sm:*:py-1 max-sm:*:text-xs" aria-label="Eckdaten">
      {wohnungen && (
        <EckdatenPille icon={<Home aria-hidden="true" />}>
          {zahl(wohnungen.length)} {wohnungen.length === 1 ? "Wohnung" : "Wohnungen"}
        </EckdatenPille>
      )}
      {mieter !== null && <EckdatenPille icon={<Users aria-hidden="true" />}>{zahl(mieter)} Mieter</EckdatenPille>}
      <EckdatenPille icon={<Ruler aria-hidden="true" />}>{qm(haus.flaeche)}</EckdatenPille>
    </ul>
  );
}

/** `klein`: schmaler Kopf einer Unterseite der Wohnung (Mietvertrag), von dort geht es zur Wohnung zurück. */
function WohnungText({ haus, wohnung, klein }: { haus: BuehnenHaus; wohnung: BuehnenWohnung; klein: boolean }) {
  return (
    <div className={cn(TEXT_CLASS, klein && "gap-3")}>
      <Link
        href={klein ? wohnungPfad(haus.id, wohnung.id) : hausPfad(haus.id)}
        scroll={false}
        className="pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-full bg-surface-container py-1.5 pr-3.5 pl-2.5 text-sm font-medium transition-colors hover:bg-foreground hover:text-background"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {klein ? "Zur Wohnung" : "Ganzes Haus zeigen"}
      </Link>
      <div className="flex min-w-0 max-w-full flex-col gap-2">
        <h1 className={cn(TITEL_CLASS, klein ? "text-2xl sm:text-3xl" : TITEL_GROSS_CLASS)}>{wohnung.name}</h1>
        <div className="flex min-w-0 items-center gap-1.5 text-base text-muted-foreground">
          <Building2 className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{haus.name}</span>
          <WohnungStatusBadge status={wohnung.belegt ? "vermietet" : "frei"} className="ml-1" />
        </div>
      </div>
      {!klein && (
        <ul className="flex flex-wrap gap-2" aria-label="Eckdaten">
          <EckdatenPille icon={<Ruler aria-hidden="true" />}>{qm(wohnung.groesse)}</EckdatenPille>
          <EckdatenPille icon={<Euro aria-hidden="true" />}>{euroKurz(wohnung.miete)} kalt</EckdatenPille>
        </ul>
      )}
    </div>
  );
}

type Ansicht = "uebersicht" | "bereich" | "wohnung";

/** Übersicht und Wohnung zeigen das Haus groß, Bereiche und Unterseiten nur schmal: dort geht es um die Daten darunter. */
function useAnsicht(): Ansicht {
  const pathname = usePathname();
  const teile = (pathname ?? "").split("/");
  if (wohnungAusPfad(pathname)) return teile[5] ? "bereich" : "wohnung";
  return teile[3] ? "bereich" : "uebersicht";
}

const TEXT_SPALTE: Record<Ansicht, string> = {
  uebersicht: "pt-5 pb-5 max-sm:px-4 sm:min-h-[27rem] sm:w-[46%] sm:py-8 sm:pl-9 lg:min-h-[35rem]",
  wohnung: "justify-center px-6 pt-5 pb-7 sm:min-h-[27rem] sm:w-[44%] sm:py-8 sm:pl-9 lg:min-h-[31rem]",
  bereich: "min-h-44 w-[66%] justify-center py-6 pr-2 pl-6 sm:w-[64%] sm:pl-9",
};

function BuehnenRahmen({ ansicht, szene, children }: { ansicht: Ansicht; szene: React.ReactNode; children: React.ReactNode }) {
  const schmal = ansicht === "bereich";
  return (
    <div className="px-4 pt-4 sm:px-6 sm:pt-5">
      <header className="relative isolate overflow-hidden rounded-[40px] bg-surface-outer">
        <BodenRaster className="[mask-image:radial-gradient(ellipse_55%_70%_at_68%_62%,black_20%,transparent_75%)] max-sm:[mask-image:radial-gradient(ellipse_80%_45%_at_50%_32%,black_20%,transparent_75%)]" />
        <div
          className={cn(
            "flex",
            schmal
              ? "absolute inset-y-0 right-0 w-[34%] items-center justify-end py-3 pr-4 sm:w-[36%] sm:pr-9"
              : "relative h-80 justify-center px-4 pt-8 sm:absolute sm:inset-y-0 sm:right-0 sm:left-[36%] sm:h-auto sm:py-9 sm:[mask-image:linear-gradient(to_right,transparent,black_14%)]",
            // Neben der Liste rückt das Haus nach rechts, damit es den Text nicht berührt
            ansicht === "uebersicht" && "sm:justify-end sm:pr-7 sm:max-lg:left-[46%]",
          )}
        >
          {szene}
        </div>
        <div
          className={cn(
            "pointer-events-none relative flex flex-col motion-safe:transition-[min-height] motion-safe:duration-500 motion-safe:ease-out",
            TEXT_SPALTE[ansicht],
          )}
        >
          {children}
        </div>
      </header>
    </div>
  );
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
  const ansicht = useAnsicht();

  return (
    <BuehnenRahmen ansicht={ansicht} szene={<Szene hausId={id} plan={plan} wohnungen={liste} aktivId={ansicht === "wohnung" ? (wohnung?.id ?? null) : null} />}>
      {wohnung ? (
        <WohnungText key={`${wohnung.id}-${ansicht}`} haus={haus} wohnung={wohnung} klein={ansicht === "bereich"} />
      ) : ansicht === "uebersicht" ? (
        <HausText key="haus" name={haus.name} anschrift={haus.anschrift}>
          {wohnungen ? <WohnungsListe hausId={id} wohnungen={wohnungen} /> : <HausEckdaten haus={haus} />}
        </HausText>
      ) : (
        <HausText key="bereich" name={haus.name} anschrift={haus.anschrift} klein>
          <HausEckdaten haus={haus} />
        </HausText>
      )}
    </BuehnenRahmen>
  );
}

/** Bis die Hausdaten da sind: aus der Häuserseite bekannte Häuser stehen schon, sonst ein Platzhalter. */
export function HausBuehneVorschau() {
  const hausId = (usePathname() ?? "").split("/")[2] ?? "";
  const vorschau = useObjekteRahmen()?.hausVorschau.get(hausId);
  const ansicht = useAnsicht();
  if (!vorschau) {
    return (
      <div className="px-4 pt-4 sm:px-6 sm:pt-5" aria-hidden="true">
        <Skeleton
          className={cn(
            "rounded-[40px]",
            ansicht === "bereich" ? "h-44" : cn("h-[30rem] sm:h-[27rem]", ansicht === "uebersicht" ? "lg:h-[35rem]" : "lg:h-[31rem]"),
          )}
        />
      </div>
    );
  }
  return <BekanntesHaus vorschau={vorschau} ansicht={ansicht} />;
}

function BekanntesHaus({ vorschau, ansicht }: { vorschau: HausVorschau; ansicht: Ansicht }) {
  const plan = useMemo(() => planVon(vorschau), [vorschau]);
  return (
    <BuehnenRahmen ansicht={ansicht} szene={<Szene hausId={vorschau.id} plan={plan} wohnungen={[]} aktivId={null} />}>
      <HausText name={vorschau.name} anschrift={vorschau.anschrift} klein={ansicht === "bereich"}>
        <Skeleton className={cn("max-w-full", ansicht === "uebersicht" ? "h-40 w-80 rounded-3xl" : "h-8 w-64 rounded-full")} />
      </HausText>
    </BuehnenRahmen>
  );
}
