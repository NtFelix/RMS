"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { DetailKarte } from "./haus-detail-ui";
import { hausPfad } from "./pfade";

/** Rahmen eines Haus-Bereichs: Breadcrumb, rechts eine Aktion oder der Link zum ganzen Modul, darunter die Karten. */
export function BereichSeite({
  haus,
  titel,
  modul,
  aktion,
  children,
}: {
  haus: { id: string; name: string };
  titel: string;
  /** Seite des Moduls über alle Häuser. */
  modul?: { href: string; label: string };
  aktion?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <ObjektePageBar
        breadcrumbs={[
          { label: "Objekte" },
          { label: "Häuser", href: "/haeuser" },
          { label: haus.name, href: hausPfad(haus.id) },
          { label: titel },
        ]}
        actions={
          aktion ??
          (modul && (
            <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full" asChild>
              <Link href={modul.href}>
                {modul.label}
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ))
        }
      />
      <div className="flex flex-col gap-4 p-4 sm:px-6 sm:pb-6">{children}</div>
    </>
  );
}

export function BereichFehler({ titel }: { titel: string }) {
  return (
    <DetailKarte titel={titel}>
      <p role="alert" className="text-sm text-muted-foreground">
        Dieser Bereich konnte nicht geladen werden. Bitte versuche es später erneut.
      </p>
    </DetailKarte>
  );
}
