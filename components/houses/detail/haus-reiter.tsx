"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartColumn, FileText, Gauge, ShieldCheck, Users, Wallet, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useKautionenSichtbar } from "@/hooks/use-kaution-flag";
import { cn } from "@/lib/utils";
import type { BereichLink, BereichSegment } from "./haus-bereiche";

const BEREICH_ICON: Record<BereichSegment, LucideIcon> = {
  wohnungen: Users,
  finanzen: Wallet,
  kautionen: ShieldCheck,
  abrechnungen: FileText,
  zaehler: Gauge,
};

// Klebt unter der Top-Bar (deren Höhe plus 1 px Rand) und liegt wie sie über dem Inhalt
const LEISTE_CLASS =
  "sticky top-[calc(var(--spacing-shell-bar)+1px)] z-10 flex h-12 shrink-0 items-stretch gap-1 border-b border-border-subtle bg-surface-container px-2 sm:px-4";

/**
 * Reiter eines Hauses zwischen Top-Bar und Gebäude: Übersicht, Wohnungen & Mieter, Finanzen, Kautionen, Abrechnungen,
 * Zähler. Liegen im Layout und stehen in jedem Bereich an derselben Stelle; eine einzelne Wohnung gehört zu „Wohnungen & Mieter“.
 * „Kautionen“ erscheint erst mit dem Feature-Flag. `bereiche` null: Rechte noch nicht geladen, der Platz ist schon reserviert.
 */
export function HausReiter({ bereiche: erlaubt }: { bereiche: BereichLink[] | null }) {
  const kautionenSichtbar = useKautionenSichtbar(true);
  const bereiche = erlaubt?.filter((b) => b.segment !== "kautionen" || kautionenSichtbar) ?? null;
  const pathname = usePathname() ?? "";
  const navRef = useRef<HTMLElement>(null);

  // Am Handy passen nicht alle Reiter nebeneinander: den offenen in die Mitte holen
  useEffect(() => {
    const nav = navRef.current;
    const offen = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && offen) nav.scrollLeft = offen.offsetLeft - (nav.clientWidth - offen.offsetWidth) / 2;
    // Mit „Kautionen“ verschieben sich die Reiter dahinter
  }, [pathname, kautionenSichtbar]);

  if (bereiche === null) {
    return (
      <div className={cn(LEISTE_CLASS, "items-center gap-6 pl-5 sm:pl-7")} aria-hidden="true">
        {["w-20", "w-32", "w-20", "w-24"].map((breite, i) => (
          // react-doctor-disable-next-line react-doctor/no-array-index-as-key
          <Skeleton key={i} className={cn("h-4 shrink-0", breite)} />
        ))}
      </div>
    );
  }
  if (bereiche.length < 2) return null;

  return (
    <nav ref={navRef} aria-label="Bereiche des Hauses" className={cn(LEISTE_CLASS, "overflow-x-auto overflow-y-hidden [scrollbar-width:none]")}>
      {bereiche.map(({ href, label, segment }) => {
        const Icon = segment ? BEREICH_ICON[segment] : ChartColumn;
        const genau = pathname === href;
        const offen = genau || (segment !== null && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            scroll={false}
            // Die Leiste klebt: wer weit unten umschaltet, soll den neuen Bereich von oben sehen
            onClick={() => navRef.current?.closest("main")?.scrollTo({ top: 0 })}
            aria-current={genau ? "page" : offen ? "true" : undefined}
            className={cn(
              "relative flex shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              // Unterstrich auf der Linie der Leiste
              "after:absolute after:inset-x-2.5 after:bottom-0 after:h-[3px] after:rounded-t-full after:transition-colors",
              offen ? "text-foreground after:bg-primary" : "text-muted-foreground hover:text-foreground hover:after:bg-border",
            )}
          >
            <Icon className="size-4 max-sm:hidden" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
