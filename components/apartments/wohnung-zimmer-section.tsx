"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { format } from "date-fns";
import { Calendar, DoorOpen, Loader2, Maximize2, Pencil, Tag, Trash2, Users } from "lucide-react";
import {
  zimmerLoeschenAction,
  zimmerSpeichernAction,
  zimmerUebersichtLadenAction,
  zimmerVorschlagUebernehmenAction,
  zimmerZuordnenAction,
  zuordnungAendernAction,
  zuordnungEntfernenAction,
} from "@/app/zimmer-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CustomCombobox, type ComboboxOption } from "@/components/ui/custom-combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { toast } from "@/hooks/use-toast";
import { PropertyHeader } from "@/components/tenants/property-header";
import {
  FEHLER_DATUM,
  FEHLER_FLAECHE,
  formatDatum,
  heuteIso,
  istGueltigesDatum,
  parseFlaecheEingabe,
} from "@/components/tenants/mietverhaeltnis/miete-format";
import { DATUM, FEHLERTEXT, FELD, KARTE, UEBERSCHRIFT, ZEILE } from "@/components/tenants/mietverhaeltnis/stile";
import { berechneZimmerVorschlag, KEIN_VORSCHLAG_TEXTE } from "@/utils/zimmer-aufteilung";
import type { GemeinschaftsVerteilung, Zimmer, ZimmerTyp, ZimmerUebersicht, ZimmerVorschlag } from "@/types/Zimmer";

interface WohnungZimmerSectionProps {
  wohnungId: string;
}

type RoomFeld = "name" | "flaeche" | "typ";
type ZuordnungFeld = "mietverhaeltnis" | "ab" | "bis";

/** Open inline form: a room (new or changed) or an assignment (new for a room, or the period of an existing one). */
type Formular =
  | { art: "keins" }
  | { art: "zimmer"; zimmerId: string | null }
  | { art: "zuordnung"; zimmerId: string; zuordnungId: string | null };

/** What the confirmation dialog is about: accept a suggestion, or delete a room or an assignment for good. */
type Bestaetigung =
  | { art: "uebernehmen"; verteilung: GemeinschaftsVerteilung }
  | { art: "zimmerLoeschen"; zimmerId: string }
  | { art: "zuordnungEntfernen"; zuordnungId: string };

const TYP_OPTIONEN: ComboboxOption[] = [
  { value: "einzeln", label: "Einzeln (an ein Mietverhältnis vermietet)" },
  { value: "gemeinschaft", label: "Gemeinschaft (Küche, Bad, Flur)" },
];
const TYP_ANZEIGE: Record<ZimmerTyp, string> = { einzeln: "Einzeln", gemeinschaft: "Gemeinschaft" };

const VERTEILUNGEN: { wert: GemeinschaftsVerteilung; titel: string; beschreibung: string }[] = [
  { wert: "gleich", titel: "Gleichmäßig je Einzelzimmer", beschreibung: "Die Gemeinschaftsfläche wird zu gleichen Teilen auf die Einzelzimmer verteilt, auch auf leere." },
  { wert: "groesse", titel: "Nach Zimmergröße", beschreibung: "Die Gemeinschaftsfläche wird im Verhältnis der Einzelzimmerflächen verteilt." },
];

const FEHLER_NAME = "Bitte geben Sie einen Namen mit 1 bis 100 Zeichen an.";
const FEHLER_TYP = "Bitte wählen Sie den Typ des Zimmers aus.";
const FEHLER_VERTRAG = "Bitte wählen Sie ein Mietverhältnis aus.";
const FEHLER_ZEITRAUM = "Das Ende darf nicht vor dem Beginn liegen.";
const SYSTEMFEHLER = "Ein unerwarteter Fehler ist aufgetreten. Bitte versuchen Sie es später erneut.";

const zahlFormat = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatM2 = (wert: number) => `${zahlFormat.format(wert)} m²`;
const alsIso = (date: Date | undefined) => (date ? format(date, "yyyy-MM-dd") : "");
const hundertstel = (wert: number) => Math.round(wert * 100);

