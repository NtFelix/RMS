"use client";

import { use, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { darfVertragAnlegen, mieterAm, type HausVertrag } from "@/lib/mietvertrag";
import type { BereichErgebnis } from "@/lib/server/haus-bereiche";
import type { HausDetailMieter, HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { cn } from "@/lib/utils";
import { datum, euro } from "./format";
import { DATEN_FLAECHE_CLASS, DatenZeile, DetailKarte, FussLink } from "./haus-detail-ui";
import { MehrereVertraege } from "./mietvertrag-liste";
import { NeuerMietvertragDialog } from "./mietvertrag-dialoge";
import { vertragPfad } from "./pfade";
import { PersonZeile } from "./person-zeile";
import { VertragsStandPille } from "./vertrags-stand";

const LISTE_CLASS = cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle px-3.5");

function MieteZeile({ vertrag, wohnungsmiete, heute }: { vertrag: HausVertrag; wohnungsmiete: number; heute: string }) {
  const [aktuell, vorher] = vertrag.mieten.filter((m) => m.gueltigAb <= heute);
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-col">
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{euro(vertrag.miete ?? wohnungsmiete)} kalt</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          {!aktuell
            ? "Miete der Wohnung, im Vertrag ist keine erfasst"
            : vorher
              ? `seit ${datum(aktuell.gueltigAb)}, vorher ${euro(vorher.betrag)}`
              : `seit ${datum(aktuell.gueltigAb)}`}
        </p>
      </div>
      <VertragsStandPille stand={vertrag.stand} />
    </div>
  );
}

function EinVertrag({ vertrag, wohnungsmiete, href, heute }: { vertrag: HausVertrag; wohnungsmiete: number; href: string; heute: string }) {
  return (
    <>
      <MieteZeile vertrag={vertrag} wohnungsmiete={wohnungsmiete} heute={heute} />
      <ul className={LISTE_CLASS} aria-label="Mieter im Vertrag">
        {mieterAm(vertrag, heute).map((m) => (
          <PersonZeile key={m.id} name={m.name} zusatz={m.bis ? `seit ${datum(m.seit)}, bis ${datum(m.bis)}` : `seit ${datum(m.seit)}`} />
        ))}
      </ul>
      <dl className={cn(LISTE_CLASS, "py-1")}>
        <DatenZeile label="Vertragsbeginn">{datum(vertrag.beginn)}</DatenZeile>
        {vertrag.miete !== null && vertrag.miete !== wohnungsmiete && <DatenZeile label="Miete der Wohnung">{euro(wohnungsmiete)}</DatenZeile>}
        <DatenZeile label="Dokument">{vertrag.dokumentId ? "verknüpft" : "keines"}</DatenZeile>
      </dl>
      <FussLink href={href}>Vertrag öffnen</FussLink>
    </>
  );
}

/** Mieter ohne Vertrag mit dem Weg, einen anzulegen. */
function OhneVertrag({
  hausId,
  wohnung,
  mieter,
  allein,
  darfAnlegen,
}: {
  hausId: string;
  wohnung: HausDetailWohnung;
  mieter: HausDetailMieter[];
  /** Es gibt in der Wohnung noch gar keinen laufenden Vertrag. */
  allein: boolean;
  darfAnlegen: boolean;
}) {
  const [dialog, setDialog] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-2">
        {!allein && <h3 className="text-xs font-medium text-muted-foreground">Ohne Vertrag</h3>}
        <ul className={LISTE_CLASS} aria-label="Mieter ohne Vertrag">
          {mieter.map((m) => (
            <PersonZeile key={m.id} name={m.name} zusatz={m.einzug ? `seit ${datum(m.einzug)}` : "ohne Einzugsdatum"} />
          ))}
        </ul>
      </div>
      {allein && <p className="text-sm text-muted-foreground">Für diese Wohnung ist noch kein Mietvertrag erfasst.</p>}
      {darfAnlegen && (
        <Button variant="secondary" size="sm" className="w-fit cursor-pointer gap-1.5 rounded-full" onClick={() => setDialog(true)}>
          <Plus className="size-4" aria-hidden="true" />
          Mietvertrag anlegen
        </Button>
      )}
      {dialog && <NeuerMietvertragDialog hausId={hausId} wohnung={wohnung} mieter={mieter} onClose={() => setDialog(false)} />}
    </>
  );
}

/** Mietvertrag einer Wohnung: Miete, Stand und Mieter; die Einzelheiten stehen auf der Seite des Vertrags. */
export function MietvertragKarte({
  hausId,
  wohnung,
  rechte,
  vertraege,
  heute,
  onMieterHinzufuegen,
}: {
  hausId: string;
  wohnung: HausDetailWohnung;
  rechte: HausDetailRechte;
  vertraege: Promise<BereichErgebnis<Record<string, HausVertrag>>>;
  heute: string;
  onMieterHinzufuegen: () => void;
}) {
  const ergebnis = use(vertraege);
  const icon = <FileText aria-hidden="true" />;
  if (ergebnis.status === "keinZugriff") return null;
  if (ergebnis.status === "fehler") {
    return (
      <DetailKarte titel="Mietvertrag" icon={icon}>
        <p role="alert" className="text-sm text-muted-foreground">
          Der Mietvertrag konnte nicht geladen werden.
        </p>
      </DetailKarte>
    );
  }

  const laufend = Object.values(ergebnis.daten)
    .filter((v) => v.stand.art !== "beendet")
    .sort((a, b) => a.beginn.localeCompare(b.beginn));
  const ohne = wohnung.aktuelleMieter.filter((m) => !m.mietverhaeltnisId);
  const pfad = (vertragId: string) => vertragPfad(hausId, wohnung.id, vertragId);

  return (
    <DetailKarte titel={laufend.length > 1 ? `Mietverträge (${laufend.length})` : "Mietvertrag"} icon={icon}>
      {laufend.length === 1 && <EinVertrag vertrag={laufend[0]} wohnungsmiete={wohnung.miete} href={pfad(laufend[0].id)} heute={heute} />}
      {laufend.length > 1 && <MehrereVertraege vertraege={laufend} pfad={pfad} heute={heute} label="Mietverträge der Wohnung" />}
      {ohne.length > 0 && (
        <OhneVertrag hausId={hausId} wohnung={wohnung} mieter={ohne} allein={laufend.length === 0} darfAnlegen={darfVertragAnlegen(rechte)} />
      )}
      {laufend.length === 0 && ohne.length === 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            {wohnung.aktuelleMieter.length > 0 ? "Der Mietvertrag ist beendet." : "Derzeit nicht vermietet. Lege zuerst einen Mieter an, danach den Vertrag."}
          </p>
          {rechte.mieterErstellen && wohnung.aktuelleMieter.length === 0 && (
            <Button variant="secondary" size="sm" className="w-fit cursor-pointer gap-1.5 rounded-full" onClick={onMieterHinzufuegen}>
              <Plus className="size-4" aria-hidden="true" />
              Mieter hinzufügen
            </Button>
          )}
        </>
      )}
    </DetailKarte>
  );
}
