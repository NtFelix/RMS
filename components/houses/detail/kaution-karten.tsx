"use client";

import { useId, useState } from "react";
import { ArrowUpRight, ChevronDown, FileText, History, Info, ListChecks, Paperclip, Pencil, Percent, ReceiptText, ScrollText, ShieldCheck, TriangleAlert, Unlink } from "lucide-react";
import type { KautionActionError } from "@/app/kautionen-actions";
import { oeffneKautionBeleg } from "@/components/kaution/kaution-beleg-oeffnen";
import type { KautionBuchungVorgabe } from "@/components/kaution/kaution-buchung-form";
import { KautionFristBadge } from "@/components/kaution/kaution-frist-badge";
import { KautionBewegungDetails } from "@/components/kaution/kaution-bewegung-details";
import { BUCHUNG_ICONS, bewegungBeschreibung, formatBetrag, formatDatum, hatDetails } from "@/components/kaution/kaution-format";
import { KautionRateStatusBadge } from "@/components/kaution/kaution-raten-tab";
import { KautionStatusBadge } from "@/components/kaution/kaution-status-badge";
import { Button } from "@/components/ui/button";
import { useKautionFlag } from "@/hooks/use-kaution-flag";
import { anzeigeNameAusDateiname } from "@/lib/kautionen-belege";
import {
  KAUTION_ABZUG_KATEGORIE_LABELS,
  KAUTION_ART_LABELS,
  KAUTION_BEWEGUNGSART_LABELS,
  KAUTION_ZINSMETHODE_LABELS,
  KAUTION_ZINSMETHODE_STANDARD,
  kautionHatKonto,
} from "@/lib/kautionen-constants";
import { formatiereIban, GETRENNT_HINWEIS_TEXT, GETRENNT_WAHL_LABELS, wertZuGetrenntWahl } from "@/lib/kautionen-vereinbarung";
import { endeEinschliessendSicher } from "@/lib/kautionen-zinsen";
import { cn } from "@/lib/utils";
import type { KautionBeleg, KautionBewegung, KautionDetails, KautionRate, KautionRechte } from "@/types/Kaution";
import { DatenZeile, DetailKarte, KartenKnopf, PlusKnopf, ZEILEN_CLASS } from "./haus-detail-ui";

/** Alle Beträge kommen aus der Datenbank; hier wird nur angezeigt, nie gerechnet. */
interface KarteProps {
  details: KautionDetails;
  rechte: KautionRechte;
}

const LEER_CLASS = "text-sm text-muted-foreground";
const minus = (betrag: number) => (betrag > 0 ? `−${formatBetrag(betrag)}` : formatBetrag(betrag));

