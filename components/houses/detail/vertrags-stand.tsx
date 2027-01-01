import type { VertragsStand } from "@/lib/mietvertrag";
import { cn } from "@/lib/utils";

const FARBE: Record<VertragsStand["art"], string> = {
  laeuft: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  befristet: "bg-surface-container text-foreground",
  beginnt: "bg-surface-container text-foreground",
  endet: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  beendet: "bg-surface-container text-muted-foreground",
};

export function VertragsStandPille({ stand, className }: { stand: VertragsStand; className?: string }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums", FARBE[stand.art], className)}>
      {stand.text}
    </span>
  );
}
