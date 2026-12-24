"use client";

import { Checkbox } from "@/components/ui/checkbox";
import type { HouseScope } from "./permissions";

export interface HouseItem {
  id: string;
  name: string;
  ort?: string | null;
}

interface HouseScopeSectionProps {
  scope: HouseScope;
  onChange: (scope: HouseScope) => void;
  houses: HouseItem[];
  /** Nur diese Häuser sind wählbar (`null` = alle). Mit Grenze gibt es kein „Alle Häuser“. */
  limit?: HouseScope;
  disabled?: boolean;
}

/** Eine Liste statt Umschalter plus Liste: „Alle Häuser“ abwählen oder direkt ein Haus antippen. */
export function HouseScopeSection({ scope, onChange, houses, limit = null, disabled = false }: HouseScopeSectionProps) {
  const selectable = limit === null ? houses : limit.map((id) => houses.find((h) => h.id === id) ?? { id, name: "Unbekanntes Haus" });
  const selected = new Set(scope ?? []);

  const toggleHouse = (id: string) => {
    // Aus „Alle Häuser“ heraus beginnt die Auswahl mit genau diesem Haus.
    if (scope === null) return onChange([id]);
    onChange(selected.has(id) ? scope.filter((h) => h !== id) : [...scope, id]);
  };

  return (
    <div className="max-h-60 overflow-y-auto rounded-2xl border border-border/60 p-1.5">
      {limit === null && (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium hover:bg-hover-bg">
          <Checkbox checked={scope === null} onCheckedChange={(on) => onChange(on === true ? null : [])} disabled={disabled} />
          Alle Häuser
          <span className="ml-auto text-xs font-normal text-muted-foreground">auch künftige</span>
        </label>
      )}
      {limit !== null && selectable.length === 0 && (
        <p className="px-2.5 py-2 text-sm text-muted-foreground">Keine Häuser verfügbar.</p>
      )}
      {selectable.map((house) => (
        <label
          key={house.id}
          className="flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm hover:bg-hover-bg"
        >
          <Checkbox checked={selected.has(house.id)} onCheckedChange={() => toggleHouse(house.id)} disabled={disabled} />
          <span className="truncate">{house.name}</span>
          {house.ort && <span className="ml-auto hidden truncate text-xs text-muted-foreground sm:inline">{house.ort}</span>}
        </label>
      ))}
    </div>
  );
}
