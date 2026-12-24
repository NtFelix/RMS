"use client";

import {
  Building2,
  CheckSquare,
  ClipboardList,
  Coins,
  Contact,
  Gauge,
  KeyRound,
  Users2,
  type LucideIcon,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { AVAILABLE_ACTIONS, AVAILABLE_MODULES } from "./types";
import {
  getColumnState,
  getModuleState,
  isActionAllowed,
  setAction,
  setColumn,
  setModule,
  type PermissionLimit,
  type PermissionMap,
} from "./permissions";

/** Gleiche Symbole wie im Rechte-Editor der Organisation (`module-permission-editor.tsx`). */
const MODULE_ICONS: Record<(typeof AVAILABLE_MODULES)[number]["id"], LucideIcon> = {
  haeuser: Building2,
  wohnungen: KeyRound,
  mieter: Users2,
  kontakte: Contact,
  finanzen: Coins,
  aufgaben: CheckSquare,
  zaehler: Gauge,
  zaehler_ablesungen: ClipboardList,
};

interface PermissionMatrixProps {
  permissions: PermissionMap;
  onChange: (next: PermissionMap) => void;
  /** Nur diese Rechte sind wählbar; Module ohne wählbares Recht werden ausgeblendet. */
  limit: PermissionLimit;
  /** Bei der Freigabe: Rechte, die nicht beantragt waren. Sie werden hervorgehoben. */
  added?: PermissionMap;
  disabled?: boolean;
}

/**
 * Rechteauswahl nach dem Muster des Rechte-Editors der Organisation. Der Editor selbst passt hier nicht: Er führt Module
 * und Aktionen, die Schlüssel nie erhalten, und kennt keine Obergrenze. Anders als dort ist die Auswahl aller Rechte
 * eines Moduls immer sichtbar und nicht nur beim Überfahren mit der Maus, sonst fehlte sie auf Touch-Geräten.
 */
export function PermissionMatrix({ permissions, onChange, limit, added, disabled = false }: PermissionMatrixProps) {
  const modules = AVAILABLE_MODULES.filter((m) => AVAILABLE_ACTIONS.some((a) => isActionAllowed(limit, m.id, a.id)));

  if (modules.length === 0) {
    return <p className="text-sm text-muted-foreground">Es stehen keine Rechte zur Auswahl.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-border/60">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border/60">
            <th scope="col" className="px-2 py-2.5 text-left text-xs font-medium text-muted-foreground sm:px-4">
              Modul
            </th>
            {AVAILABLE_ACTIONS.map((action) => {
              const columnState = getColumnState(permissions, action.id, limit);
              const columnAllowed = modules.some((m) => isActionAllowed(limit, m.id, action.id));
              return (
                <th key={action.id} scope="col" className="px-0.5 py-2.5 text-center sm:px-2">
                  <label className="inline-flex cursor-pointer flex-col items-center gap-1.5 text-[10px] font-medium text-muted-foreground sm:text-xs">
                    {action.label}
                    <Checkbox
                      checked={columnState}
                      onCheckedChange={() => onChange(setColumn(permissions, action.id, columnState !== true, limit))}
                      disabled={disabled || !columnAllowed}
                      aria-label={`${action.label} für alle Module`}
                    />
                  </label>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {modules.map((mod) => {
            const Icon = MODULE_ICONS[mod.id];
            const moduleState = getModuleState(permissions, mod.id, limit);
            return (
              <tr key={mod.id} className="border-b border-border/40 last:border-0">
                <th scope="row" className="p-0 text-left text-xs font-medium sm:text-sm">
                  <label
                    className={cn(
                      "flex min-h-10 items-center gap-1.5 pl-2 pr-1 sm:gap-2.5 sm:px-4",
                      !disabled && "cursor-pointer hover:bg-hover-bg"
                    )}
                  >
                    <Checkbox
                      checked={moduleState}
                      onCheckedChange={() => onChange(setModule(permissions, mod.id, moduleState !== true, limit))}
                      disabled={disabled}
                      aria-label={`Alle Rechte für ${mod.label}`}
                    />
                    <span className="hidden rounded-lg bg-muted p-1.5 text-muted-foreground sm:block">
                      <Icon className="size-4" />
                    </span>
                    <span className={cn("max-sm:hyphens-auto", moduleState === false && "text-muted-foreground")}>{mod.label}</span>
                  </label>
                </th>
                {AVAILABLE_ACTIONS.map((action) => {
                  const allowed = isActionAllowed(limit, mod.id, action.id);
                  const isAdded = !!added?.[mod.id]?.[action.id];
                  return (
                    <td key={action.id} className="p-0 text-center">
                      <label
                        className={cn(
                          "flex h-10 items-center justify-center",
                          allowed && !disabled && "cursor-pointer hover:bg-hover-bg"
                        )}
                      >
                        <Checkbox
                          checked={!!permissions[mod.id]?.[action.id]}
                          onCheckedChange={(on) => onChange(setAction(permissions, mod.id, action.id, on === true, limit))}
                          disabled={disabled || !allowed}
                          className={cn(
                            !allowed && "opacity-20 disabled:opacity-20",
                            isAdded && "ring-2 ring-amber-500 ring-offset-2 ring-offset-background"
                          )}
                          aria-label={`${mod.label}: ${action.label}${isAdded ? " (ergänzt)" : ""}`}
                        />
                      </label>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
