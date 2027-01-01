"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, FileText, Home, Plus } from "lucide-react";
import { KautionAbrechnungBerechnung } from "@/components/kaution/kaution-abrechnung-tab";
import { KautionEinbehalt } from "@/components/kaution/kaution-abrechnung-einbehalt";
import { KautionBelegUpload } from "@/components/kaution/kaution-beleg-upload";
import type { KautionBuchungVorgabe } from "@/components/kaution/kaution-buchung-form";
import { KautionBelegLoesenDialog } from "@/components/kaution/kaution-dokumente-tab";
import { BUCHUNG_ICONS, bewegungBeschreibung } from "@/components/kaution/kaution-format";
import { KautionRatenForm } from "@/components/kaution/kaution-raten-form";
import { KautionStornoDialog } from "@/components/kaution/kaution-storno-dialog";
import { KautionEntfernenDialog } from "@/components/kaution/kaution-uebersicht-tab";
import { KautionVereinbarungForm } from "@/components/kaution/kaution-vereinbarung-form";
import { KautionZinsstaffelForm } from "@/components/kaution/kaution-zinsstaffel-form";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useFeatureFlagRedirect } from "@/hooks/use-feature-flag-redirect";
import { useHydrated } from "@/hooks/use-hydrated";
import { useKautionFlag } from "@/hooks/use-kaution-flag";
import { useMietverhaeltnisSichtbar } from "@/hooks/use-mietverhaeltnis-flag";
import type { HausKaution } from "@/lib/haus-kautionen";
import { KAUTION_ART_LABELS, KAUTION_BUCHUNG_TITEL, kautionHatKonto } from "@/lib/kautionen-constants";
import { KAUTION_FLAG_KEY } from "@/lib/kautionen-flag";
import { cn } from "@/lib/utils";
import type { KautionBeleg, KautionBewegung, KautionBewegungsArt, KautionDetails, KautionRechte } from "@/types/Kaution";
import { datum } from "./format";
import { bereichPfad } from "./haus-bereiche";
import { KautionBuchungDialog, KautionFormDialog, useKautionFehler } from "./kaution-dialoge";
import { AbrechnungKarte, BelegeKarte, KontoauszugKarte, KontostandKarte, RatenKarte, VereinbarungKarte, ZinsenKarte } from "./kaution-karten";
import { hausPfad, vertragPfad, wohnungPfad } from "./pfade";

type OffenerDialog =
  | { art: "buchung"; buchung: KautionBewegungsArt; vorgabe?: KautionBuchungVorgabe }
  | { art: "storno"; bewegung: KautionBewegung }
  | { art: "beleg"; bewegungId?: string }
  | { art: "belegLoesen"; beleg: KautionBeleg }
  | { art: "pdf" | "einbehalt" | "raten" | "zinsen" | "vereinbarung" | "entfernen" };

interface Kontext {
  eintrag: HausKaution;
  details: KautionDetails;
  rechte: KautionRechte;
}

