import { cn } from "@/lib/utils";
import { initialen } from "./format";

/** Eine Person in einer Liste auf Weiß: Kürzel, Name und eine Zeile darunter, rechts Platz für einen Wert. */
export function PersonZeile({
  name,
  zusatz,
  children,
  umbrechen = false,
}: {
  name: string;
  zusatz: React.ReactNode;
  children?: React.ReactNode;
  /** Am Handy steht der Wert unter der Person, damit ein langer Zusatz ganz zu lesen ist. */
  umbrechen?: boolean;
}) {
  return (
    <li className={cn("flex items-center justify-between gap-3 py-2.5 text-sm", umbrechen && "max-sm:flex-col max-sm:items-stretch max-sm:gap-2")}>
      <span className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground"
        >
          {initialen(name)}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{name}</span>
          <span className={cn("truncate text-xs tabular-nums text-muted-foreground", umbrechen && "max-sm:whitespace-normal")}>{zusatz}</span>
        </span>
      </span>
      {children}
    </li>
  );
}
