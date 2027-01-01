"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { getMietverhaeltnisUebersichtAction, mietverhaeltnisAnlegenAction } from "@/app/mietverhaeltnis-actions";
import { FEHLER_BETRAG, FEHLER_DATUM, istGueltigesDatum, parseBetragEingabe } from "@/components/tenants/mietverhaeltnis/miete-format";
import { MieterhoehungForm } from "@/components/tenants/mietverhaeltnis/mieterhoehung-form";
import { VertragsdatenForm } from "@/components/tenants/mietverhaeltnis/vertragsdaten-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { toast } from "@/hooks/use-toast";
import type { HausDetailMieter } from "@/lib/server/haus-detail";
import type { MietverhaeltnisUebersicht } from "@/types/Mietverhaeltnis";
import { datum } from "./format";
import { mieterZuordnen, SYSTEMFEHLER } from "./mieter-zuordnen";
import { vertragPfad } from "./pfade";

const meldeFehler = (description: string) => toast({ title: "Fehler", description, variant: "destructive" });
const alsIso = (wert: Date | undefined) => (wert ? format(wert, "yyyy-MM-dd") : "");

/** Früheste zuerst, ohne Einzugsdatum zuletzt: über die erste Person läuft der Vertrag ab seinem Beginn. */
const nachEinzug = (mieter: readonly HausDetailMieter[]) => [...mieter].sort((a, b) => (a.einzug ?? "9999").localeCompare(b.einzug ?? "9999"));

function Feld({ id, label, fehler, children }: { id: string; label: string; fehler?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {fehler && (
        <p id={`${id}-fehler`} className="text-xs text-destructive">
          {fehler}
        </p>
      )}
    </div>
  );
}

type NeuFehler = Partial<Record<"mieter" | "beginn" | "befristetBis" | "miete", string>>;

