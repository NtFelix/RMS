"use client";

import { Suspense } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { PageTopBar, type PageBreadcrumb } from "@/components/dashboard/shell";
import { Skeleton } from "@/components/ui/skeleton";
import { bereichLabel, bereichPfad } from "@/components/houses/detail/haus-bereiche";
import { hausPfad, wohnungPfad } from "@/components/houses/detail/pfade";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { useObjekteDaten, useObjekteRahmen, type ObjekteTab } from "./objekte-rahmen";

function Name({ art, id }: { art: "haus" | "wohnung"; id: string }) {
  const daten = useObjekteDaten();
  const name = art === "haus" ? daten.hausNamen[id] : daten.wohnungNamen[id];
  return <>{name ?? (art === "haus" ? "Haus" : "Wohnung")}</>;
}

/** Name aus den Serverdaten; bis dahin ein Platzhalter, der Rest der Breadcrumb steht sofort. */
function NamensCrumb({ art, id }: { art: "haus" | "wohnung"; id: string }) {
  return (
    <Suspense fallback={<Skeleton className="inline-block h-3.5 w-24 align-middle" />}>
      <Name art={art} id={id} />
    </Suspense>
  );
}

/**
 * Breadcrumb aus dem Pfad. "Objekte" ist die Karte, darunter liegen Häuser, Wohnungen und Übersicht, in einem Haus
 * Objekte › Häuser › Haus › Wohnung (› Mietvertrag) oder Bereich (Finanzen, Kautionen › Kaution, Abrechnungen, Zähler). Aus einem Haus wandert das Gebäude auf
 * die Karte zurück.
 */
function objekteBreadcrumbs(pathname: string, tab: ObjekteTab | null | undefined): PageBreadcrumb[] {
  const teile = pathname.split("/").filter(Boolean);
  const [bereich, hausId, unterseite, wohnungId, wohnungsSeite] = teile;
  if (bereich === "objekte") return tab === "overview" ? [{ label: "Objekte", href: "/objekte" }, { label: "Übersicht" }] : [{ label: "Objekte" }];

  const wurzel: PageBreadcrumb = { label: "Objekte", href: "/objekte", transitionTypes: hausId ? HAUS_WANDERT : undefined };
  if (bereich === "wohnungen") return [wurzel, { label: "Wohnungen" }];
  if (!hausId) return [wurzel, { label: "Häuser" }];

  const pfad: PageBreadcrumb[] = [wurzel, { label: "Häuser", href: "/haeuser" }];
  const hausName = <NamensCrumb art="haus" id={hausId} />;
  if (unterseite === "kautionen" && wohnungId) {
    return [...pfad, { label: hausName, href: hausPfad(hausId) }, { label: bereichLabel(unterseite), href: bereichPfad(hausId, unterseite) }, { label: "Kaution" }];
  }
  const letzter = wohnungId ? <NamensCrumb art="wohnung" id={wohnungId} /> : bereichLabel(unterseite);
  if (!letzter) return [...pfad, { label: hausName }];
  const ohneSeite: PageBreadcrumb[] = [...pfad, { label: hausName, href: hausPfad(hausId) }];
  if (wohnungsSeite === "vertrag") return [...ohneSeite, { label: letzter, href: wohnungPfad(hausId, wohnungId) }, { label: "Mietvertrag" }];
  return [...ohneSeite, { label: letzter }];
}

/**
 * Feste Top-Bar des Rahmens: Breadcrumb aus dem Pfad, dazu zwei leere Plätze, in die die Seite ihre Werkzeuge und
 * Aktionen portalt (ObjektePageBar). So bleibt die Leiste beim Seitenwechsel stehen und nur ihr Inhalt rechts wechselt.
 */
export function ObjekteTopBar() {
  const pathname = usePathname() ?? "";
  const rahmen = useObjekteRahmen();

  return (
    <PageTopBar
      breadcrumbs={objekteBreadcrumbs(pathname, rahmen?.steuerung?.tab ?? rahmen?.objekteTab)}
      tools={<div ref={rahmen?.setToolsNode} className="contents" />}
      actions={<div ref={rahmen?.setActionsNode} className="contents" />}
    />
  );
}

/**
 * Werkzeuge und Aktionen einer Seite des Rahmens. Im Layout landen sie per Portal in der festen ObjekteTopBar; ohne
 * Rahmen (eine Seite allein, z. B. im Test) zeigt die Seite ihre eigene PageTopBar mit der übergebenen Breadcrumb.
 */
export function ObjektePageBar({
  breadcrumbs,
  tools,
  actions,
}: {
  breadcrumbs: PageBreadcrumb[];
  tools?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const rahmen = useObjekteRahmen();
  if (!rahmen) return <PageTopBar breadcrumbs={breadcrumbs} tools={tools} actions={actions} />;
  return (
    <>
      {tools && rahmen.toolsNode && createPortal(tools, rahmen.toolsNode)}
      {actions && rahmen.actionsNode && createPortal(actions, rahmen.actionsNode)}
    </>
  );
}
