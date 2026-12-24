"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { format } from "date-fns";
import { Calendar, Loader2, MessageSquareText, Trash2, Users } from "lucide-react";
import {
  personenzahlEntfernenAction,
  personenzahlLadenAction,
  personenzahlSetzenAction,
} from "@/app/mietverhaeltnis-actions";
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
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { toast } from "@/hooks/use-toast";
import { PropertyHeader } from "@/components/tenants/property-header";
import {
  FEHLER_DATUM,
  FEHLER_PERSONENZAHL,
  PERSONENZAHL_NOTIZ_MAX_LAENGE,
  formatDatum,
  heuteIso,
  istGueltigesDatum,
  parsePersonenzahlEingabe,
  textOderNull,
  zeichenZahl,
} from "@/components/tenants/mietverhaeltnis/miete-format";
import { DATUM, FEHLERTEXT, FELD, KARTE, UEBERSCHRIFT, ZEILE } from "@/components/tenants/mietverhaeltnis/stile";
import type { PersonenzahlEintrag } from "@/types/Mietverhaeltnis";

interface PersonenzahlSectionProps {
  /** Tenant whose tenancy is shown (the server reads the tenancy from the tenant row). Only rendered for an existing tenancy. */
  mieterId: string;
}

interface Fehler {
  datum?: string;
  anzahl?: string;
  notiz?: string;
}

const SYSTEMFEHLER = "Ein unerwarteter Fehler ist aufgetreten. Bitte versuchen Sie es später erneut.";
const alsIso = (date: Date | undefined) => (date ? format(date, "yyyy-MM-dd") : "");

/** "1 Person", "3 Personen". */
const personenText = (anzahl: number) => `${anzahl} ${anzahl === 1 ? "Person" : "Personen"}`;

/**
 * Person count of a tenancy over time ("Personen im Haushalt", GH-17): lists the entries (from date, number, note), adds an
 * entry and removes one after a confirmation. The Abrechnung "pro Mieter" counts persons: without an entry every tenant of
 * the tenancy counts as one person; with entries the number from the date on counts (children or partners without an own
 * tenant row, changes during the year). Rights are checked by the server actions and the database. No legal advice.
 */
