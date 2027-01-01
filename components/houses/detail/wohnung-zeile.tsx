"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gauge, MoreVertical, Pencil, Plus } from "lucide-react";
import { ApartmentContextMenu } from "@/components/apartments/apartment-context-menu";
import { ActionMenu } from "@/components/ui/action-menu";
import { useModalStore } from "@/hooks/use-modal-store";
import { TENANT_CHECK_FAILED_MESSAGE, TENANT_NO_ACCESS_LABEL } from "@/lib/tenant-access";
import type { HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { cn } from "@/lib/utils";
import { euro, euroKurz, euroProQm, initialen, qm } from "./format";

const MIETER_MAX = 3;

function Bewohner({ wohnung, rechte }: { wohnung: HausDetailWohnung; rechte: HausDetailRechte }) {
  if (!rechte.mieterAnsehen) {
    return (
      <span
        className="text-sm text-muted-foreground"
        title={rechte.mieterPruefungFehlgeschlagen ? TENANT_CHECK_FAILED_MESSAGE : undefined}
      >
        {wohnung.status === "frei" ? "Nicht vermietet" : TENANT_NO_ACCESS_LABEL}
      </span>
    );
  }
  const mieter = wohnung.aktuelleMieter;
  if (mieter.length === 0) return <span className="text-sm text-muted-foreground">Nicht vermietet</span>;
  const rest = mieter.slice(MIETER_MAX);
  return (
    <ul className="flex min-w-0 flex-wrap items-center gap-1.5" aria-label={`Mieter in ${wohnung.name}`}>
      {mieter.slice(0, MIETER_MAX).map((m) => (
        <li key={m.id} className="flex min-w-0 max-w-full items-center gap-2 rounded-full bg-surface-outer py-1 pr-3 pl-1 text-sm">
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground"
          >
            {initialen(m.name)}
          </span>
          <span className="truncate">{m.name}</span>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="rounded-full bg-surface-outer px-2.5 py-1.5 text-xs font-medium tabular-nums" title={rest.map((m) => m.name).join(", ")}>
          +{rest.length}
          <span className="sr-only"> weitere</span>
        </li>
      )}
    </ul>
  );
}

/**
 * Eine Wohnung mit ihren Mietern als Zeile. Die ganze Zeile öffnet die Wohnung (Link über die Fläche), das Plus legt dort
 * einen Mieter an. Bearbeiten, Zähler und Löschen liegen wie in der Tabelle in der Aktionen-Pille beziehungsweise im
 * Kontextmenü, das auch per Rechtsklick aufgeht.
 */
export function WohnungZeile({
  wohnung,
  href,
  rechte,
  onBearbeiten,
  onMieterHinzufuegen,
  vertrag,
}: {
  wohnung: HausDetailWohnung;
  href: string;
  rechte: HausDetailRechte;
  onBearbeiten: () => void;
  onMieterHinzufuegen: () => void;
  /** Stand des Mietvertrags neben den Mietern. */
  vertrag?: React.ReactNode;
}) {
  const router = useRouter();
  const zeileRef = useRef<HTMLElement>(null);
  const belegt = wohnung.status === "vermietet";
  const hatMenue = rechte.wohnungBearbeiten || rechte.wohnungLoeschen || rechte.zaehlerAnsehen;

  // Wie die Tabelle: der Button löst das Kontextmenü der Zeile an der Klickposition aus
  const menueOeffnen = (e?: React.MouseEvent) => {
    if (!e) return;
    zeileRef.current?.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window, clientX: e.clientX, clientY: e.clientY }),
    );
  };

  return (
    <ApartmentContextMenu
      apartment={{
        id: wohnung.id,
        name: wohnung.name,
        groesse: wohnung.groesse,
        miete: wohnung.miete,
        haus_id: wohnung.haus_id ?? undefined,
        status: wohnung.status,
      }}
      onEdit={onBearbeiten}
      onRefresh={() => router.refresh()}
      canEdit={rechte.wohnungBearbeiten}
      canDelete={rechte.wohnungLoeschen}
      canViewMeters={rechte.zaehlerAnsehen}
    >
      <article
        ref={zeileRef}
        // isolate: das Menü (z-10) bleibt beim Scrollen unter Top-Bar und Reitern
        className="relative isolate grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 rounded-[28px] border border-transparent bg-surface-container py-3 pr-3 pl-4 transition-colors hover:border-primary/30 lg:grid-cols-[13rem_minmax(0,1fr)_auto] xl:grid-cols-[17rem_minmax(0,1fr)_auto]"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            className={cn("size-2.5 shrink-0 rounded-full ring-3", belegt ? "bg-amber-400 ring-amber-400/25" : "bg-muted-foreground/35 ring-muted-foreground/15")}
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-col">
            <h3 className="line-clamp-2 text-sm leading-snug font-semibold">
              {/* after: legt den Link über die ganze Zeile */}
              <Link href={href} scroll={false} className="after:absolute after:inset-0 after:rounded-[28px]">
                {wohnung.name}
              </Link>
            </h3>
            <p className="truncate text-xs tabular-nums text-muted-foreground">
              {qm(wohnung.groesse)}
              {/* Am Handy ist rechts kein Platz für die Miete, dort steht sie hier */}
              <span className="sm:hidden"> · {euroKurz(wohnung.miete)} kalt</span>
              {wohnung.groesse > 0 && <span className="max-sm:hidden"> · {euroProQm(wohnung.miete, wohnung.groesse)}</span>}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-lg:order-last max-lg:col-span-2 max-lg:pl-6">
          <Bewohner wohnung={wohnung} rechte={rechte} />
          {rechte.mieterErstellen && (
            <button
              type="button"
              onClick={onMieterHinzufuegen}
              aria-label={`Mieter in ${wohnung.name} hinzufügen`}
              title="Mieter hinzufügen"
              className="relative z-10 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground transition-colors hover:border-primary/60 hover:bg-surface-outer hover:text-foreground max-md:size-10"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          )}
          {vertrag}
        </div>

        <div className="flex items-center gap-3">
          <p className="flex flex-col text-right max-sm:hidden">
            <span className="text-sm font-semibold tabular-nums">{euro(wohnung.miete)}</span>
            <span className="text-xs text-muted-foreground">kalt</span>
          </p>
          {hatMenue && (
            <ActionMenu
              shape="pill"
              visibility="always"
              ariaLabel={`Aktionen für ${wohnung.name}`}
              // Über dem Link, der die ganze Zeile abdeckt
              className="relative z-10 shrink-0"
              actions={[
                {
                  id: `edit-${wohnung.id}`,
                  icon: Pencil,
                  label: "Bearbeiten",
                  onClick: onBearbeiten,
                  variant: "primary",
                  disabled: !rechte.wohnungBearbeiten,
                  tooltip: !rechte.wohnungBearbeiten ? "Keine Berechtigung zum Bearbeiten" : undefined,
                },
                ...(rechte.zaehlerAnsehen
                  ? [
                      {
                        id: `meter-${wohnung.id}`,
                        icon: Gauge,
                        label: "Zähler verwalten",
                        onClick: () => useModalStore.getState().openZaehlerModal(wohnung.id, wohnung.name),
                      },
                    ]
                  : []),
                { id: `more-${wohnung.id}`, icon: MoreVertical, label: "Mehr Optionen", onClick: menueOeffnen },
              ]}
            />
          )}
        </div>
      </article>
    </ApartmentContextMenu>
  );
}
