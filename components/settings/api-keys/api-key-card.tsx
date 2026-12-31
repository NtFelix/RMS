"use client";

import { Ban, Loader2, MoreHorizontal, Pause, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomDropdown, CustomDropdownItem } from "@/components/ui/custom-dropdown";
import type { HouseItem } from "./house-scope-section";
import { PermissionsSummary, StatusBadge } from "./helpers";
import { formatDateDeterministic, formatDateTimeDeterministic, formatUserName, type ApiKeyItem } from "./types";

interface ApiKeyCardProps {
  apiKey: ApiKeyItem;
  houses: HouseItem[];
  /** Fremde Schlüssel sieht nur, wer genehmigen darf; dort ist der Antragsteller eine nützliche Angabe. */
  showCreator: boolean;
  /** Widerrufen darf nur, wer genehmigen darf; Pausieren und Fortsetzen auch der Antragsteller selbst. */
  canRevoke: boolean;
  busy: boolean;
  onPause: (key: ApiKeyItem) => void;
  onResume: (key: ApiKeyItem) => void;
  onRevoke: (key: ApiKeyItem) => void;
  onDelete: (key: ApiKeyItem) => void;
}

function describeExpiry(expiresAt: string | null): { text: string; warn: boolean } {
  if (!expiresAt) return { text: "unbegrenzt gültig", warn: false };
  const daysLeft = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000);
  if (daysLeft <= 0) return { text: `abgelaufen am ${formatDateDeterministic(expiresAt)}`, warn: true };
  if (daysLeft <= 14) return { text: `läuft in ${daysLeft === 1 ? "1 Tag" : `${daysLeft} Tagen`} ab`, warn: true };
  return { text: `gültig bis ${formatDateDeterministic(expiresAt)}`, warn: false };
}

export function ApiKeyCard({
  apiKey: k,
  houses,
  showCreator,
  canRevoke,
  busy,
  onPause,
  onResume,
  onRevoke,
  onDelete,
}: ApiKeyCardProps) {
  const usable = k.status === "aktiv" || k.status === "pausiert";
  const pausedByCreator = k.status === "pausiert" && k.pausiert_grund === "ersteller_deaktiviert";
  const resumeBlocked = pausedByCreator && (!canRevoke || k.ersteller_status !== "aktiv");
  const expiry = describeExpiry(k.expires_at);

  return (
    <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold">{k.name}</span>
          <StatusBadge status={k.status} pausiertGrund={k.pausiert_grund} />
          {k.key_prefix && <span className="font-mono text-xs text-muted-foreground">{k.key_prefix}…</span>}
        </div>

        <p className="text-xs text-muted-foreground">
          {showCreator && `${formatUserName(k.ersteller_first_name, k.ersteller_last_name, k.ersteller_email)} · `}
          {usable && (
            <>
              {k.last_used_at ? `zuletzt verwendet ${formatDateTimeDeterministic(k.last_used_at)}` : "noch nie verwendet"} ·{" "}
              <span className={expiry.warn ? "font-medium text-amber-700 dark:text-amber-400" : undefined}>{expiry.text}</span>
            </>
          )}
          {!usable && `${k.status === "abgelehnt" ? "abgelehnt" : "widerrufen"} am ${formatDateDeterministic(k.geaendert_am)}`}
        </p>

        {usable && <PermissionsSummary berechtigungen={k.berechtigungen} houses={houses} />}

        {resumeBlocked && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Automatisch pausiert, weil das Mitgliedskonto des Antragstellers deaktiviert ist. Fortsetzen ist erst nach dessen
            Reaktivierung möglich.
          </p>
        )}
      </div>

      <CustomDropdown
        modal={false}
        trigger={
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            disabled={busy}
            aria-label={`Aktionen für API-Schlüssel ${k.name}`}
          >
            {busy ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        }
      >
        {k.status === "aktiv" && (
          <CustomDropdownItem onClick={() => onPause(k)}>
            <Pause className="mr-2 size-4" />
            Pausieren
          </CustomDropdownItem>
        )}
        {k.status === "pausiert" && (
          <CustomDropdownItem onClick={() => onResume(k)} disabled={resumeBlocked}>
            <Play className="mr-2 size-4" />
            Fortsetzen
          </CustomDropdownItem>
        )}
        {usable && canRevoke && (
          <CustomDropdownItem onClick={() => onRevoke(k)} className="text-red-600 focus:text-red-600">
            <Ban className="mr-2 size-4" />
            Endgültig widerrufen
          </CustomDropdownItem>
        )}
        {!usable && (
          <CustomDropdownItem onClick={() => onDelete(k)} className="text-red-600 focus:text-red-600">
            <Trash2 className="mr-2 size-4" />
            Aus der Liste löschen
          </CustomDropdownItem>
        )}
      </CustomDropdown>
    </div>
  );
}