/** Legt den Vertrag einer Wohnung an: für alle gewählten Mieter zusammen, mit Beginn, optionaler Befristung und Kaltmiete. */
export function NeuerMietvertragDialog({
  hausId,
  wohnung,
  mieter,
  onClose,
}: {
  hausId: string;
  wohnung: { id: string; name: string; miete: number };
  /** Mieter der Wohnung, die noch keinen Vertrag haben (mindestens einer). */
  mieter: readonly HausDetailMieter[];
  onClose: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<string>>(() => new Set(mieter.map((m) => m.id)));
  const [beginn, setBeginn] = useState(() => nachEinzug(mieter)[0]?.einzug ?? "");
  const [befristetBis, setBefristetBis] = useState("");
  const [miete, setMiete] = useState(wohnung.miete > 0 ? String(wohnung.miete) : "");
  const [fehler, setFehler] = useState<NeuFehler>({});
  const [speichert, setSpeichert] = useState(false);

  const waehle = (mieterId: string, an: boolean) =>
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      if (an) neu.add(mieterId);
      else neu.delete(mieterId);
      return neu;
    });

  const anlegen = async () => {
    if (speichert) return;
    const [erster, ...weitere] = nachEinzug(mieter.filter((m) => gewaehlt.has(m.id)));
    const betrag = miete.trim() === "" ? null : parseBetragEingabe(miete);
    const neu: NeuFehler = {};
    if (!erster) neu.mieter = "Wähle mindestens eine Person aus.";
    if (!istGueltigesDatum(beginn)) neu.beginn = FEHLER_DATUM;
    if (befristetBis && befristetBis < beginn) neu.befristetBis = "Das Ende liegt vor dem Beginn.";
    if (miete.trim() !== "" && betrag === null) neu.miete = FEHLER_BETRAG;
    setFehler(neu);
    if (Object.keys(neu).length > 0) return;

    setSpeichert(true);
    try {
      const ergebnis = await mietverhaeltnisAnlegenAction({ mieterId: erster.id, vertragsbeginn: beginn, befristetBis: befristetBis || null, miete: betrag });
      if (!ergebnis.success) {
        meldeFehler(ergebnis.error.message);
        return;
      }
      const vertragId = ergebnis.data.mietverhaeltnisId;
      const offen = await mieterZuordnen({ id: vertragId, beginn }, weitere);
      if (offen.length > 0) {
        meldeFehler(`Der Vertrag ist angelegt, aber nicht alle Mieter sind zugeordnet. ${offen.join(" ")} Du kannst sie im Vertrag ergänzen.`);
      } else {
        toast({ title: "Erfolg", description: "Der Mietvertrag wurde angelegt.", variant: "success" });
      }
      onClose();
      router.push(vertragPfad(hausId, wohnung.id, vertragId), { scroll: false });
      router.refresh();
    } catch {
      meldeFehler(SYSTEMFEHLER);
    } finally {
      setSpeichert(false);
    }
  };

  const aria = (feld: keyof NeuFehler) =>
    fehler[feld] ? { "aria-invalid": true as const, "aria-describedby": `${id}-${feld}-fehler` } : {};

  return (
    <Dialog open onOpenChange={(offen) => !offen && !speichert && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Neuer Mietvertrag</DialogTitle>
          <DialogDescription>{wohnung.name}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void anlegen();
          }}
        >
          <fieldset className="flex flex-col gap-2" disabled={speichert} {...aria("mieter")}>
            <legend className="mb-2 text-sm font-medium">Mieter</legend>
            <ul className="flex flex-col divide-y divide-border-subtle rounded-2xl bg-surface-outer px-3.5">
              {mieter.map((m) => (
                <li key={m.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
                    <Checkbox
                      checked={gewaehlt.has(m.id)}
                      onCheckedChange={(an) => waehle(m.id, an === true)}
                    />
                    <span className="min-w-0 grow truncate font-medium">{m.name}</span>
                    {m.einzug && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">Einzug {datum(m.einzug)}</span>}
                  </label>
                </li>
              ))}
            </ul>
            {fehler.mieter && (
              <p id={`${id}-mieter-fehler`} className="text-xs text-destructive">
                {fehler.mieter}
              </p>
            )}
          </fieldset>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Feld id={`${id}-beginn`} label="Beginn" fehler={fehler.beginn}>
              <DatePicker id={`${id}-beginn`} value={beginn} onChange={(d) => setBeginn(alsIso(d))} placeholder="TT.MM.JJJJ" disabled={speichert} {...aria("beginn")} />
            </Feld>
            <Feld id={`${id}-befristetBis`} label="Befristet bis (optional)" fehler={fehler.befristetBis}>
              <DatePicker
                id={`${id}-befristetBis`}
                value={befristetBis}
                onChange={(d) => setBefristetBis(alsIso(d))}
                placeholder="unbefristet"
                disabled={speichert}
                {...aria("befristetBis")}
              />
            </Feld>
            <Feld id={`${id}-miete`} label="Kaltmiete pro Monat (€)" fehler={fehler.miete}>
              <NumberInput id={`${id}-miete`} value={miete} onChange={(e) => setMiete(e.target.value)} placeholder="Miete der Wohnung" disabled={speichert} {...aria("miete")} />
            </Feld>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={speichert}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={speichert}>
              {speichert && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
              Vertrag anlegen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Neue Miete ab einem Datum, als Eintrag der Miethistorie. */
export function MieteAendernDialog({ mieterId, onClose }: { mieterId: string; onClose: () => void }) {
  const router = useRouter();
  return (
    <Dialog open onOpenChange={(offen) => !offen && onClose()}>
      <DialogContent size="md" className="[--label-spalte:10rem]">
        <DialogHeader>
          <DialogTitle>Miete ändern</DialogTitle>
          <DialogDescription>Die bisherige Miete bleibt im Verlauf des Vertrags stehen.</DialogDescription>
        </DialogHeader>
        <MieterhoehungForm
          mieterId={mieterId}
          onErfasst={() => {
            onClose();
            router.refresh();
          }}
          onAbbrechen={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Laufzeit, Kündigung, Vertragsfläche und Notiz; lädt die Vertragsdaten frisch, damit nichts Veraltetes gespeichert wird. */
export function VertragsdatenDialog({ mieterId, onClose }: { mieterId: string; onClose: () => void }) {
  const router = useRouter();
  const [daten, setDaten] = useState<MietverhaeltnisUebersicht | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [geaendert, setGeaendert] = useState(false);

  useEffect(() => {
    let abgebrochen = false;
    getMietverhaeltnisUebersichtAction(mieterId)
      .then((ergebnis) => {
        if (abgebrochen) return;
        if (!ergebnis.success) setFehler(ergebnis.error.message);
        else setDaten(ergebnis.data);
      })
      .catch(() => {
        if (!abgebrochen) setFehler(SYSTEMFEHLER);
      });
    return () => {
      abgebrochen = true;
    };
  }, [mieterId]);

  return (
    // Mit Eingaben schließen nur „Verwerfen“, „Speichern“ oder das Kreuz, nicht ein Klick daneben
    <Dialog open onOpenChange={(offen) => !offen && onClose()}>
      <DialogContent size="lg" className="[--label-spalte:11rem]" onInteractOutside={(e) => geaendert && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Laufzeit und Kündigung</DialogTitle>
          <DialogDescription>Alle Angaben sind optional. Die App berechnet keine Fristen.</DialogDescription>
        </DialogHeader>
        {fehler ? (
          <p role="alert" className="text-sm text-muted-foreground">
            {fehler}
          </p>
        ) : daten?.mietverhaeltnis ? (
          <VertragsdatenForm
            mieterId={mieterId}
            mietverhaeltnis={daten.mietverhaeltnis}
            flaechen={daten.flaechen}
            onGeaendert={setGeaendert}
            onGespeichert={() => {
              onClose();
              router.refresh();
            }}
          />
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Vertragsdaten werden geladen …
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
