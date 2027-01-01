"use client";

import { use } from "react";
import { ShieldCheck } from "lucide-react";
import { mieterOhneKaution, type HausKaution } from "@/lib/haus-kautionen";
import type { BereichErgebnis } from "@/lib/server/haus-bereiche";
import type { HausDetailWohnung } from "@/lib/server/haus-detail";
import { DetailKarte, KartenFehler } from "./haus-detail-ui";
import { KautionZeilen, OhneKautionZeilen } from "./haus-kautionen";

/**
 * Kautionen einer Wohnung oder, mit `vertragId`, nur die eines Mietvertrags. Abgeschlossene früherer Mieter stehen nur
 * beim Vertrag und im Bereich „Kautionen“ des Hauses.
 */
export function KautionKarte({
  hausId,
  wohnung,
  vertragId,
  kautionen,
  darfAnlegen,
}: {
  hausId: string;
  wohnung: HausDetailWohnung;
  vertragId?: string;
  kautionen: Promise<BereichErgebnis<HausKaution[]>>;
  darfAnlegen: boolean;
}) {
  const ergebnis = use(kautionen);
  const icon = <ShieldCheck aria-hidden="true" />;
  if (ergebnis.status === "keinZugriff") return null;
  if (ergebnis.status === "fehler") {
    return (
      <KartenFehler titel="Kaution" icon={icon}>
        Die Kaution konnte nicht geladen werden.
      </KartenFehler>
    );
  }
  const liste = ergebnis.daten.filter((k) =>
    vertragId ? k.mietverhaeltnisId === vertragId : k.wohnung?.id === wohnung.id && k.zustand !== "abgeschlossen",
  );
  const mieter = vertragId ? wohnung.aktuelleMieter.filter((m) => m.mietverhaeltnisId === vertragId) : wohnung.aktuelleMieter;
  const ohne = mieterOhneKaution([{ ...wohnung, aktuelleMieter: mieter }], ergebnis.daten);
  return (
    <DetailKarte titel={liste.length > 1 ? `Kautionen (${liste.length})` : "Kaution"} icon={icon}>
      {liste.length > 0 && <KautionZeilen hausId={hausId} kautionen={liste} mitWohnung={false} />}
      {ohne.length > 0 && <OhneKautionZeilen ohne={ohne} darfAnlegen={darfAnlegen} mitWohnung={false} />}
      {liste.length === 0 && ohne.length === 0 && <p className="text-sm text-muted-foreground">Keine Kaution erfasst.</p>}
    </DetailKarte>
  );
}
