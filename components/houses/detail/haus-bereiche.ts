import type { HausDetailRechte } from "@/lib/server/haus-detail";
import { hausPfad } from "./pfade";

/** Bereiche eines Hauses mit eigener Adresse unter /haeuser/[id]; jeder braucht das Leserecht seines Moduls. */
const BEREICHE = [
  { segment: "finanzen", label: "Finanzen", recht: "finanzenAnsehen" },
  { segment: "abrechnungen", label: "Abrechnungen", recht: "betriebskostenAnsehen" },
  { segment: "zaehler", label: "Zähler", recht: "zaehlerAnsehen" },
] as const satisfies readonly { segment: string; label: string; recht: keyof HausDetailRechte }[];

export type BereichSegment = (typeof BEREICHE)[number]["segment"];

export interface BereichLink {
  label: string;
  href: string;
}

/** Links des Umschalters: Übersicht und alle Bereiche, die der Nutzer sehen darf. */
export function erlaubteBereiche(hausId: string, rechte: HausDetailRechte): BereichLink[] {
  return [
    { label: "Übersicht", href: hausPfad(hausId) },
    ...BEREICHE.filter((b) => rechte[b.recht]).map((b) => ({ label: b.label, href: `${hausPfad(hausId)}/${b.segment}` })),
  ];
}

/** Anzeigename zum dritten Pfadteil von /haeuser/[id]/…; undefined, wenn es kein Bereich ist. */
export const bereichLabel = (segment: string | undefined) => BEREICHE.find((b) => b.segment === segment)?.label;