/** Der gerade offene Dialog. Die Formulare sind dieselben wie im Kautionsdialog der Mieterseite. */
function Dialoge({
  dialog,
  eintrag,
  details,
  rechte,
  onDialog,
  onGeaendert,
  onEntfernt,
}: Kontext & { dialog: OffenerDialog; onDialog: (dialog: OffenerDialog | null) => void; onGeaendert: () => void; onEntfernt: () => void }) {
  const schliessen = useCallback(() => onDialog(null), [onDialog]);
  const onFehler = useKautionFehler(schliessen);
  const { kaution } = details;
  const beschreibung = `Kaution von ${eintrag.mieterName}`;

  switch (dialog.art) {
    case "buchung":
      return (
        <KautionBuchungDialog
          kaution={{ ...eintrag, kontostand: details.konto.kontostand }}
          art={dialog.buchung}
          vorgabe={dialog.vorgabe}
          onClose={schliessen}
          onGebucht={onGeaendert}
        />
      );
    case "storno":
      return <KautionStornoDialog tenantId={eintrag.mieterId} bewegung={dialog.bewegung} onOpenChange={(offen) => !offen && schliessen()} onStorniert={onGeaendert} onFehler={onFehler} />;
    case "belegLoesen":
      return <KautionBelegLoesenDialog beleg={dialog.beleg} onClose={schliessen} onGeloest={onGeaendert} onFehler={onFehler} />;
    case "entfernen":
      return (
        <KautionEntfernenDialog open onOpenChange={(offen) => !offen && schliessen()} tenantId={eintrag.mieterId} kautionId={kaution.id} onEntfernt={onEntfernt} onFehler={onFehler} />
      );
    case "beleg":
      return (
        <KautionFormDialog titel="Beleg hinzufügen" beschreibung={beschreibung} onClose={schliessen}>
          {() => (
            <KautionBelegUpload
              auswahl={details.kontoauszug.filter((b) => b.storniert_am === null).map((b) => ({ bewegungId: b.id, label: bewegungBeschreibung(b) }))}
              vorgabeBewegungId={dialog.bewegungId}
              onHochgeladen={onGeaendert}
              onFehler={onFehler}
              onAbbrechen={schliessen}
              eingebettet
            />
          )}
        </KautionFormDialog>
      );
    case "pdf":
      return (
        <KautionFormDialog titel="Abrechnung als PDF" beschreibung={beschreibung} onClose={schliessen}>
          {() => (
            <KautionAbrechnungBerechnung
              tenantId={eintrag.mieterId}
              details={details}
              rechte={rechte}
              onFehler={onFehler}
              onBuchungErfassen={(vorgabe) => onDialog({ art: "buchung", buchung: vorgabe.art, vorgabe })}
              nummeriert={false}
            />
          )}
        </KautionFormDialog>
      );
    case "einbehalt":
      return (
        <KautionFormDialog titel="Einbehalt" beschreibung={beschreibung} onClose={schliessen}>
          {({ meldeEingaben }) => <KautionEinbehalt details={details} rechte={rechte} onGeaendert={onGeaendert} onFehler={onFehler} onEinbehaltDirtyChange={meldeEingaben} />}
        </KautionFormDialog>
      );
    case "raten":
      return (
        <KautionFormDialog titel="Ratenplan" beschreibung={beschreibung} onClose={schliessen}>
          {({ meldeEingaben }) => (
            <KautionRatenForm kautionId={kaution.id} sollBetrag={kaution.soll_betrag} raten={details.raten ?? []} onGespeichert={onGeaendert} onFehler={onFehler} onDirtyChange={meldeEingaben} />
          )}
        </KautionFormDialog>
      );
    case "zinsen":
      return (
        <KautionFormDialog titel="Zinssätze" beschreibung={beschreibung} onClose={schliessen}>
          {({ meldeEingaben }) => (
            <KautionZinsstaffelForm kautionId={kaution.id} staffel={details.zinsstaffel ?? []} darfBearbeiten={rechte.bearbeiten} onGespeichert={onGeaendert} onFehler={onFehler} onDirtyChange={meldeEingaben} />
          )}
        </KautionFormDialog>
      );
    case "vereinbarung":
      return (
        <KautionFormDialog titel="Vereinbarung bearbeiten" beschreibung={beschreibung} onClose={schliessen}>
          {({ verlassen, meldeEingaben }) => (
            <KautionVereinbarungForm
              tenantId={eintrag.mieterId}
              kaution={kaution}
              darfBearbeiten={rechte.bearbeiten}
              // Solange nichts gebucht oder geplant ist; danach lehnt die Datenbank einen Wechsel der Art ab
              artAenderbar={details.kontoauszug.length === 0 && !details.raten?.length && !details.zinsstaffel?.length}
              onGespeichert={onGeaendert}
              onFehler={onFehler}
              onAbbrechen={verlassen}
              onDirtyChange={meldeEingaben}
            />
          )}
        </KautionFormDialog>
      );
  }
}