/**
 * Rooms of an apartment (GH-33) in the apartment dialog: master data of the rooms, assignment of single rooms to tenancies with a
 * period, and the suggested contract areas for both splits of the common area. The Abrechnung does not read rooms: accepting a
 * suggestion writes the areas to the tenancies (server side, all or nothing). Nothing is preselected: which split is allowed
 * depends on the contract (legal question, not assessed here). Only for an existing apartment.
 *
 * The section sits inside the form of the dialog: every button is `type="button"` and Enter in a field never submits the apartment form.
 */
export function WohnungZimmerSection({ wohnungId }: WohnungZimmerSectionProps) {
  const id = useId();
  const [daten, setDaten] = useState<ZimmerUebersicht | null>(null);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(true);
  const [aktionsFehler, setAktionsFehler] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [stichtag, setStichtag] = useState(() => heuteIso());

  const [formular, setFormular] = useState<Formular>({ art: "keins" });
  const [name, setName] = useState("");
  const [flaeche, setFlaeche] = useState("");
  const [typ, setTyp] = useState("");
  const [vertragId, setVertragId] = useState("");
  const [ab, setAb] = useState("");
  const [bis, setBis] = useState("");
  const [fehler, setFehler] = useState<Partial<Record<RoomFeld | ZuordnungFeld, string>>>({});
  const [bestaetigung, setBestaetigung] = useState<Bestaetigung | null>(null);

  // Only the answer of the latest request counts (apartment switched or reloaded meanwhile).
  const anfrageNr = useRef(0);
  // Counts apartment switches: a write that started for an earlier apartment must not touch the state of the current one.
  const wohnungsWechsel = useRef(0);

  const laden = useCallback(async () => {
    const nr = ++anfrageNr.current;
    setLaedt(true);
    try {
      const result = await zimmerUebersichtLadenAction(wohnungId);
      if (nr !== anfrageNr.current) return;
      if (result.success) {
        setDaten(result.data);
        setLadeFehler(null);
      } else {
        // A failed read is shown as an error, never as an empty list
        setDaten(null);
        setLadeFehler(result.error.message);
      }
    } catch {
      if (nr !== anfrageNr.current) return;
      setDaten(null);
      setLadeFehler(SYSTEMFEHLER);
    } finally {
      if (nr === anfrageNr.current) setLaedt(false);
    }
  }, [wohnungId]);

  const schliessen = useCallback(() => {
    setFormular({ art: "keins" });
    setName("");
    setFlaeche("");
    setTyp("");
    setVertragId("");
    setAb("");
    setBis("");
    setFehler({});
  }, []);

  // Another apartment: nothing of the previous one may stay visible or usable, and a write of the previous one that is still
  // running must not reload or report into the new one (see `ausfuehren`).
  useEffect(() => {
    wohnungsWechsel.current += 1;
    schliessen();
    setDaten(null);
    setLadeFehler(null);
    setAktionsFehler(null);
    setBestaetigung(null);
    void laden();
  }, [laden, schliessen]);

  const stichtagGueltig = istGueltigesDatum(stichtag);

  const vorschlaege = useMemo(() => {
    if (!daten || !daten.vertraegeSichtbar || !stichtagGueltig) return null;
    const berechne = (verteilung: GemeinschaftsVerteilung): ZimmerVorschlag =>
      berechneZimmerVorschlag({
        wohnungsgroesse: daten.wohnungsgroesse,
        zimmer: daten.zimmer,
        zuordnungen: daten.zuordnungen,
        vertraege: daten.vertraege,
        stichtag,
        verteilung,
      });
    return { gleich: berechne("gleich"), groesse: berechne("groesse") };
  }, [daten, stichtag, stichtagGueltig]);

  const vertraegeNachId = useMemo(() => new Map((daten?.vertraege ?? []).map((vertrag) => [vertrag.id, vertrag])), [daten]);
  const summeZimmer = useMemo(() => (daten ? daten.zimmer.reduce((summe, zimmer) => summe + hundertstel(zimmer.flaeche), 0) / 100 : 0), [daten]);

  const meldeFehler = (message: string) => setAktionsFehler(message);

  /** Runs a write: shows the error inline, or reloads and reports success. */
  const ausfuehren = async (aktion: () => Promise<{ success: true } | { success: false; error: { message: string } }>, erfolg: string): Promise<boolean> => {
    if (isSaving) return false;
    const wechsel = wohnungsWechsel.current;
    setIsSaving(true);
    setAktionsFehler(null);
    try {
      const result = await aktion();
      // The apartment changed while the write was running: the answer belongs to the old apartment and is dropped here
      if (wechsel !== wohnungsWechsel.current) return false;
      if (!result.success) {
        meldeFehler(result.error.message);
        return false;
      }
      toast({ title: "Erfolg", description: erfolg, variant: "success" });
      await laden();
      return true;
    } catch {
      if (wechsel === wohnungsWechsel.current) meldeFehler(SYSTEMFEHLER);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // ---- Rooms ----

  const zimmerFormularOeffnen = (zimmer: Zimmer | null) => {
    schliessen();
    setAktionsFehler(null);
    setFormular({ art: "zimmer", zimmerId: zimmer?.id ?? null });
    if (zimmer) {
      setName(zimmer.name);
      setFlaeche(String(zimmer.flaeche));
      setTyp(zimmer.typ);
    }
  };

  const handleZimmerSpeichern = async () => {
    if (formular.art !== "zimmer") return;
    const neuerFehler: Partial<Record<RoomFeld, string>> = {};
    const bereinigt = name.trim();
    if (bereinigt === "" || Array.from(bereinigt).length > 100) neuerFehler.name = FEHLER_NAME;
    const flaecheWert = parseFlaecheEingabe(flaeche);
    if (flaecheWert === null || flaecheWert === undefined) neuerFehler.flaeche = FEHLER_FLAECHE;
    if (typ !== "einzeln" && typ !== "gemeinschaft") neuerFehler.typ = FEHLER_TYP;
    setFehler(neuerFehler);
    if (Object.keys(neuerFehler).length > 0 || flaecheWert === null || flaecheWert === undefined) return;
    if (typ !== "einzeln" && typ !== "gemeinschaft") return;
    const zimmerId = formular.zimmerId;
    const ok = await ausfuehren(
      () => zimmerSpeichernAction({ wohnungId, zimmerId, name: bereinigt, flaeche: flaecheWert, typ }),
      zimmerId ? "Das Zimmer wurde gespeichert." : "Das Zimmer wurde angelegt."
    );
    if (ok) schliessen();
  };

  // ---- Assignments ----

  const zuordnungFormularOeffnen = (zimmerId: string, zuordnungId: string | null) => {
    schliessen();
    setAktionsFehler(null);
    setFormular({ art: "zuordnung", zimmerId, zuordnungId });
    const bestehend = zuordnungId ? daten?.zuordnungen.find((eintrag) => eintrag.id === zuordnungId) : null;
    if (bestehend) {
      setVertragId(bestehend.mietverhaeltnis_id);
      setAb(bestehend.gueltig_ab);
      setBis(bestehend.gueltig_bis ?? "");
    }
  };

  const vertragGewaehlt = (value: string | null) => {
    const gewaehlt = value ?? "";
    setVertragId(gewaehlt);
    // Convenience: the period starts with the contract unless the user already typed a date
    if (gewaehlt !== "" && ab === "") setAb(vertraegeNachId.get(gewaehlt)?.beginn ?? "");
  };

  const handleZuordnungSpeichern = async () => {
    if (formular.art !== "zuordnung") return;
    const neuerFehler: Partial<Record<ZuordnungFeld, string>> = {};
    if (formular.zuordnungId === null && vertragId === "") neuerFehler.mietverhaeltnis = FEHLER_VERTRAG;
    if (!istGueltigesDatum(ab)) neuerFehler.ab = FEHLER_DATUM;
    if (bis !== "" && !istGueltigesDatum(bis)) neuerFehler.bis = FEHLER_DATUM;
    else if (bis !== "" && istGueltigesDatum(ab) && bis < ab) neuerFehler.bis = FEHLER_ZEITRAUM;
    setFehler(neuerFehler);
    if (Object.keys(neuerFehler).length > 0) return;
    const gueltigBis = bis === "" ? null : bis;
    const { zimmerId, zuordnungId } = formular;
    const ok = await ausfuehren(
      () =>
        zuordnungId
          ? zuordnungAendernAction({ zuordnungId, gueltigAb: ab, gueltigBis })
          : zimmerZuordnenAction({ wohnungId, zimmerId, mietverhaeltnisId: vertragId, gueltigAb: ab, gueltigBis }),
      zuordnungId ? "Der Zeitraum der Zuordnung wurde gespeichert." : "Das Zimmer wurde dem Mietverhältnis zugeordnet."
    );
    if (ok) schliessen();
  };

  // ---- Confirmation dialog ----

  const handleBestaetigen = async () => {
    const aktuell = bestaetigung;
    if (!aktuell || isSaving) return;
    if (aktuell.art === "zimmerLoeschen") {
      await ausfuehren(() => zimmerLoeschenAction({ wohnungId, zimmerId: aktuell.zimmerId }), "Das Zimmer wurde gelöscht.");
    } else if (aktuell.art === "zuordnungEntfernen") {
      await ausfuehren(() => zuordnungEntfernenAction({ zuordnungId: aktuell.zuordnungId }), "Die Zuordnung wurde entfernt.");
    } else {
      const vorschlag = vorschlaege?.[aktuell.verteilung];
      if (!vorschlag || vorschlag.status !== "vorschlag") {
        meldeFehler("Es gibt keinen Vorschlag, der übernommen werden könnte. Bitte laden Sie die Ansicht neu.");
        setBestaetigung(null);
        return;
      }
      // The server calculates again and compares with exactly the areas shown here
      await ausfuehren(
        () =>
          zimmerVorschlagUebernehmenAction({
            wohnungId,
            stichtag,
            verteilung: aktuell.verteilung,
            erwartet: { vertraege: vorschlag.vertraege, leerstand: vorschlag.leerstand },
          }),
        "Die Vertragsflächen wurden übernommen."
      );
    }
    // Close also on failure: the error is shown inline in the section
    setBestaetigung(null);
  };

  const handleNeuLaden = async () => {
    setAktionsFehler(null);
    await laden();
  };

  /** Enter in a field of this section must not submit the apartment form around it. */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
    if (!event.currentTarget.contains(event.target)) return;
    event.preventDefault();
  };

  const fehlerAttribute = (feld: RoomFeld | ZuordnungFeld) =>
    fehler[feld] ? { "aria-invalid": true as const, "aria-describedby": `${id}-${feld}-fehler` } : {};
  const fehlerText = (feld: RoomFeld | ZuordnungFeld) =>
    fehler[feld] ? (
      <p id={`${id}-${feld}-fehler`} className={FEHLERTEXT}>
        {fehler[feld]}
      </p>
    ) : null;

  const vertragBezeichnung = (mietverhaeltnisId: string) => vertraegeNachId.get(mietverhaeltnisId)?.bezeichnung ?? "Mietverhältnis nicht gefunden";
  const vertragOptionen: ComboboxOption[] = (daten?.vertraege ?? []).map((vertrag) => ({
    value: vertrag.id,
    label: `${vertrag.bezeichnung} (ab ${formatDatum(vertrag.beginn)}${vertrag.ende ? `, bis ${formatDatum(vertrag.ende)}` : ""})`,
  }));

  const bestaetigungsText = (() => {
    if (!bestaetigung) return null;
    if (bestaetigung.art === "zimmerLoeschen") {
      return {
        titel: "Zimmer löschen?",
        text: "Das Zimmer und seine Zuordnungen werden endgültig gelöscht. Es gibt dafür keinen Papierkorb. Bereits übernommene Vertragsflächen bleiben unverändert.",
        aktion: "Löschen",
        gefahr: true,
      };
    }
    if (bestaetigung.art === "zuordnungEntfernen") {
      return { titel: "Zuordnung entfernen?", text: "Die Zuordnung wird endgültig entfernt. Es gibt dafür keinen Papierkorb.", aktion: "Entfernen", gefahr: true };
    }
    const { verteilung } = bestaetigung;
    const gewaehlt = VERTEILUNGEN.find((eintrag) => eintrag.wert === verteilung);
    return {
      titel: "Vertragsflächen übernehmen?",
      text:
        `Gewählte Aufteilung: ${gewaehlt?.titel ?? verteilung}. ` +
        "Die angezeigten Flächen werden als Vertragsfläche in die Mietverhältnisse geschrieben und ersetzen die bisherigen Werte. " +
        "Die Fläche ist nicht versioniert und gilt auch für frühere Zeiträume, wenn deren Abrechnung neu berechnet wird. " +
        "Welche Aufteilung der Gemeinschaftsfläche zulässig ist, hängt vom Mietvertrag ab. Die Anwendung prüft das nicht.",
      aktion: "Flächen übernehmen",
      gefahr: false,
    };
  })();

  // ---- Render ----

  const renderZimmerFormular = () => (
    <div className={`${KARTE} p-3 sm:p-4 space-y-3 animate-in fade-in slide-in-from-top-1`} data-testid="zimmer-formular">
      <div className="sm:grid sm:gap-4 space-y-2 sm:space-y-0">
        <div className={ZEILE}>
          <PropertyHeader icon={DoorOpen} label="Name" htmlFor={`${id}-name`} infoText="Bezeichnung des Zimmers, zum Beispiel „Zimmer A“, „Küche“ oder „Bad“." />
          <div>
            <Input id={`${id}-name`} value={name} onChange={(event) => setName(event.target.value)} placeholder="z. B. Zimmer A" maxLength={100} disabled={isSaving} className={FELD} {...fehlerAttribute("name")} />
            {fehlerText("name")}
          </div>
        </div>
        <div className={ZEILE}>
          <PropertyHeader icon={Maximize2} label="Fläche" htmlFor={`${id}-flaeche`} infoText="Fläche des Zimmers in m². Die Summe aller Zimmer sollte der Wohnfläche entsprechen, damit ein Vorschlag berechnet werden kann." />
          <div>
            <NumberInput id={`${id}-flaeche`} step="0.01" placeholder="m²" value={flaeche} onChange={(event) => setFlaeche(event.target.value)} disabled={isSaving} className={FELD} {...fehlerAttribute("flaeche")} />
            {fehlerText("flaeche")}
          </div>
        </div>
        <div className={ZEILE}>
          <PropertyHeader icon={Tag} label="Typ" htmlFor={`${id}-typ`} infoText="Einzeln: wird an ein Mietverhältnis vermietet. Gemeinschaft: wird von allen genutzt (Küche, Bad, Flur)." />
          <div>
            <CustomCombobox
              width="w-full"
              options={TYP_OPTIONEN}
              value={typ}
              onChange={(value) => setTyp(value ?? "")}
              placeholder="Typ auswählen"
              searchPlaceholder="Suchen..."
              emptyText="Keine Auswahl."
              disabled={isSaving}
              id={`${id}-typ`}
              triggerClassName="hover:scale-100 active:scale-[0.995] shadow-none hover:shadow-none hover:bg-hover-bg hover:text-foreground"
            />
            {fehlerText("typ")}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={isSaving} onClick={schliessen}>
          Abbrechen
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={() => void handleZimmerSpeichern()}>
          {isSaving && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
          Zimmer speichern
        </Button>
      </div>
    </div>
  );

  const renderZuordnungFormular = () => {
    if (formular.art !== "zuordnung") return null;
    const aendern = formular.zuordnungId !== null;
    return (
      <div className={`${KARTE} p-3 sm:p-4 space-y-3 animate-in fade-in slide-in-from-top-1`} data-testid="zuordnung-formular">
        <div className="sm:grid sm:gap-4 space-y-2 sm:space-y-0">
          {!aendern && (
            <div className={ZEILE}>
              <PropertyHeader icon={Users} label="Mietverhältnis" htmlFor={`${id}-vertrag`} infoText="Das Mietverhältnis dieser Wohnung, dem das Zimmer zugeordnet wird. Ein Zimmer gehört zu einem Mietverhältnis, nicht zu einem einzelnen Mieter." />
              <div>
                <CustomCombobox
                  width="w-full"
                  options={vertragOptionen}
                  value={vertragId}
                  onChange={vertragGewaehlt}
                  placeholder="Mietverhältnis auswählen"
                  searchPlaceholder="Suchen..."
                  emptyText="Kein Mietverhältnis gefunden."
                  disabled={isSaving}
                  id={`${id}-vertrag`}
                  triggerClassName="hover:scale-100 active:scale-[0.995] shadow-none hover:shadow-none hover:bg-hover-bg hover:text-foreground"
                />
                {fehlerText("mietverhaeltnis")}
              </div>
            </div>
          )}
          <div className={ZEILE}>
            <PropertyHeader icon={Calendar} label="Von" htmlFor={`${id}-ab`} infoText="Erster Tag der Zuordnung (einschließlich)." />
            <div>
              <DatePicker id={`${id}-ab`} value={ab} onChange={(date) => setAb(alsIso(date))} placeholder="TT.MM.JJJJ" disabled={isSaving} className={DATUM} {...fehlerAttribute("ab")} />
              {fehlerText("ab")}
            </div>
          </div>
          <div className={ZEILE}>
            <PropertyHeader icon={Calendar} label="Bis" htmlFor={`${id}-bis`} infoText="Letzter Tag der Zuordnung (einschließlich). Leer lassen: unbefristet." />
            <div>
              <DatePicker id={`${id}-bis`} value={bis} onChange={(date) => setBis(alsIso(date))} placeholder="Offen" disabled={isSaving} className={DATUM} {...fehlerAttribute("bis")} />
              {fehlerText("bis")}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={isSaving} onClick={schliessen}>
            Abbrechen
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={() => void handleZuordnungSpeichern()}>
            {isSaving && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
            {aendern ? "Zeitraum speichern" : "Zuordnen"}
          </Button>
        </div>
      </div>
    );
  };

  const renderZimmer = (zimmer: Zimmer, uebersicht: ZimmerUebersicht) => {
    const zuordnungen = uebersicht.zuordnungen.filter((eintrag) => eintrag.zimmer_id === zimmer.id);
    const zuordnungOffen = formular.art === "zuordnung" && formular.zimmerId === zimmer.id;
    const bearbeitenOffen = formular.art === "zimmer" && formular.zimmerId === zimmer.id;
    return (
      <li key={zimmer.id} className="p-3 sm:p-4 space-y-2" data-testid={`zimmer-${zimmer.id}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{zimmer.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatM2(zimmer.flaeche)}, {TYP_ANZEIGE[zimmer.typ]}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {zimmer.typ === "einzeln" && uebersicht.vertraegeSichtbar && (
              <Button type="button" variant="ghost" size="sm" disabled={isSaving} onClick={() => zuordnungFormularOeffnen(zimmer.id, null)} aria-label={`${zimmer.name} einem Mietverhältnis zuordnen`}>
                <Users className="size-4 mr-1" aria-hidden="true" />
                Zuordnen
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" className="size-8" disabled={isSaving} onClick={() => zimmerFormularOeffnen(zimmer)} aria-label={`${zimmer.name} bearbeiten`}>
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-8 text-red-600 hover:text-red-600" disabled={isSaving} onClick={() => setBestaetigung({ art: "zimmerLoeschen", zimmerId: zimmer.id })} aria-label={`${zimmer.name} löschen`}>
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {zuordnungen.length > 0 && (
          <ul className="space-y-1 text-sm text-muted-foreground">
            {zuordnungen.map((eintrag) => (
              <li key={eintrag.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {vertragBezeichnung(eintrag.mietverhaeltnis_id)}, ab {formatDatum(eintrag.gueltig_ab)}
                  {eintrag.gueltig_bis ? ` bis ${formatDatum(eintrag.gueltig_bis)}` : ", unbefristet"}
                </span>
                <span className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="icon" className="size-7" disabled={isSaving} onClick={() => zuordnungFormularOeffnen(zimmer.id, eintrag.id)} aria-label={`Zeitraum der Zuordnung zu ${vertragBezeichnung(eintrag.mietverhaeltnis_id)} ändern`}>
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-7 text-red-600 hover:text-red-600" disabled={isSaving} onClick={() => setBestaetigung({ art: "zuordnungEntfernen", zuordnungId: eintrag.id })} aria-label={`Zuordnung zu ${vertragBezeichnung(eintrag.mietverhaeltnis_id)} entfernen`}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}

        {bearbeitenOffen && renderZimmerFormular()}
        {zuordnungOffen && renderZuordnungFormular()}
      </li>
    );
  };

  const renderVorschlagKarte = (verteilung: (typeof VERTEILUNGEN)[number], vorschlag: ZimmerVorschlag) => (
    <div key={verteilung.wert} className={`${KARTE} p-3 sm:p-4 space-y-3`} data-testid={`vorschlag-${verteilung.wert}`}>
      <div className="space-y-1">
        <h5 className="text-sm font-medium">{verteilung.titel}</h5>
        <p className="text-xs text-muted-foreground">{verteilung.beschreibung}</p>
      </div>
      {vorschlag.status === "vorschlag" ? (
        <>
          <ul className="space-y-1 text-sm">
            {vorschlag.vertraege.map((eintrag) => {
              const alt = vertraegeNachId.get(eintrag.mietverhaeltnisId)?.flaeche ?? null;
              return (
                <li key={eintrag.mietverhaeltnisId} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="truncate">{vertragBezeichnung(eintrag.mietverhaeltnisId)}</span>
                  <span className="text-muted-foreground">
                    {alt === null ? "keine Fläche" : formatM2(alt)} {"→"} <span className="font-medium text-foreground">{formatM2(eintrag.flaeche)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Leerstand (Einzelzimmer ohne Mietverhältnis): {formatM2(vorschlag.leerstand)}</p>
          <Button type="button" variant="outline" size="sm" className="w-full" disabled={isSaving} onClick={() => setBestaetigung({ art: "uebernehmen", verteilung: verteilung.wert })} aria-label={`Flächen übernehmen: ${verteilung.titel}`}>
            Flächen übernehmen
          </Button>
        </>
      ) : null}
    </div>
  );

  const renderVorschlag = (uebersicht: ZimmerUebersicht) => {
    if (uebersicht.zimmer.length === 0) return null;
    return (
      <div className="space-y-3" data-testid="zimmer-vorschlag">
        <h5 className="text-sm font-medium">Vorschlag für die Vertragsflächen</h5>
        {!uebersicht.vertraegeSichtbar ? (
          <p className="text-sm text-muted-foreground" role="status">
            Die Mietverhältnisse dieser Wohnung sind für Sie nicht sichtbar (Recht „Mieter“ fehlt). Zuordnungen und Vorschläge sind deshalb nicht verfügbar.
          </p>
        ) : (
          <>
            <div className={ZEILE}>
              <PropertyHeader icon={Calendar} label="Stichtag" htmlFor={`${id}-stichtag`} infoText="Der Vorschlag gilt für die Mietverhältnisse und Zuordnungen, die an diesem Tag laufen." />
              <div>
                <DatePicker id={`${id}-stichtag`} value={stichtag} onChange={(date) => setStichtag(alsIso(date))} placeholder="TT.MM.JJJJ" disabled={isSaving} className={DATUM} aria-invalid={stichtagGueltig ? undefined : true} />
                {!stichtagGueltig && <p className={FEHLERTEXT}>{FEHLER_DATUM}</p>}
              </div>
            </div>
            {vorschlaege && vorschlaege.gleich.status === "kein_vorschlag" ? (
              <div className="space-y-1" role="status" data-testid="kein-vorschlag">
                <p className="text-sm">{KEIN_VORSCHLAG_TEXTE[vorschlaege.gleich.grund]}</p>
                {vorschlaege.gleich.differenz !== undefined && (
                  <p className="text-xs text-muted-foreground">
                    Differenz (Summe der Zimmer minus Wohnfläche): {zahlFormat.format(vorschlaege.gleich.differenz)} m²
                  </p>
                )}
              </div>
            ) : vorschlaege ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Welche Aufteilung der Gemeinschaftsfläche zulässig ist, hängt vom Mietvertrag ab. Es ist keine Aufteilung vorausgewählt, und die Anwendung prüft das nicht.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {VERTEILUNGEN.map((verteilung) => renderVorschlagKarte(verteilung, vorschlaege[verteilung.wert]))}
                </div>
              </>
            ) : null}
          </>
        )}
      </div>
    );
  };

  const renderInhalt = () => {
    if (ladeFehler) {
      return (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 sm:p-4 space-y-2" role="alert" data-testid="zimmer-ladefehler">
          <p className="text-sm text-red-600 dark:text-red-400">{ladeFehler}</p>
          <Button type="button" variant="outline" size="sm" disabled={laedt} onClick={() => void laden()}>
            Erneut laden
          </Button>
        </div>
      );
    }
    if (!daten) {
      return (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Zimmer werden geladen...
        </p>
      );
    }

    const abweichung = daten.wohnungsgroesse === null ? null : hundertstel(summeZimmer) - hundertstel(daten.wohnungsgroesse);
    return (
      <>
        {daten.zimmer.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Noch keine Zimmer angelegt. Mit Zimmern und Zuordnungen kann für eine Wohngemeinschaft ein Vorschlag für die Vertragsflächen berechnet werden.
          </p>
        ) : (
          <ul className={`${KARTE} divide-y divide-border/50`} data-testid="zimmer-liste">
            {daten.zimmer.map((zimmer) => renderZimmer(zimmer, daten))}
          </ul>
        )}

        {formular.art === "zimmer" && formular.zimmerId === null && renderZimmerFormular()}
        {formular.art === "keins" && (
          <Button type="button" variant="outline" size="sm" className="w-full hover:scale-[1.005] active:scale-[0.995]" disabled={isSaving} onClick={() => zimmerFormularOeffnen(null)}>
            Zimmer hinzufügen
          </Button>
        )}

        <p className="text-sm" data-testid="zimmer-summe">
          Summe der Zimmer: <span className="font-medium">{formatM2(summeZimmer)}</span> von{" "}
          {daten.wohnungsgroesse === null ? "unbekannter Wohnfläche" : <span className="font-medium">{formatM2(daten.wohnungsgroesse)}</span>}
          {abweichung !== null && abweichung !== 0 && daten.zimmer.length > 0 && (
            <span className="text-amber-600 dark:text-amber-400"> (Abweichung {zahlFormat.format(abweichung / 100)} m²)</span>
          )}
        </p>

        {renderVorschlag(daten)}
      </>
    );
  };

  return (
    <div className="space-y-3 pt-3 border-t border-border/40" data-testid="wohnung-zimmer-section" onKeyDown={handleKeyDown}>
      <h4 className={UEBERSCHRIFT}>Zimmer</h4>
      {renderInhalt()}

      {aktionsFehler && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 space-y-2" data-testid="zimmer-aktionsfehler-block">
          <p className="text-sm text-red-600 dark:text-red-400" role="alert" data-testid="zimmer-aktionsfehler">
            {aktionsFehler}
          </p>
          {/* The shown data may be stale (for example after a refused suggestion): the only way out is to load it again */}
          <Button type="button" variant="outline" size="sm" disabled={laedt || isSaving} onClick={() => void handleNeuLaden()}>
            Ansicht neu laden
          </Button>
        </div>
      )}

      <AlertDialog open={bestaetigung !== null} onOpenChange={(offen) => !offen && !isSaving && setBestaetigung(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{bestaetigungsText?.titel}</AlertDialogTitle>
            <AlertDialogDescription>{bestaetigungsText?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleBestaetigen();
              }}
              disabled={isSaving}
              className={bestaetigungsText?.gefahr ? "bg-red-600 hover:bg-red-700" : undefined}
            >
              {isSaving ? "Bitte warten..." : bestaetigungsText?.aktion}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
