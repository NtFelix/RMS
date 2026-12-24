import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Belegt/Frei in denselben Farben wie die Belegung in der Häusertabelle. */
export function WohnungStatusBadge({ status, className }: { status: "frei" | "vermietet"; className?: string }) {
  const vermietet = status === "vermietet";
  return (
    <Badge
      variant="outline"
      className={cn(
        "shrink-0 border-transparent px-2 py-0 text-xs",
        vermietet
          ? "bg-green-50 text-green-700 hover:bg-green-50 dark:bg-green-900/30 dark:text-green-400"
          : "bg-blue-50 text-blue-700 hover:bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400",
        className,
      )}
    >
      {vermietet ? "Belegt" : "Frei"}
    </Badge>
  );
}
