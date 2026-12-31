"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

/** Lädt recharts erst, wenn eine Verlaufskarte Werte hat; Zahlen und Tabelle der Karte stehen schon vorher. */
const ladeDiagramme = () => import("./haus-verlauf-diagramme");
const Platzhalter = () => <Skeleton className="w-full flex-1 bg-surface-container" aria-hidden="true" />;

export const EinnahmenDiagramm = dynamic(() => ladeDiagramme().then((mod) => mod.EinnahmenDiagramm), { ssr: false, loading: Platzhalter });
export const VerbrauchDiagramm = dynamic(() => ladeDiagramme().then((mod) => mod.VerbrauchDiagramm), { ssr: false, loading: Platzhalter });
export const FinanzenDiagramm = dynamic(() => ladeDiagramme().then((mod) => mod.FinanzenDiagramm), { ssr: false, loading: Platzhalter });
