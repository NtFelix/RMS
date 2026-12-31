"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { BereichLink } from "./haus-bereiche";
import { wohnungAusPfad } from "./pfade";

/**
 * Umschalter unter dem Gebäude: Übersicht, Finanzen, Abrechnungen, Zähler. Liegt im Layout, das Haus bleibt beim Wechsel
 * also stehen. Gleich breite Spalten, damit die Marke ohne Messen gleiten kann. In einer Wohnung entfällt er.
 * `bereiche` null: Rechte noch nicht geladen, der Platz ist schon reserviert.
 */
export function HausBereichSchalter({ bereiche }: { bereiche: BereichLink[] | null }) {
  const pathname = usePathname();
  if (wohnungAusPfad(pathname)) return null;
  if (bereiche === null) {
    return (
      <div className="flex justify-center px-4 pt-4 sm:px-6" aria-hidden="true">
        <Skeleton className="h-12 w-full max-w-xl rounded-full" />
      </div>
    );
  }
  if (bereiche.length < 2) return null;
  const aktiv = bereiche.findIndex((b) => b.href === pathname);

  return (
    <div className="flex justify-center px-4 pt-4 sm:px-6">
      <nav
        aria-label="Bereiche des Hauses"
        className="relative isolate grid h-12 w-full max-w-xl items-stretch rounded-full bg-surface-outer p-1.5"
        style={{ gridTemplateColumns: `repeat(${bereiche.length}, minmax(0, 1fr))` }}
      >
        {aktiv >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-1.5 left-1.5 rounded-full bg-primary shadow-xs motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
            style={{ width: `calc((100% - 0.75rem) / ${bereiche.length})`, transform: `translateX(${aktiv * 100}%)` }}
          />
        )}
        {bereiche.map((bereich, i) => (
          <Link
            key={bereich.href}
            href={bereich.href}
            scroll={false}
            aria-current={i === aktiv ? "page" : undefined}
            className={cn(
              "relative z-10 flex min-w-0 items-center justify-center rounded-full text-[11px] font-medium whitespace-nowrap min-[400px]:text-xs transition-colors sm:px-3 sm:text-sm",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              i === aktiv ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {bereich.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