function Hinweis({ children }: { children: React.ReactNode }) {
  return (
    <p role="note" className="flex items-start gap-2 text-xs text-muted-foreground">
      <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function KontostandKarte({ details }: { details: KautionDetails }) {
  const { kaution, konto, warnungen } = details;
  const mitKonto = kautionHatKonto(kaution.kautionsart);
  return (
    <DetailKarte
      titel={mitKonto ? "Kontostand" : KAUTION_ART_LABELS[kaution.kautionsart]}
      icon={<ShieldCheck aria-hidden="true" />}
      aktion={<KautionStatusBadge zustand={details.zustand} />}
    >
      <p role="status" aria-live="polite" className="text-3xl font-semibold tabular-nums tracking-tight">
        {formatBetrag(mitKonto ? konto.kontostand : kaution.soll_betrag)}
      </p>
      <dl className={cn(ZEILEN_CLASS, "py-1")}>
        {mitKonto ? (
          <>
            <DatenZeile label="Vereinbart">{formatBetrag(kaution.soll_betrag)}</DatenZeile>
            <DatenZeile label="Eingezahlt">{formatBetrag(konto.summe_einzahlungen)}</DatenZeile>
            {konto.summe_zinsgutschriften > 0 && <DatenZeile label="Zinsen gutgeschrieben">{formatBetrag(konto.summe_zinsgutschriften)}</DatenZeile>}
            {konto.summe_abzuege > 0 && <DatenZeile label="Abgezogen">{minus(konto.summe_abzuege)}</DatenZeile>}
            {konto.summe_auszahlungen > 0 && <DatenZeile label="Ausgezahlt">{minus(konto.summe_auszahlungen)}</DatenZeile>}
          </>
        ) : (
          <>
            <DatenZeile label="Bürge / Versicherer">{kaution.buerge_versicherer ?? "nicht angegeben"}</DatenZeile>
            <DatenZeile label="Urkunden-/Policennummer">{kaution.urkundennummer ?? "nicht angegeben"}</DatenZeile>
          </>
        )}
      </dl>
      {warnungen.soll_ueber_dreifache_miete && warnungen.dreifache_miete !== null && (
        <Hinweis>
          Der Betrag liegt über dem Dreifachen der Miete bei Vertragsschluss ({formatBetrag(warnungen.dreifache_miete)}). Bitte prüfen Sie die Vereinbarung.
        </Hinweis>
      )}
      {warnungen.einzahlungen_ueber_dreifache_miete && <Hinweis>Die Einzahlungen übersteigen das Dreifache der Miete bei Vertragsschluss.</Hinweis>}
      {kaution.quelle === "migration_altbestand" && <Hinweis>Aus dem Altbestand übernommen. Fehlende Angaben wurden durch Ersatzwerte ersetzt.</Hinweis>}
    </DetailKarte>
  );
}

/** Die Rechnung selbst: Zugänge, Abzüge und was übrig bleibt (der Kontostand, gebuchte Abzüge sind darin enthalten). */
function AbrechnungPosten({ details }: { details: KautionDetails }) {
  const { konto } = details;
  const abzuege = details.kontoauszug.filter((b) => b.bewegungsart === "abzug" && b.storniert_am === null);
  return (
    <dl className={cn(ZEILEN_CLASS, "py-1")}>
      <DatenZeile label="Eingezahlt">{formatBetrag(konto.summe_einzahlungen)}</DatenZeile>
      {konto.summe_zinsgutschriften > 0 && <DatenZeile label="Zinsen">{formatBetrag(konto.summe_zinsgutschriften)}</DatenZeile>}
      {abzuege.map((a) => (
        <DatenZeile key={a.id} label={`Abzug: ${a.kategorie ? KAUTION_ABZUG_KATEGORIE_LABELS[a.kategorie] : "ohne Angabe"}`}>
          {minus(a.betrag)}
        </DatenZeile>
      ))}
      {konto.summe_auszahlungen > 0 && <DatenZeile label="Bereits ausgezahlt">{minus(konto.summe_auszahlungen)}</DatenZeile>}
      <div className="flex items-baseline justify-between gap-3 py-2.5">
        <dt className="text-sm font-semibold">Noch auszuzahlen</dt>
        <dd className="text-lg font-semibold tabular-nums">{formatBetrag(konto.kontostand)}</dd>
      </div>
    </dl>
  );
}

/** Abzug und Auszahlung brauchen Guthaben, die Auszahlung auch das Mietende; ein Einbehalt bleibt ohne Guthaben entfernbar. */
function abrechnungAktionen({ details, rechte }: KarteProps, beendet: boolean, { bewegungsarten, funktionen }: ReturnType<typeof useKautionFlag>) {
  const hatGuthaben = details.konto.kontostand > 0;
  const buchbar = rechte.erstellen && hatGuthaben;
  return {
    darfAbziehen: buchbar && bewegungsarten.includes("abzug"),
    darfEinbehalten: rechte.bearbeiten && funktionen.abrechnung && (hatGuthaben || Boolean(details.einbehalt)),
    darfAuszahlen: buchbar && beendet && bewegungsarten.includes("auszahlung"),
  };
}

function AbrechnungAktionen({
  details,
  rechte,
  beendet,
  onBuchen,
  onEinbehalt,
}: KarteProps & { beendet: boolean; onBuchen: (vorgabe: KautionBuchungVorgabe) => void; onEinbehalt: () => void }) {
  const { darfAbziehen, darfEinbehalten, darfAuszahlen } = abrechnungAktionen({ details, rechte }, beendet, useKautionFlag());
  if (!darfAbziehen && !darfEinbehalten && !darfAuszahlen) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {darfAbziehen && <KartenKnopf onClick={() => onBuchen({ art: "abzug" })}>Abzug erfassen</KartenKnopf>}
      {darfEinbehalten && <KartenKnopf onClick={onEinbehalt}>{details.einbehalt ? "Einbehalt ändern" : "Einbehalt"}</KartenKnopf>}
      {darfAuszahlen && (
        <Button size="sm" className="ml-auto h-9 cursor-pointer rounded-full" onClick={() => onBuchen({ art: "auszahlung" })}>
          Auszahlung buchen
        </Button>
      )}
    </div>
  );
}

/** Was nach dem Auszug zurückgeht: eingezahlt, Zinsen, Abzüge und der Rest. Vor dem Auszug nur als Zwischenstand. */
export function AbrechnungKarte({
  details,
  rechte,
  heute,
  onBuchen,
  onEinbehalt,
  onPdf,
}: KarteProps & { heute: string; onBuchen: (vorgabe: KautionBuchungVorgabe) => void; onEinbehalt: () => void; onPdf: () => void }) {
  const { funktionen } = useKautionFlag();
  const { konto, mietende, frist, einbehalt } = details;
  const beendet = mietende !== null && mietende <= heute;
  const hatGuthaben = konto.kontostand > 0;
  const zinsen = funktionen.zinsen && details.zins_aufgelaufen?.moeglich === true ? details.zins_aufgelaufen : null;
  return (
    <DetailKarte
      titel={beendet ? "Abrechnung nach Auszug" : "Abrechnung"}
      icon={<ReceiptText aria-hidden="true" />}
      aktion={funktionen.abrechnung && <KartenKnopf icon={<FileText aria-hidden="true" />} onClick={onPdf}>Als PDF</KartenKnopf>}
    >
      {beendet && funktionen.fristen && hatGuthaben && frist && <KautionFristBadge stufe={frist.stufe} ausfuehrlich />}
      {!beendet && (
        <p className={LEER_CLASS}>{mietende ? `Das Mietverhältnis endet am ${formatDatum(mietende)}.` : "Das Mietverhältnis läuft noch."}</p>
      )}
      <AbrechnungPosten details={details} />
      {zinsen && zinsen.betrag > 0 && (
        <Hinweis>
          {formatBetrag(zinsen.betrag)} Zinsen bis {formatDatum(endeEinschliessendSicher(zinsen.bis))} sind noch nicht gutgeschrieben und hier nicht enthalten.
        </Hinweis>
      )}
      {einbehalt && (
        <p className="text-sm">
          <span className="font-medium">Einbehalt seit {formatDatum(einbehalt.seit)}:</span> <span className="break-words">{einbehalt.grund}</span>
        </p>
      )}
      <AbrechnungAktionen details={details} rechte={rechte} beendet={beendet} onBuchen={onBuchen} onEinbehalt={onEinbehalt} />
    </DetailKarte>
  );
}

function BuchungKurz({ bewegung, rateNr, mitBeleg }: { bewegung: KautionBewegung; rateNr: number | null; mitBeleg: boolean }) {
  const Icon = BUCHUNG_ICONS[bewegung.bewegungsart];
  const storniert = bewegung.storniert_am !== null;
  const titel = [
    KAUTION_BEWEGUNGSART_LABELS[bewegung.bewegungsart],
    bewegung.kategorie && KAUTION_ABZUG_KATEGORIE_LABELS[bewegung.kategorie],
    rateNr !== null && `Rate ${rateNr}`,
  ].filter(Boolean).join(", ");
  return (
    <>
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="flex min-w-0 grow flex-col">
        <span className={cn("truncate font-medium", storniert && "text-muted-foreground line-through")}>{titel}</span>
        <span className="truncate text-xs tabular-nums text-muted-foreground">
          {formatDatum(bewegung.wertstellung)}
          {storniert && " · storniert"}
          {bewegung.bewegungsart === "zinsgutschrift" && bewegung.zinszeitraum_von &&
            ` · für ${formatDatum(bewegung.zinszeitraum_von)} bis ${formatDatum(endeEinschliessendSicher(bewegung.zinszeitraum_bis))}`}
        </span>
      </span>
      {mitBeleg && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-label="mit Beleg" />}
      <span className="flex shrink-0 flex-col text-right tabular-nums">
        <span className={cn("font-semibold", storniert && "font-normal text-muted-foreground line-through")}>
          {bewegung.vorzeichen === 1 ? "+" : "−"}
          {formatBetrag(bewegung.betrag)}
        </span>
        {bewegung.saldo_nach_buchung !== null && (
          <span className="text-xs text-muted-foreground">
            <span className="sr-only">Kontostand danach </span>
            {formatBetrag(bewegung.saldo_nach_buchung)}
          </span>
        )}
      </span>
    </>
  );
}

function BuchungZeile({
  bewegung,
  rateNr,
  darfStornieren,
  darfBeleg,
  mitBelegen,
  onStornieren,
  onBeleg,
  onFehler,
}: {
  bewegung: KautionBewegung;
  rateNr: number | null;
  darfStornieren: boolean;
  darfBeleg: boolean;
  mitBelegen: boolean;
  onStornieren: () => void;
  onBeleg: () => void;
  onFehler: (fehler: KautionActionError) => boolean;
}) {
  const [offen, setOffen] = useState(false);
  const detailId = useId();
  const storniert = bewegung.storniert_am !== null;
  const belegId = mitBelegen ? bewegung.dokument_id : null;
  const aktionen = [
    belegId && <KartenKnopf key="oeffnen" icon={<Paperclip aria-hidden="true" />} onClick={() => void oeffneKautionBeleg(belegId, onFehler)}>Beleg öffnen</KartenKnopf>,
    darfBeleg && !storniert && !belegId && <KartenKnopf key="beleg" icon={<Paperclip aria-hidden="true" />} onClick={onBeleg}>Beleg hinzufügen</KartenKnopf>,
    darfStornieren && !storniert && (
      <KartenKnopf key="storno" onClick={onStornieren}>
        Stornieren<span className="sr-only">: {bewegungBeschreibung(bewegung)}</span>
      </KartenKnopf>
    ),
  ].filter(Boolean);
  const mitDetails = hatDetails(bewegung);
  const zeile = <BuchungKurz bewegung={bewegung} rateNr={rateNr} mitBeleg={Boolean(belegId)} />;
  return (
    <li>
      {mitDetails || aktionen.length > 0 ? (
        <button
          type="button"
          aria-expanded={offen}
          aria-controls={detailId}
          onClick={() => setOffen((o) => !o)}
          className="-mx-3.5 flex w-[calc(100%+1.75rem)] cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
        >
          {zeile}
          <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", offen && "rotate-180")} aria-hidden="true" />
        </button>
      ) : (
        <div className="flex items-center gap-3 py-2.5 text-sm">{zeile}</div>
      )}
      {offen && (
        <div id={detailId} className="flex flex-col gap-3 pb-3.5 pl-7">
          {mitDetails && <KautionBewegungDetails bewegung={bewegung} />}
          {aktionen.length > 0 && <div className="flex flex-wrap gap-2">{aktionen}</div>}
        </div>
      )}
    </li>
  );
}

/** Alle Buchungen, neueste oben. Stornierte bleiben durchgestrichen stehen; ein Klick zeigt Grund, Beleg und Storno. */
export function KontoauszugKarte({
  details,
  rechte,
  onBuchen,
  onStornieren,
  onBeleg,
  onFehler,
}: KarteProps & {
  onBuchen: () => void;
  onStornieren: (bewegung: KautionBewegung) => void;
  onBeleg: (bewegungId: string) => void;
  onFehler: (fehler: KautionActionError) => boolean;
}) {
  const { funktionen } = useKautionFlag();
  const buchungen = [...details.kontoauszug].reverse();
  const rateNr = (id: string | null | undefined) => details.raten?.find((r) => r.rate_id === id)?.rate_nr ?? null;
  return (
    <DetailKarte
      titel={buchungen.length > 0 ? `Kontoauszug (${buchungen.length})` : "Kontoauszug"}
      icon={<History aria-hidden="true" />}
      aktion={rechte.erstellen && <PlusKnopf label="Einzahlung erfassen" onClick={onBuchen} />}
    >
      {buchungen.length > 0 ? (
        <ol className={cn(ZEILEN_CLASS, "overflow-hidden")} aria-label="Buchungen, neueste zuerst">
          {buchungen.map((b) => (
            <BuchungZeile
              key={b.id}
              bewegung={b}
              rateNr={rateNr(b.rate_id)}
              darfStornieren={rechte.loeschen}
              darfBeleg={rechte.bearbeiten && funktionen.dokumente}
              mitBelegen={funktionen.dokumente}
              onStornieren={() => onStornieren(b)}
              onBeleg={() => onBeleg(b.id)}
              onFehler={onFehler}
            />
          ))}
        </ol>
      ) : (
        <p className={LEER_CLASS}>Es ist noch nichts gebucht.</p>
      )}
    </DetailKarte>
  );
}

export function RatenKarte({ details, rechte, onZahlung, onBearbeiten }: KarteProps & { onZahlung: (rate: KautionRate) => void; onBearbeiten: () => void }) {
  const raten = details.raten ?? [];
  return (
    <DetailKarte
      titel={raten.length > 0 ? `Raten (${raten.length})` : "Raten"}
      icon={<ListChecks aria-hidden="true" />}
      aktion={
        rechte.bearbeiten &&
        (raten.length > 0 ? (
          <KartenKnopf icon={<Pencil aria-hidden="true" />} onClick={onBearbeiten}>Bearbeiten</KartenKnopf>
        ) : (
          <PlusKnopf label="Ratenplan anlegen" onClick={onBearbeiten} />
        ))
      }
    >
      {raten.length > 0 ? (
        <ol className={ZEILEN_CLASS}>
          {raten.map((r) => (
            <li key={r.rate_id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5 text-sm">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">
                  Rate {r.rate_nr}: <span className="tabular-nums">{formatBetrag(r.soll_betrag)}</span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  fällig am {formatDatum(r.faelligkeitsdatum)}
                  {r.gezahlt > 0 && r.offen > 0 && `, noch ${formatBetrag(r.offen)} offen`}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <KautionRateStatusBadge status={r.status} />
                {rechte.erstellen && r.offen > 0 && (
                  <KartenKnopf onClick={() => onZahlung(r)}>
                    Zahlung buchen<span className="sr-only">: Rate {r.rate_nr}</span>
                  </KartenKnopf>
                )}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className={LEER_CLASS}>Kein Ratenplan hinterlegt.</p>
      )}
    </DetailKarte>
  );
}

export function ZinsenKarte({ details, rechte, onGutschreiben, onBearbeiten }: KarteProps & { onGutschreiben: (vorgabe: KautionBuchungVorgabe) => void; onBearbeiten: () => void }) {
  const { bewegungsarten } = useKautionFlag();
  const staffel = [...(details.zinsstaffel ?? [])].reverse();
  const offen = details.zins_aufgelaufen ?? null;
  const gutschreibbar = offen?.moeglich === true && offen.betrag > 0 && rechte.erstellen && bewegungsarten.includes("zinsgutschrift");
  return (
    <DetailKarte
      titel="Zinsen"
      icon={<Percent aria-hidden="true" />}
      aktion={
        rechte.bearbeiten &&
        (staffel.length > 0 ? (
          <KartenKnopf icon={<Pencil aria-hidden="true" />} onClick={onBearbeiten}>Zinssätze</KartenKnopf>
        ) : (
          <PlusKnopf label="Zinssatz hinterlegen" onClick={onBearbeiten} />
        ))
      }
    >
      {staffel.length > 0 ? (
        <dl className={cn(ZEILEN_CLASS, "py-1")}>
          {staffel.map((s) => (
            <DatenZeile key={s.id} label={`ab ${formatDatum(s.gueltig_ab)}`}>
              {s.zinssatz_prozent.toLocaleString("de-DE", { maximumFractionDigits: 4 })} %
            </DatenZeile>
          ))}
        </dl>
      ) : (
        <p className={LEER_CLASS}>Kein Zinssatz hinterlegt.</p>
      )}
      {offen?.moeglich === true && offen.betrag > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            <span className="font-semibold tabular-nums text-foreground">{formatBetrag(offen.betrag)}</span> seit {formatDatum(offen.von)}, noch nicht gutgeschrieben
          </span>
          {gutschreibbar && <KartenKnopf onClick={() => onGutschreiben({ art: "zinsgutschrift", von: offen.von, bis: offen.bis })}>Gutschreiben</KartenKnopf>}
        </div>
      )}
      {offen?.moeglich === false && staffel.length > 0 && (
        <Hinweis>
          {offen.grund === "KEIN_ZINSSATZ"
            ? `Ab ${formatDatum(offen.erster_tag_ohne_satz)} fehlt ein Zinssatz, deshalb gibt es keinen Vorschlag.`
            : `Der Zeitraum seit ${formatDatum(offen.von)} ist zu lang für einen Vorschlag. Buchen Sie zuerst Zinsen für frühere Zeiträume.`}
        </Hinweis>
      )}
    </DetailKarte>
  );
}

export function BelegeKarte({
  details,
  rechte,
  onHinzufuegen,
  onLoesen,
  onFehler,
}: KarteProps & { onHinzufuegen: () => void; onLoesen: (beleg: KautionBeleg) => void; onFehler: (fehler: KautionActionError) => boolean }) {
  const belege = details.belege ?? [];
  const bewegungen = new Map(details.kontoauszug.map((b) => [b.id, b]));
  const buchbar = details.kontoauszug.some((b) => b.storniert_am === null);
  return (
    <DetailKarte
      titel={belege.length > 0 ? `Belege (${belege.length})` : "Belege"}
      icon={<Paperclip aria-hidden="true" />}
      aktion={rechte.bearbeiten && buchbar && <PlusKnopf label="Beleg hinzufügen" onClick={onHinzufuegen} />}
    >
      {belege.length > 0 ? (
        <ul className={ZEILEN_CLASS}>
          {belege.map((b) => {
            const bewegung = bewegungen.get(b.bewegung_id);
            const name = anzeigeNameAusDateiname(b.dateiname);
            return (
              <li key={`${b.bewegung_id}-${b.dokument_id}`} className="flex items-center gap-1 text-sm">
                <button
                  type="button"
                  onClick={() => void oeffneKautionBeleg(b.dokument_id, onFehler)}
                  className="group flex min-w-0 grow cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium group-hover:underline">{name}</span>
                    <span className="truncate text-xs text-muted-foreground">{bewegung ? bewegungBeschreibung(bewegung) : "ohne Buchung"}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
                {rechte.bearbeiten && (
                  <Button variant="ghost" size="icon" className="size-8 shrink-0 cursor-pointer rounded-full text-muted-foreground" aria-label={`${name} von der Buchung lösen`} title="Von der Buchung lösen" onClick={() => onLoesen(b)}>
                    <Unlink className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={LEER_CLASS}>{buchbar ? "Noch kein Beleg hinterlegt." : "Belege gehören zu einer Buchung, gebucht ist noch nichts."}</p>
      )}
    </DetailKarte>
  );
}

export function VereinbarungKarte({ details, rechte, onBearbeiten, onEntfernen }: KarteProps & { onBearbeiten: () => void; onEntfernen: () => void }) {
  const { funktionen } = useKautionFlag();
  const { kaution, konto, warnungen } = details;
  const mitKonto = kautionHatKonto(kaution.kautionsart);
  // Nur ohne jede Buchung, auch ohne stornierte; sonst sperrt die Datenbank
  const entfernbar = rechte.loeschen && konto.anzahl_aktiv + konto.anzahl_storniert === 0;
  return (
    <DetailKarte
      titel="Vereinbarung"
      icon={<ScrollText aria-hidden="true" />}
      aktion={rechte.bearbeiten && <KartenKnopf icon={<Pencil aria-hidden="true" />} onClick={onBearbeiten}>Bearbeiten</KartenKnopf>}
    >
      <dl className={cn(ZEILEN_CLASS, "py-1")}>
        <DatenZeile label="Art">{KAUTION_ART_LABELS[kaution.kautionsart]}</DatenZeile>
        <DatenZeile label="Vereinbart">{formatBetrag(kaution.soll_betrag)}</DatenZeile>
        <DatenZeile label="Miete bei Vertragsschluss">
          {kaution.miete_bei_vertragsschluss === null ? "nicht angegeben" : formatBetrag(kaution.miete_bei_vertragsschluss)}
        </DatenZeile>
        {mitKonto && (
          <>
            <DatenZeile label="IBAN">{kaution.iban ? formatiereIban(kaution.iban) : "nicht angegeben"}</DatenZeile>
            <DatenZeile label="Bank">{kaution.bank ?? "nicht angegeben"}</DatenZeile>
            <DatenZeile label="Kontoinhaber">{kaution.kontoinhaber ?? "nicht angegeben"}</DatenZeile>
            <DatenZeile label="Getrennt angelegt">{GETRENNT_WAHL_LABELS[wertZuGetrenntWahl(kaution.getrennt_angelegt)]}</DatenZeile>
            {funktionen.zinsen && <DatenZeile label="Zinsmethode">{KAUTION_ZINSMETHODE_LABELS[kaution.zinsmethode ?? KAUTION_ZINSMETHODE_STANDARD]}</DatenZeile>}
          </>
        )}
      </dl>
      {kaution.interne_notiz && <p className="text-sm break-words whitespace-pre-wrap">{kaution.interne_notiz}</p>}
      {mitKonto && warnungen.getrennt_nicht_bestaetigt && (
        <p role="note" className="flex items-start gap-2 text-xs text-muted-foreground">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>{GETRENNT_HINWEIS_TEXT}</span>
        </p>
      )}
      {entfernbar && (
        <Button variant="ghost" size="sm" className="w-fit cursor-pointer rounded-full text-destructive hover:text-destructive" onClick={onEntfernen}>
          Kaution entfernen
        </Button>
      )}
    </DetailKarte>
  );
}
