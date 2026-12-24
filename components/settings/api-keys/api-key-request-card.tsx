"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HouseItem } from "./house-scope-section";
import { PermissionsSummary } from "./helpers";
import { hasAnyPermission, normalizePermissions } from "./permissions";
import { formatDateDeterministic, formatUserName, type ApiKeyItem } from "./types";

export type RequestAction = "genehmigen" | "pruefen" | "ablehnen" | "zurueckziehen";

interface ApiKeyRequestCardProps {
  apiKey: ApiKeyItem;
  houses: HouseItem[];
  canApprove: boolean;
  /** Laufende Aktion dieses Antrags. Nur deren Schaltfläche zeigt den Fortschritt. */
  runningAction: string | null;
  /** Sperrt die Karte, auch während die Aktion eines anderen Antrags läuft. */
  disabled: boolean;
  onApprove: (key: ApiKeyItem) => void;
  onReview: (key: ApiKeyItem) => void;
  onReject: (key: ApiKeyItem) => void;
  onWithdraw: (key: ApiKeyItem) => void;
}

/** Offener Antrag. Alles für die Entscheidung steht auf der Karte, daher genügt für die Freigabe ein Klick. */
export function ApiKeyRequestCard({
  apiKey: k,
  houses,
  canApprove,
  runningAction,
  disabled,
  onApprove,
  onReview,
  onReject,
  onWithdraw,
}: ApiKeyRequestCardProps) {
  const spinner = (action: RequestAction) => runningAction === action && <Loader2 className="animate-spin" />;
  const creatorInactive = !!k.ersteller_status && k.ersteller_status !== "aktiv";
  const hasPermissions = hasAnyPermission(normalizePermissions(k.angefragte_berechtigungen));

  return (
    <div className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="space-y-1">
        <p className="text-sm font-semibold">{k.name}</p>
        <p className="text-xs text-muted-foreground">
          {canApprove && `${formatUserName(k.ersteller_first_name, k.ersteller_last_name, k.ersteller_email)} · `}
          beantragt am {formatDateDeterministic(k.erstellt_am)} ·{" "}
          {k.expires_at ? `gültig bis ${formatDateDeterministic(k.expires_at)}` : "unbegrenzt gültig"}
          {k.environment === "test" && " · Test"}
        </p>
      </div>

      <PermissionsSummary berechtigungen={k.angefragte_berechtigungen} houses={houses} />

      {canApprove && creatorInactive && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Der Antragsteller ist kein aktives Mitglied mehr. Der Antrag kann nur abgelehnt werden.
        </p>
      )}

      <div className={cn("flex flex-wrap items-center gap-2", canApprove && "@max-xs:grid @max-xs:grid-cols-2")}>
        {canApprove ? (
          <>
            {hasPermissions && (
              <Button
                size="sm"
                onClick={() => onApprove(k)}
                disabled={disabled || creatorInactive}
                className="@max-xs:col-span-2"
              >
                {spinner("genehmigen")}
                Genehmigen
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => onReview(k)} disabled={disabled || creatorInactive}>
              {spinner("pruefen")}
              Anpassen
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onReject(k)}
              disabled={disabled}
              className="text-destructive hover:text-destructive"
            >
              {spinner("ablehnen")}
              Ablehnen
            </Button>
          </>
        ) : (
          <>
            <span className="text-xs text-muted-foreground">Wartet auf Freigabe durch einen Administrator.</span>
            <Button size="sm" variant="ghost" onClick={() => onWithdraw(k)} disabled={disabled} className="ml-auto">
              {spinner("zurueckziehen")}
              Zurückziehen
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
