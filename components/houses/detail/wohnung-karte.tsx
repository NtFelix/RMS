"use client";

import Link from "next/link";
import { ArrowRight, Gauge, Pencil, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TENANT_CHECK_FAILED_MESSAGE, TENANT_NO_ACCESS_LABEL } from "@/lib/tenant-access";
import type { HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { euro, qm } from "./format";
import { WohnungStatusBadge } from "./wohnung-status-badge";

/**
 * Eine Wohnung als Karte in der Haus-Übersicht. Die ganze Karte öffnet die Wohnung (Link über die Fläche); Zähler
 * und Bearbeiten liegen darüber und öffnen ihre Modals, ohne die Wohnung zu öffnen.
 */
export function WohnungKarte({
  wohnung,
  href,
  rechte,
  onBearbeiten,
  onZaehler,
}: {
  wohnung: HausDetailWohnung;
  href: string;
  rechte: HausDetailRechte;
  onBearbeiten: () => void;
  onZaehler: () => void;
}) {
  const mieteProQm = wohnung.groesse > 0 ? wohnung.miete / wohnung.groesse : 0;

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

  return (
    <article className="relative flex h-full flex-col gap-3 rounded-xl border border-border-subtle bg-surface-container p-4 transition-colors hover:border-primary/40 hover:bg-muted/30">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-sm font-semibold leading-snug">
          {/* after: legt den Link über die ganze Karte */}
          <Link href={href} className="line-clamp-2 after:absolute after:inset-0 after:rounded-xl">
            {wohnung.name}
          </Link>
        </h3>
        <WohnungStatusBadge status={wohnung.status} />
      </div>

      <dl className="grid grid-cols-3 gap-2 rounded-lg bg-surface-outer px-3 py-2.5 text-xs">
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

      <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <User className="size-3.5 shrink-0" aria-hidden="true" />
        {mieterZeile}
      </p>

      <div className="mt-auto flex items-center justify-end gap-1 border-t border-border-subtle pt-2">
        {rechte.zaehlerAnsehen && (
          <Button
            variant="ghost"
            size="icon"
            className="relative z-10 size-8 cursor-pointer rounded-full"
            aria-label={`Zähler von ${wohnung.name} verwalten`}
            title="Zähler verwalten"
            onClick={onZaehler}
          >
            <Gauge className="size-4" />
          </Button>
        )}
        {rechte.wohnungBearbeiten && (
          <Button
            variant="ghost"
            size="icon"
            className="relative z-10 size-8 cursor-pointer rounded-full"
            aria-label={`${wohnung.name} bearbeiten`}
            title="Bearbeiten"
            onClick={onBearbeiten}
          >
            <Pencil className="size-4" />
          </Button>
        )}
        <span className="ml-1 flex items-center gap-1 text-xs font-medium text-muted-foreground" aria-hidden="true">
          Öffnen
          <ArrowRight className="size-3.5" />
        </span>
      </div>
    </article>
  );
}