export function PersonenzahlSection({ mieterId }: PersonenzahlSectionProps) {
  const id = useId();
  const [eintraege, setEintraege] = useState<PersonenzahlEintrag[] | null>(null);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);

  const [formularOffen, setFormularOffen] = useState(false);
  const [datum, setDatum] = useState("");
  const [anzahl, setAnzahl] = useState("");
  const [notiz, setNotiz] = useState("");
  const [fehler, setFehler] = useState<Fehler>({});
  const [isSaving, setIsSaving] = useState(false);

  const [zuEntfernen, setZuEntfernen] = useState<PersonenzahlEintrag | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const laden = useCallback(async () => {
    setLadeFehler(null);
    try {
      const result = await personenzahlLadenAction(mieterId);
      if (result.success) {
        setEintraege(result.data);
      } else {
        setLadeFehler(result.error.message);
      }
    } catch {
      setLadeFehler("Die Personenzahl konnte nicht geladen werden. Bitte versuchen Sie es erneut.");
    }
  }, [mieterId]);

  useEffect(() => {
    void laden();
  }, [laden]);

  const schliessen = () => {
    setFormularOffen(false);
    setDatum("");
    setAnzahl("");
    setNotiz("");
    setFehler({});
  };

  const handleSpeichern = async () => {
    if (isSaving) return;
    const neuerFehler: Fehler = {};
    const anzahlZahl = parsePersonenzahlEingabe(anzahl);
    if (!istGueltigesDatum(datum)) neuerFehler.datum = FEHLER_DATUM;
    if (anzahlZahl === null) neuerFehler.anzahl = FEHLER_PERSONENZAHL;
    if (zeichenZahl(notiz.trim()) > PERSONENZAHL_NOTIZ_MAX_LAENGE) {
      neuerFehler.notiz = `Die Notiz darf höchstens ${PERSONENZAHL_NOTIZ_MAX_LAENGE} Zeichen lang sein.`;
    }
    setFehler(neuerFehler);
    if (Object.keys(neuerFehler).length > 0 || anzahlZahl === null) return;

    setIsSaving(true);
    try {
      const result = await personenzahlSetzenAction({ mieterId, gueltigAb: datum, anzahl: anzahlZahl, notiz: textOderNull(notiz) });
      if (result.success) {
        toast({ title: "Erfolg", description: "Die Personenzahl wurde gespeichert.", variant: "success" });
        schliessen();
        await laden();
      } else {
        toast({ title: "Fehler", description: result.error.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Systemfehler", description: SYSTEMFEHLER, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEntfernen = async () => {
    if (!zuEntfernen || isRemoving) return;
    setIsRemoving(true);
    try {
      const result = await personenzahlEntfernenAction({ mieterId, personenzahlId: zuEntfernen.personenzahl_id });
      if (result.success) {
        toast({ title: "Erfolg", description: "Der Eintrag wurde entfernt.", variant: "success" });
        await laden();
      } else {
        toast({ title: "Fehler", description: result.error.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Systemfehler", description: SYSTEMFEHLER, variant: "destructive" });
    } finally {
      setIsRemoving(false);
      setZuEntfernen(null);
    }
  };

  const fehlerAttribute = (feld: keyof Fehler) =>
    fehler[feld] ? { "aria-invalid": true as const, "aria-describedby": `${id}-${feld}-fehler` } : {};
  const fehlerText = (feld: keyof Fehler) =>
    fehler[feld] ? <p id={`${id}-${feld}-fehler`} className={FEHLERTEXT}>{fehler[feld]}</p> : null;

  // The entry that applies today: the latest one that has started (the list is ascending by date)
  const heute = heuteIso();
  const aktuellId = (eintraege ?? []).filter((eintrag) => eintrag.gueltig_ab <= heute).pop()?.personenzahl_id ?? null;

  return (
    <div className="space-y-3">
      <h4 id={`${id}-heading`} className={UEBERSCHRIFT}>
        Personen im Haushalt
      </h4>
      <p className="text-sm text-muted-foreground">
        Ohne Eintrag zählt die Abrechnung bei „pro Mieter“ die Mieter dieses Vertrags, jeder als eine Person. Mit Einträgen zählt die
        erfasste Personenzahl ab dem jeweiligen Datum, zum Beispiel für Kinder oder Partner ohne eigenen Mieter-Eintrag. Vor dem ersten
        Eintrag zählen weiter die Mieter des Vertrags.
      </p>

      <div className={KARTE}>
        {eintraege === null && ladeFehler === null && (
          <p role="status" className="flex items-center justify-center gap-2 h-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Personenzahl wird geladen …
          </p>
        )}

        {ladeFehler !== null && (
          <div role="alert" className="flex flex-col items-center justify-center gap-3 p-4 text-center text-sm text-muted-foreground">
            <span>{ladeFehler}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void laden()}>
              Erneut versuchen
            </Button>
          </div>
        )}

        {eintraege !== null && ladeFehler === null && (
          <>
            {eintraege.length === 0 ? (
              <div className="flex items-center justify-center h-16 text-muted-foreground text-sm text-center px-3">
                Noch keine Personenzahl erfasst
              </div>
            ) : (
              <ul aria-labelledby={`${id}-heading`} className={eintraege.length > 3 ? "max-h-56 overflow-y-auto" : undefined}>
                {eintraege.map((eintrag) => (
                  <li
                    key={eintrag.personenzahl_id}
                    className="grid grid-cols-[1fr_auto] items-center gap-2 px-3 py-2 sm:px-4 border-b border-border/40 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm">
                        <span className="font-medium">{personenText(eintrag.anzahl)}</span>{" "}
                        <span className="text-muted-foreground">ab {formatDatum(eintrag.gueltig_ab)}</span>
                        {eintrag.personenzahl_id === aktuellId && <span className="text-muted-foreground"> · aktuell</span>}
                      </p>
                      {eintrag.notiz && <p className="text-xs text-muted-foreground break-words">{eintrag.notiz}</p>}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setZuEntfernen(eintrag)}
                      aria-label={`Personenzahl ab ${formatDatum(eintrag.gueltig_ab)} entfernen`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-border/40 p-3 sm:p-4">
              {formularOffen ? (
                <div className="space-y-3 animate-in fade-in slide-in-from-top-1">
                  <div className="sm:grid sm:gap-4 space-y-2 sm:space-y-0">
                    <div className={ZEILE}>
                      <PropertyHeader icon={Calendar} label="Gültig ab" htmlFor={`${id}-pzDatum`} infoText="Datum, ab dem die Personenzahl gilt. Ein Eintrag mit demselben Datum wird ersetzt." />
                      <div>
                        <DatePicker
                          id={`${id}-pzDatum`}
                          value={datum}
                          onChange={(date) => setDatum(alsIso(date))}
                          placeholder="TT.MM.JJJJ"
                          disabled={isSaving}
                          className={DATUM}
                          {...fehlerAttribute("datum")}
                        />
                        {fehlerText("datum")}
                      </div>
                    </div>
                    <div className={ZEILE}>
                      <PropertyHeader icon={Users} label="Personen" htmlFor={`${id}-pzAnzahl`} infoText="Anzahl der Personen im Haushalt ab dem Datum, 0 bis 99. Die Zahl gilt bis zum nächsten Eintrag." />
                      <div>
                        <NumberInput
                          id={`${id}-pzAnzahl`}
                          placeholder="Anzahl (0 bis 99)"
                          value={anzahl}
                          onChange={(event) => setAnzahl(event.target.value)}
                          disabled={isSaving}
                          className={FELD}
                          {...fehlerAttribute("anzahl")}
                        />
                        {fehlerText("anzahl")}
                      </div>
                    </div>
                    <div className={ZEILE}>
                      <PropertyHeader icon={MessageSquareText} label="Notiz" htmlFor={`${id}-pzNotiz`} infoText="Kurze Notiz zum Eintrag (optional)." />
                      <div>
                        <Input
                          id={`${id}-pzNotiz`}
                          value={notiz}
                          onChange={(event) => setNotiz(event.target.value)}
                          placeholder="Optional"
                          disabled={isSaving}
                          className={FELD}
                          {...fehlerAttribute("notiz")}
                        />
                        {fehlerText("notiz")}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" size="sm" disabled={isSaving} onClick={schliessen}>
                      Abbrechen
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={() => void handleSpeichern()}>
                      {isSaving && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
                      Personenzahl speichern
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFormularOffen(true)}
                  className="w-full hover:scale-[1.005] active:scale-[0.995]"
                >
                  Personenzahl erfassen
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      <AlertDialog open={zuEntfernen !== null} onOpenChange={(offen) => !offen && setZuEntfernen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eintrag entfernen?</AlertDialogTitle>
            <AlertDialogDescription>
              Der Eintrag zur Personenzahl ab {zuEntfernen ? formatDatum(zuEntfernen.gueltig_ab) : ""} wird entfernt. Die Abrechnung
              „pro Mieter“ zählt danach ab diesem Datum mit dem vorherigen Eintrag, ohne früheren Eintrag mit den Mietern des Vertrags.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleEntfernen();
              }}
              disabled={isRemoving}
            >
              Entfernen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
