import React from "react";
import { Badge } from "@/components/ui/badge";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HouseItem } from "./house-scope-section";
import { normalizeHouseScope, normalizePermissions, summarizePermissions } from "./permissions";
import type { ApiKeyItem } from "./types";

interface StatusBadgeProps {
  status: ApiKeyItem["status"];
  pausiertGrund?: string | null;
}

export function StatusBadge({ status, pausiertGrund }: StatusBadgeProps): React.ReactElement {
  switch (status) {
    case "aktiv":
      return <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">Aktiv</Badge>;
    case "ausstehend":
      return <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20">Ausstehend</Badge>;
    case "pausiert":
      return (
        <Badge
          className="bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20"
          title={pausiertGrund === "ersteller_deaktiviert" ? "Ersteller deaktiviert — Prüfung nötig" : "Manuell pausiert"}
        >
          {pausiertGrund === "ersteller_deaktiviert" ? "Pausiert (Ersteller inaktiv)" : "Pausiert"}
        </Badge>
      );
    case "widerrufen":
      return <Badge variant="secondary">Widerrufen</Badge>;
    case "abgelehnt":
      return <Badge variant="destructive">Abgelehnt</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

interface PermissionsSummaryProps {
  berechtigungen: Record<string, unknown> | null;
  houses: HouseItem[];
}

/** Rechte und Häuser auf einen Blick. Schreibrechte sind hervorgehoben, weil sie für die Freigabe entscheidend sind. */
export function PermissionsSummary({ berechtigungen, houses }: PermissionsSummaryProps): React.ReactElement {
  const modules = summarizePermissions(normalizePermissions(berechtigungen));
  const scope = normalizeHouseScope(berechtigungen);

  if (modules.length === 0) {
    return <span className="text-xs text-muted-foreground">Keine Rechte</span>;
  }

  const houseNames = scope?.map((id) => houses.find((h) => h.id === id)?.name ?? "Unbekanntes Haus") ?? [];
  const houseLabel =
    scope === null
      ? "Alle Häuser"
      : houseNames.length === 0
        ? "Kein Haus"
        : houseNames.length <= 2
          ? `Nur ${houseNames.join(", ")}`
          : `Nur ${houseNames.slice(0, 2).join(", ")} +${houseNames.length - 2}`;

  return (
    <div className="flex flex-wrap gap-1.5">
      {modules.map((m) => (
        <Badge
          key={m.id}
          variant="outline"
          className={cn(
            "font-normal",
            m.canWrite && "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
          )}
        >
          {m.label}: {m.actions}
        </Badge>
      ))}
      <Badge variant="outline" className="gap-1 font-normal" title={houseNames.join(", ") || undefined}>
        <Building2 className="size-3" />
        {houseLabel}
      </Badge>
    </div>
  );
}
