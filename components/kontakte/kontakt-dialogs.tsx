"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { ANREDE_OPTIONEN, type Anrede } from "@/lib/personen";
import {
  aktualisiereKontaktAction,
  anlegeKontaktAction,
  loescheKontaktAction,
  type KontaktZeile,
} from "@/app/kontakte-actions";

// Die Fenster der Kontakte-Seite (Person anlegen/bearbeiten, Person löschen). Die Seite lädt dieses Modul erst, wenn
// eines der Fenster zum ersten Mal geöffnet wird (next/dynamic + LazyOnFirstOpen in client-wrapper.tsx).

/** `null` = geschlossen; "neu" = Anlegen; sonst die Person, die bearbeitet wird. */
export type KontaktDialogZustand = { modus: "neu" } | { modus: "bearbeiten"; zeile: KontaktZeile } | null;

interface FormWerte {
  anrede: Anrede;
  vorname: string;
  nachname: string;
  email: string;
  telefon: string;
  strasse: string;
  plz: string;
  ort: string;
}

const LEERE_WERTE: FormWerte = {
  anrede: "keine_angabe",
  vorname: "",
  nachname: "",
  email: "",
  telefon: "",
  strasse: "",
  plz: "",
  ort: "",
};

function werteAusZeile(zeile: KontaktZeile): FormWerte {
  return {
    anrede: zeile.anrede,
    vorname: zeile.vorname ?? "",
    nachname: zeile.nachname ?? "",
    email: zeile.email ?? "",
    telefon: zeile.telefon ?? "",
    strasse: zeile.strasse ?? "",
    plz: zeile.plz ?? "",
    ort: zeile.ort ?? "",
  };
}

const werteAusDialog = (dialog: KontaktDialogZustand): FormWerte =>
  dialog?.modus === "bearbeiten" ? werteAusZeile(dialog.zeile) : LEERE_WERTE;

const FEHLER_KLASSE = "rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300";

interface KontaktDialogsProps {
  dialog: KontaktDialogZustand;
  onDialogClose: () => void;
  zumLoeschen: KontaktZeile | null;
  onLoeschenClose: () => void;
}

export default function KontaktDialogs({ dialog, onDialogClose, zumLoeschen, onLoeschenClose }: KontaktDialogsProps) {
  const router = useRouter();
  const [form, setForm] = useState<FormWerte>(() => werteAusDialog(dialog));
  const [formFehler, setFormFehler] = useState<string | null>(null);
  const [wirdGespeichert, setWirdGespeichert] = useState(false);
  // Beim Öffnen mit den Werten der Person (bzw. leer) beginnen: im Render abgeleitet statt in einem Effekt, damit das
  // Fenster schon im ersten Frame die richtigen Werte zeigt
  const [gesehen, setGesehen] = useState(dialog);
  if (dialog !== gesehen) {
    setGesehen(dialog);
    if (dialog) {
      setForm(werteAusDialog(dialog));
      setFormFehler(null);
    }
  }

  const schliesseDialog = () => {
    if (wirdGespeichert) return;
    onDialogClose();
  };

  const speichern = async () => {
    if (!dialog) return;
    setFormFehler(null);
    setWirdGespeichert(true);
    try {
      const ergebnis =
        dialog.modus === "bearbeiten"
          ? await aktualisiereKontaktAction(dialog.zeile.id, form)
          : await anlegeKontaktAction(form);
      if (!ergebnis.success) {
        setFormFehler(ergebnis.error);
        return;
      }
      toast({ title: dialog.modus === "bearbeiten" ? "Änderungen gespeichert" : "Person angelegt" });
      onDialogClose();
      router.refresh();
    } catch {
      setFormFehler("Die Aktion konnte nicht ausgeführt werden. Bitte versuchen Sie es erneut.");
    } finally {
      setWirdGespeichert(false);
    }
  };

  const loeschenBestaetigen = async () => {
    const zeile = zumLoeschen;
    if (!zeile) return;
    onLoeschenClose();
    try {
      const ergebnis = await loescheKontaktAction(zeile.id);
      if (!ergebnis.success) {
        toast({ variant: "destructive", title: "Person nicht gelöscht", description: ergebnis.error });
        return;
      }
      toast({ title: "Person in den Papierkorb verschoben" });
      router.refresh();
    } catch {
      toast({
        variant: "destructive",
        title: "Person nicht gelöscht",
        description: "Die Aktion konnte nicht ausgeführt werden. Bitte versuchen Sie es erneut.",
      });
    }
  };

  const setFeld = (feld: keyof FormWerte) => (wert: string) => setForm((vorher) => ({ ...vorher, [feld]: wert }));

  return (
    <>
      <Dialog open={dialog !== null} onOpenChange={(offen) => !offen && schliesseDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.modus === "bearbeiten" ? "Person bearbeiten" : "Person anlegen"}</DialogTitle>
            <DialogDescription>
              Stammdaten der Person. Mindestens Vor- oder Nachname ist erforderlich.
            </DialogDescription>
          </DialogHeader>

          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void speichern();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kontakt-anrede">Anrede</Label>
              <Select value={form.anrede} onValueChange={(wert) => setForm((v) => ({ ...v, anrede: wert as Anrede }))}>
                <SelectTrigger id="kontakt-anrede">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ANREDE_OPTIONEN.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="kontakt-vorname">Vorname</Label>
                <Input id="kontakt-vorname" value={form.vorname} onChange={(e) => setFeld("vorname")(e.target.value)} autoComplete="off" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="kontakt-nachname">Nachname</Label>
                <Input id="kontakt-nachname" value={form.nachname} onChange={(e) => setFeld("nachname")(e.target.value)} autoComplete="off" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kontakt-email">E-Mail</Label>
              <Input id="kontakt-email" type="email" value={form.email} onChange={(e) => setFeld("email")(e.target.value)} autoComplete="off" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kontakt-telefon">Telefon</Label>
              <Input id="kontakt-telefon" type="tel" value={form.telefon} onChange={(e) => setFeld("telefon")(e.target.value)} autoComplete="off" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kontakt-strasse">Straße</Label>
              <Input id="kontakt-strasse" value={form.strasse} onChange={(e) => setFeld("strasse")(e.target.value)} autoComplete="off" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="kontakt-plz">PLZ</Label>
                <Input id="kontakt-plz" value={form.plz} onChange={(e) => setFeld("plz")(e.target.value)} autoComplete="off" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="kontakt-ort">Ort</Label>
                <Input id="kontakt-ort" value={form.ort} onChange={(e) => setFeld("ort")(e.target.value)} autoComplete="off" />
              </div>
            </div>

            {formFehler && <div role="alert" className={FEHLER_KLASSE}>{formFehler}</div>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={schliesseDialog} disabled={wirdGespeichert}>
                Abbrechen
              </Button>
              <Button type="submit" disabled={wirdGespeichert}>
                {wirdGespeichert ? "Wird gespeichert …" : "Speichern"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={zumLoeschen !== null} onOpenChange={(offen) => !offen && onLoeschenClose()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Person löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Die Person wird in den Papierkorb verschoben. Ist sie noch als Mieter oder Bewerber aktiv, ist das nicht möglich.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => void loeschenBestaetigen()}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
