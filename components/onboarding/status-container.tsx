"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import { useToast } from "@/hooks/use-toast";
import {
  QUICK_START_STEPS,
  STEP_LABELS,
  availableSteps,
  isStepDone,
  nextOpenStep,
  type OnboardingStatus,
} from "@/lib/onboarding/progress";
import { cn } from "@/lib/utils";

/** Below `lg` the rail is a drawer: the running tour stands above the page there, otherwise nobody would see it. */
const RAIL_IS_DRAWER = "(max-width: 1023.98px)";

/**
 * Status of the onboarding at the foot of the secondary rail: paused quick start, offer of the short tour, or the
 * running tour. Shows nothing once the onboarding is over.
 */
export function OnboardingStatusContainer() {
  const status = useOnboardingStore((s) => s.status);
  const isTourRunning = useOnboardingStore((s) => s.stationIndex !== null);
  const isDrawer = useMediaQuery(RAIL_IS_DRAWER);

  if (isTourRunning) return isDrawer ? null : <RailFoot><TourCard /></RailFoot>;
  if (!status || status.completed || !status.setup.setupCompleted) return null;
  return <RailFoot>{nextOpenStep(status) && status.progress?.canCreate ? <PausedCard status={status} /> : <TourOfferCard status={status} />}</RailFoot>;
}

/** The running tour on narrow screens, rendered once outside of the rail (OnboardingGate). */
export function FloatingTour() {
  const isTourRunning = useOnboardingStore((s) => s.stationIndex !== null);
  const isDrawer = useMediaQuery(RAIL_IS_DRAWER);
  if (!isTourRunning || !isDrawer) return null;
  return (
    // On phones above the navigation pill and the AI button: `--mobile-bottom-space` (dashboard-layout-classes.ts) plus
    // 0.75rem. Written out, because the variable is only set inside of the dashboard root and the card is outside of it.
    <div className="fixed inset-x-3 bottom-[calc(5.25rem+max(0.75rem,env(safe-area-inset-bottom)))] z-40 max-md:[body:has([data-ai-button])_&]:bottom-[calc(9.75rem+max(0.75rem,env(safe-area-inset-bottom)))] sm:right-auto sm:w-80 md:bottom-4 md:left-[76px]">
      <TourCard />
    </div>
  );
}

const RailFoot = ({ children }: { children: ReactNode }) => <div className="shrink-0 p-3 pt-0">{children}</div>;

function Card({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn("rounded-2xl border bg-card p-3.5 text-sm text-card-foreground shadow-lg shadow-primary/10", className)}>
      {children}
    </section>
  );
}

function PausedCard({ status }: { status: OnboardingStatus }) {
  const { toast } = useToast();
  const isCollapsed = useOnboardingStore((s) => s.isCollapsed);
  const { setCollapsed, openQuickStart, finish } = useOnboardingStore.getState();
  const steps = availableSteps(status);
  const done = steps.filter((step) => isStepDone(status, step)).length;
  const next = nextOpenStep(status);

  if (isCollapsed) {
    return (
      <Card label="Erste Abrechnung" className="p-0 shadow-none">
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setCollapsed(false)}
          className="flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-left text-xs font-medium hover:bg-muted/60"
        >
          <MiniSettlement status={status} className="w-5" />
          <span className="min-w-0 flex-1 truncate">Erste Abrechnung</span>
          <span className="text-xs font-normal tabular-nums text-muted-foreground">{done}/{steps.length}</span>
          <ChevronUp className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </Card>
    );
  }

  const hide = () => {
    finish("declined");
    toast({ title: "Ausgeblendet", description: "Unter „Einstellungen“ im Bereich „Darstellung“ können Sie jederzeit weitermachen." });
  };
  return (
    <Card label="Erste Abrechnung">
      <div className="flex items-start gap-2.5">
        <MiniSettlement status={status} className="w-10" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <p className="whitespace-nowrap text-[13px] font-semibold leading-tight">Erste Abrechnung</p>
            <IconButton label="Einklappen" expanded onClick={() => setCollapsed(true)}>
              <ChevronDown className="size-4" aria-hidden="true" />
            </IconButton>
          </div>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{done} von {steps.length} erledigt</p>
          {next && <p className="mt-0.5 text-xs">Als Nächstes: {STEP_LABELS[next]}</p>}
        </div>
      </div>
      <Button size="sm" className="mt-3 w-full" onClick={openQuickStart}>Weitermachen</Button>
      <Button size="sm" variant="ghost" className="-mb-1.5 mt-0.5 w-full font-normal text-muted-foreground hover:shadow-none" onClick={hide}>
        Ausblenden
      </Button>
    </Card>
  );
}

