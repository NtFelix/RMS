import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const KACHEL_CLASS = "rounded-2xl bg-surface-container";

/** Silberner Rahmen mit weißen Kacheln darin, wie die Übersicht in der Rail. */
export function Block({ titel, hinweis, className, children }: { titel: string; hinweis?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section aria-label={titel} className={cn("flex min-w-0 flex-col rounded-3xl border border-border-subtle bg-surface-outer p-2", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-3.5 pb-2.5 pt-2">
        <h2 className="text-[15px] font-semibold">{titel}</h2>
        {hinweis && <p className="text-xs text-muted-foreground">{hinweis}</p>}
      </div>
      {children}
    </section>
  );
}

/** Statt eines Diagramms ohne Daten */
export function Leer({ children }: { children: ReactNode }) {
  return <p className="m-auto py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
