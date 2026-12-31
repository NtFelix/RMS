"use client";

import { Suspense } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { PageTopBar, type PageBreadcrumb } from "@/components/dashboard/shell";
import { Skeleton } from "@/components/ui/skeleton";
import { bereichLabel } from "@/components/houses/detail/haus-bereiche";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { useObjekteDaten, useObjekteRahmen } from "./objekte-rahmen";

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
 * Breadcrumb aus Pfad und Ansicht: Objekte › Häuser|Wohnungen › [Portfolio | Übersicht | Haus › Wohnung|Bereich]. Aus einem
 * Haus führt "Häuser" in das Portfolio zurück, wenn man von dort kam.
 */
function objekteBreadcrumbs(pathname: string, tab: string | undefined, haeuserTab: string | null = null): PageBreadcrumb[] {
  const zeigtUebersicht = tab === "overview";
  const haeuser: PageBreadcrumb =
    haeuserTab === "portfolio"
      ? { label: "Häuser", href: "/haeuser?tab=portfolio", transitionTypes: HAUS_WANDERT }
      : { label: "Häuser", href: "/haeuser" };
  const teile = pathname.split("/").filter(Boolean);
  const wurzel: PageBreadcrumb = { label: "Objekte" };

  if (teile[0] === "wohnungen") {
    return zeigtUebersicht
      ? [wurzel, { label: "Wohnungen", href: "/wohnungen" }, { label: "Übersicht" }]
      : [wurzel, { label: "Wohnungen" }];
  }
  if (teile[0] === "haeuser" && teile[1]) {
    const hausId = teile[1];
    const haus: PageBreadcrumb = { label: <NamensCrumb art="haus" id={hausId} />, href: `/haeuser/${hausId}` };
    if (teile[2] === "wohnungen" && teile[3]) {
      return [wurzel, haeuser, haus, { label: <NamensCrumb art="wohnung" id={teile[3]} /> }];
    }
    const bereich = bereichLabel(teile[2]);
    if (bereich) return [wurzel, haeuser, haus, { label: bereich }];
    return [wurzel, haeuser, { label: haus.label }];
  }
  if (tab === "portfolio") return [wurzel, { label: "Häuser" }, { label: "Portfolio" }];
  return zeigtUebersicht
    ? [wurzel, { label: "Häuser", href: "/haeuser" }, { label: "Übersicht" }]
    : [wurzel, { label: "Häuser" }];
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
      breadcrumbs={objekteBreadcrumbs(pathname, rahmen?.steuerung?.tab, rahmen?.haeuserTab)}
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