function BuchungMenue({ arten, onWahl }: { arten: readonly KautionBewegungsArt[]; onWahl: (art: KautionBewegungsArt) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="h-8 cursor-pointer gap-1.5 rounded-full">
          <Plus className="size-4" aria-hidden="true" />
          <span className="max-sm:sr-only">Buchung erfassen</span>
          <ChevronDown className="size-3.5 max-sm:hidden" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {arten.map((art) => {
          const Icon = BUCHUNG_ICONS[art];
          return (
            <DropdownMenuItem key={art} onSelect={() => onWahl(art)}>
              <Icon className="mr-2 size-4" aria-hidden="true" />
              {KAUTION_BUCHUNG_TITEL[art]}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Kopf({ hausId, eintrag, details, heute }: { hausId: string; eintrag: HausKaution; details: KautionDetails; heute: string }) {
  const vertragSichtbar = useMietverhaeltnisSichtbar(true);
  const { mietende } = details;
  const ende = mietende && (mietende > heute ? `Mietende am ${datum(mietende)}` : `${eintrag.istAktuell ? "ausgezogen" : "Mietende"} am ${datum(mietende)}`);
  const { wohnung, mietverhaeltnisId } = eintrag;
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-1 pt-1">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-xl font-semibold tracking-tight break-words">Kaution von {eintrag.mieterName}</h2>
        <p className="text-sm tabular-nums text-muted-foreground">
          {[wohnung?.name, KAUTION_ART_LABELS[details.kaution.kautionsart], ende].filter(Boolean).join(" · ")}
        </p>
      </div>
      {wohnung && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full" asChild>
            <Link href={wohnungPfad(hausId, wohnung.id)} scroll={false}>
              <Home className="size-4" aria-hidden="true" />
              Zur Wohnung
            </Link>
          </Button>
          {mietverhaeltnisId && vertragSichtbar && (
            <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full" asChild>
              <Link href={vertragPfad(hausId, wohnung.id, mietverhaeltnisId)} scroll={false}>
                <FileText className="size-4" aria-hidden="true" />
                Zum Mietvertrag
              </Link>
            </Button>
          )}
        </div>
      )}
    </header>
  );
}

/** Karten, die es nur mit einem Konto gibt: Kontoauszug und je Funktion Raten, Zinsen und Belege. */
function KontoKarten({
  details,
  rechte,
  onDialog,
  onBuchen,
}: Omit<Kontext, "eintrag"> & { onDialog: (dialog: OffenerDialog) => void; onBuchen: (vorgabe: KautionBuchungVorgabe) => void }) {
  const { funktionen } = useKautionFlag();
  const nichtsZuSchliessen = useCallback(() => {}, []);
  const onFehler = useKautionFehler(nichtsZuSchliessen);
  return (
    <>
      <KontoauszugKarte
        details={details}
        rechte={rechte}
        onBuchen={() => onDialog({ art: "buchung", buchung: "einzahlung" })}
        onStornieren={(bewegung) => onDialog({ art: "storno", bewegung })}
        onBeleg={(bewegungId) => onDialog({ art: "beleg", bewegungId })}
        onFehler={onFehler}
      />
      {funktionen.raten && (
        <RatenKarte
          details={details}
          rechte={rechte}
          onZahlung={(r) => onBuchen({ art: "einzahlung", rateId: r.rate_id, rateNr: r.rate_nr, betrag: r.offen })}
          onBearbeiten={() => onDialog({ art: "raten" })}
        />
      )}
      {funktionen.zinsen && <ZinsenKarte details={details} rechte={rechte} onGutschreiben={onBuchen} onBearbeiten={() => onDialog({ art: "zinsen" })} />}
      {funktionen.dokumente && (
        <BelegeKarte
          details={details}
          rechte={rechte}
          onHinzufuegen={() => onDialog({ art: "beleg" })}
          onLoesen={(beleg) => onDialog({ art: "belegLoesen", beleg })}
          onFehler={onFehler}
        />
      )}
    </>
  );
}

/** /haeuser/[id]/kautionen/[kautionId]: eine Kaution mit Kontostand, Abrechnung, Kontoauszug, Raten, Zinsen, Belegen und Vereinbarung. */
export function KautionSeite({ haus, eintrag, details, rechte, heute }: Kontext & { haus: { id: string; name: string }; heute: string }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<OffenerDialog | null>(null);
  const [laedt, startTransition] = useTransition();
  const { isAllowed } = useFeatureFlagRedirect(KAUTION_FLAG_KEY, hausPfad(haus.id));
  const hydriert = useHydrated();
  const { bewegungsarten, funktionen } = useKautionFlag();
  if (!isAllowed || !hydriert) return null;

  const mitKonto = kautionHatKonto(details.kaution.kautionsart);
  const arten = bewegungsarten.filter((art) => art !== "zinsgutschrift" || funktionen.zinsen);
  const buche = (vorgabe: KautionBuchungVorgabe) => setDialog({ art: "buchung", buchung: vorgabe.art, vorgabe });
  const geaendert = () => {
    setDialog(null);
    startTransition(() => router.refresh());
  };

  return (
    <>
      <ObjektePageBar
        breadcrumbs={[
          { label: "Objekte" },
          { label: "Häuser", href: "/haeuser" },
          { label: haus.name, href: hausPfad(haus.id) },
          { label: "Kautionen", href: bereichPfad(haus.id, "kautionen") },
          { label: "Kaution" },
        ]}
        actions={mitKonto && rechte.erstellen && <BuchungMenue arten={arten} onWahl={(buchung) => setDialog({ art: "buchung", buchung })} />}
      />

      <div className={cn("flex flex-col gap-4 p-4 transition-opacity sm:px-6 sm:pb-6", laedt && "opacity-60")} aria-busy={laedt}>
        <Kopf hausId={haus.id} eintrag={eintrag} details={details} heute={heute} />
        {/* Einspaltig lösen sich die Spalten auf, die Vereinbarung rückt ans Ende */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            <KontostandKarte details={details} />
            {mitKonto && (funktionen.abrechnung || details.mietende !== null) && (
              <AbrechnungKarte
                details={details}
                rechte={rechte}
                heute={heute}
                onBuchen={buche}
                onEinbehalt={() => setDialog({ art: "einbehalt" })}
                onPdf={() => setDialog({ art: "pdf" })}
              />
            )}
            <div className="max-lg:order-last">
              <VereinbarungKarte details={details} rechte={rechte} onBearbeiten={() => setDialog({ art: "vereinbarung" })} onEntfernen={() => setDialog({ art: "entfernen" })} />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            {mitKonto && <KontoKarten details={details} rechte={rechte} onDialog={setDialog} onBuchen={buche} />}
          </div>
        </div>
      </div>

      {dialog && (
        <Dialoge
          dialog={dialog}
          eintrag={eintrag}
          details={details}
          rechte={rechte}
          onDialog={setDialog}
          onGeaendert={geaendert}
          onEntfernt={() => router.replace(bereichPfad(haus.id, "kautionen"), { scroll: false })}
        />
      )}
    </>
  );
}