function TourOfferCard({ status }: { status: OnboardingStatus }) {
  const { startTour, finish } = useOnboardingStore.getState();
  const stationCount = useOnboardingStore((s) => s.stations.length);
  return (
    <Card label="Rundgang">
      <div className="flex items-start gap-3">
        <MiniSettlement status={status} complete className="w-10" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{status.progress?.canCreate ? "Alles angelegt" : "Neu hier?"}</p>
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
            {stationCount === 1 ? "Ein kurzer Blick auf Ihr Dashboard." : `In ${stationCount === 2 ? "zwei" : "drei"} Stationen sehen Sie, wo alles liegt.`}
          </p>
        </div>
      </div>
      <Button size="sm" className="mt-3 w-full" onClick={startTour}>Rundgang starten</Button>
      <Button size="sm" variant="ghost" className="-mb-1.5 mt-0.5 w-full font-normal text-muted-foreground hover:shadow-none" onClick={() => finish("declined")}>
        Nein danke
      </Button>
    </Card>
  );
}

function TourCard() {
  const stations = useOnboardingStore((s) => s.stations);
  const index = useOnboardingStore((s) => s.stationIndex) ?? 0;
  const isPaused = useOnboardingStore((s) => s.isTourPaused);
  const { goToStation, finish } = useOnboardingStore.getState();
  const station = stations[index];
  const isLast = index === stations.length - 1;
  if (!station) return null;
  return (
    <Card label="Rundgang">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs tabular-nums text-muted-foreground">Rundgang, {index + 1} von {stations.length}</p>
        <IconButton label="Rundgang beenden" onClick={() => finish("partial")}>
          <X className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      {/* The page changes with the station: screen readers hear the new text without losing the focus on „Weiter“ */}
      <div aria-live="polite">
        <p className="mt-1 font-semibold">{isPaused ? "Rundgang pausiert" : station.title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
          {isPaused ? `Sehen Sie sich in Ruhe um. Weiter geht es bei „${station.title}“.` : station.description}
        </p>
      </div>
      {isPaused ? (
        <Button size="sm" className="mt-3 w-full" asChild>
          <Link href={station.path}>Rundgang fortsetzen</Link>
        </Button>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-2">
          {index > 0 ? (
            <Button size="sm" variant="ghost" className="-ml-3 font-normal text-muted-foreground hover:shadow-none" onClick={() => goToStation(index - 1)}>
              Zurück
            </Button>
          ) : (
            <span />
          )}
          <Button size="sm" onClick={() => (isLast ? finish("completed") : goToStation(index + 1))}>{isLast ? "Fertig" : "Weiter"}</Button>
        </div>
      )}
    </Card>
  );
}

function IconButton({ label, expanded, onClick, children }: { label: string; expanded?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      onClick={onClick}
      className="-mr-1.5 -mt-1 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}

/** Small settlement sheet: every answered question fills in its lines. */
function MiniSettlement({ status, complete = false, className }: { status: OnboardingStatus; complete?: boolean; className?: string }) {
  const [absender, haus, wohnung, mieter, kosten] = QUICK_START_STEPS.map((step) =>
    complete || isStepDone(status, step) ? "fill-primary dark:fill-foreground" : "fill-muted-foreground/25",
  );
  return (
    <svg viewBox="0 0 46 60" aria-hidden="true" className={cn("h-auto shrink-0", className)}>
      <rect x=".75" y=".75" width="44.5" height="58.5" rx="4" className="fill-background stroke-muted-foreground/40" strokeWidth="1.5" />
      <rect x="7" y="6" width="22" height="2.5" rx="1.25" className={absender} />
      <rect x="7" y="13" width="17" height="3.5" rx="1.75" className={mieter} />
      <rect x="7" y="19.5" width="25" height="3.5" rx="1.75" className={haus} />
      <rect x="7" y="26" width="20" height="3.5" rx="1.75" className={wohnung} />
      {[36, 42.5, 49].map((y) => (
        <g key={y} className={kosten}>
          <rect x="7" y={y} width="17" height="3" rx="1.5" />
          <rect x="30" y={y} width="9" height="3" rx="1.5" />
        </g>
      ))}
    </svg>
  );
}
