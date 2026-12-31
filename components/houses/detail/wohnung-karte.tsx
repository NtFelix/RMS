"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gauge, MoreVertical, Pencil, User } from "lucide-react";
import { ApartmentContextMenu } from "@/components/apartments/apartment-context-menu";
import { ActionMenu } from "@/components/ui/action-menu";
import { useModalStore } from "@/hooks/use-modal-store";
import { TENANT_CHECK_FAILED_MESSAGE, TENANT_NO_ACCESS_LABEL } from "@/lib/tenant-access";
import type { HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { euro, qm } from "./format";
import { WohnungStatusBadge } from "./wohnung-status-badge";

/**
 * Eine Wohnung als Karte in der Haus-Übersicht. Die ganze Karte öffnet die Wohnung (Link über die Fläche). Bearbeiten,
 * Zähler und Löschen liegen wie in der Tabelle in der Aktionen-Pille oben rechts (Bearbeiten, Zähler verwalten, drei
 * Punkte) beziehungsweise im Kontextmenü der Wohnung, das auch per Rechtsklick auf die Karte aufgeht.
 */
export function WohnungKarte({
  wohnung,
  href,
  rechte,
  onBearbeiten,
}: {
  wohnung: HausDetailWohnung;
  href: string;
  rechte: HausDetailRechte;
  onBearbeiten: () => void;
}) {
  const router = useRouter();
  const karteRef = useRef<HTMLElement>(null);
  const mieteProQm = wohnung.groesse > 0 ? wohnung.miete / wohnung.groesse : 0;
  const hatMenue = rechte.wohnungBearbeiten || rechte.wohnungLoeschen || rechte.zaehlerAnsehen;

  let mieterZeile: React.ReactNode;
  if (!rechte.mieterAnsehen) {
    mieterZeile = (
      <span title={rechte.mieterPruefungFehlgeschlagen ? TENANT_CHECK_FAILED_MESSAGE : undefined}>{TENANT_NO_ACCESS_LABEL}</span>
    );
  } else if (wohnung.status === "vermietet" && wohnung.mieter) {
    mieterZeile = <span className="truncate text-foreground">{wohnung.mieter.name}</span>;
  } else {
    mieterZeile = <span>Nicht vermietet</span>;
  }

  // Wie die Tabelle: der Button löst das Kontextmenü der Karte an der Klickposition aus
  const menueOeffnen = (e?: React.MouseEvent) => {
    if (!e) return;
    karteRef.current?.dispatchEvent(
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
        ref={karteRef}
        // isolate: das Menü (z-10) bleibt beim Scrollen unter der Top-Bar
        className="relative isolate flex h-full flex-col gap-3 rounded-[32px] border border-transparent bg-surface-container p-4 transition-colors hover:border-primary/30"
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 pt-1 text-sm font-semibold leading-snug">
            {/* after: legt den Link über die ganze Karte */}
            <Link href={href} className="line-clamp-2 after:absolute after:inset-0 after:rounded-[32px]">
              {wohnung.name}
            </Link>
          </h3>
          {hatMenue && (
            <ActionMenu
              shape="pill"
              visibility="always"
              ariaLabel={`Aktionen für ${wohnung.name}`}
              // Über dem Link, der die ganze Karte abdeckt. Konzentrisch zur Karte: Pille 38 px hoch (Radius 19 px), 13 px
              // Abstand zur Außenkante (1 px Rand + 16 px Innenabstand − 4 px) ergeben 19 + 13 = 32 px Kartenradius.
              className="relative z-10 -mr-1 -mt-1 shrink-0"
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

        <dl className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-muted-foreground">Größe</dt>
            <dd className="font-semibold tabular-nums">{qm(wohnung.groesse)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Miete</dt>
            <dd className="font-semibold tabular-nums">{euro(wohnung.miete)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">€/m²</dt>
            <dd className="font-semibold tabular-nums">
              {mieteProQm > 0 ? mieteProQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–"}
            </dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <User className="size-3.5 shrink-0" aria-hidden="true" />
            {mieterZeile}
          </p>
          <WohnungStatusBadge status={wohnung.status} />
        </div>
      </article>
    </ApartmentContextMenu>
  );
}
