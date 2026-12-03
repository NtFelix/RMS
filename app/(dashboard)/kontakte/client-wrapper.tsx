"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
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
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  PageTopBar,
  ToolbarFilterMenu,
  ToolbarSortMenu,
  ToolbarSearch,
  ToolbarPrimaryButton,
} from "@/components/dashboard/shell";
import {
  KONTAKT_SORT_OPTIONS,
  KontakteTable,
  sortiereKontakte,
  type KontaktSortDirection,
  type KontaktSortKey,
} from "@/components/kontakte/kontakte-table";
import { KontakteSkeleton } from "./skeleton";
import { toast } from "@/hooks/use-toast";
import { useKontakteFlagStatus } from "@/hooks/use-kontakte-flag";
import { ROUTES } from "@/lib/constants";
import { ANREDE_OPTIONEN, type Anrede } from "@/lib/personen";
import {
  aktualisiereKontaktAction,
  anlegeKontaktAction,
  loescheKontaktAction,
  type KontaktZeile,
} from "@/app/kontakte-actions";

interface KontakteClientViewProps {
  initialKontakte: KontaktZeile[];
  ladeFehler: string | null;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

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

type RollenFilter = "alle" | "mieter" | "bewerber" | "keine";

const ROLLEN_FILTER: { value: RollenFilter; label: string }[] = [
  { value: "alle", label: "Alle Personen" },
  { value: "mieter", label: "Mieter" },
  { value: "bewerber", label: "Bewerber" },
  { value: "keine", label: "Ohne Rolle" },
];

const passtZuRolle: Record<Exclude<RollenFilter, "alle">, (kontakt: KontaktZeile) => boolean> = {
  mieter: (kontakt) => kontakt.istMieter,
  bewerber: (kontakt) => kontakt.istBewerber,
  keine: (kontakt) => !kontakt.istMieter && !kontakt.istBewerber,
};

const FEHLER_KLASSE = "rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300";

export default function KontakteClientView({
  initialKontakte,
  ladeFehler,
  canCreate,
  canEdit,
  canDelete,
}: KontakteClientViewProps) {
  const router = useRouter();
  const flagStatus = useKontakteFlagStatus();

  const [suche, setSuche] = useState("");
  const [rolle, setRolle] = useState<RollenFilter>("alle");
  const [sortKey, setSortKey] = useState<KontaktSortKey>("name");
  const [sortDirection, setSortDirection] = useState<KontaktSortDirection>("asc");
  // `null` = geschlossen; "neu" = Anlegen; sonst die Person, die bearbeitet wird.
  const [dialog, setDialog] = useState<{ modus: "neu" } | { modus: "bearbeiten"; zeile: KontaktZeile } | null>(null);
  const [form, setForm] = useState<FormWerte>(LEERE_WERTE);
  const [formFehler, setFormFehler] = useState<string | null>(null);
  const [wirdGespeichert, setWirdGespeichert] = useState(false);
  const [zumLoeschen, setZumLoeschen] = useState<KontaktZeile | null>(null);

  // Zähler der Rollen-Einträge: dasselbe Prädikat wie beim Filtern
  const rollenZaehler = useMemo(() => ({
    alle: initialKontakte.length,
    mieter: initialKontakte.filter(passtZuRolle.mieter).length,
    bewerber: initialKontakte.filter(passtZuRolle.bewerber).length,
    keine: initialKontakte.filter(passtZuRolle.keine).length,
  }), [initialKontakte]);

  const gefiltert = useMemo(() => {
    const q = suche.trim().toLowerCase();
    const nachRolle = rolle === "alle" ? initialKontakte : initialKontakte.filter(passtZuRolle[rolle]);
    const nachSuche = !q
      ? nachRolle
      : nachRolle.filter((kontakt) =>
          [kontakt.anzeigename, kontakt.email, kontakt.telefon, kontakt.ort]
            .some((wert) => (wert ?? "").toLowerCase().includes(q))
        );
    return sortiereKontakte(nachSuche, sortKey, sortDirection);
  }, [initialKontakte, suche, rolle, sortKey, sortDirection]);

  // Vor dem Laden des Flags das Seiten-Skeleton zeigen, damit kein Hinweis kurz aufblitzt und nichts springt.
  if (flagStatus === undefined) {
    return <KontakteSkeleton />;
  }
  if (flagStatus === false) {
    return (
      <div className="flex min-h-full flex-col">
        <PageTopBar breadcrumbs={[{ label: "Objekte" }, { label: "Kontakte" }]} />
        <div className="flex flex-col gap-3 p-4 sm:p-6">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Dieser Bereich ist für Ihr Konto noch nicht verfügbar.
          </p>
          <div>
            <Button asChild variant="outline">
              <Link href={ROUTES.HOME}>Zurück zum Dashboard</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const oeffneNeu = () => {
    setForm(LEERE_WERTE);
    setFormFehler(null);
    setDialog({ modus: "neu" });
  };

  const oeffneBearbeiten = (zeile: KontaktZeile) => {
    setForm(werteAusZeile(zeile));
    setFormFehler(null);
    setDialog({ modus: "bearbeiten", zeile });
  };

  const schliesseDialog = () => {
    if (wirdGespeichert) return;
    setDialog(null);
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
      setDialog(null);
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
    setZumLoeschen(null);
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
    <div className="flex min-h-full flex-col">
      <SecondaryRail title="Kontakte">
        <RailSection label="Rollen">
          {ROLLEN_FILTER.map(({ value, label }) => (
            <RailNavItem
              key={value}
              data-testid={`filter-${value}`}
              label={label}
              active={rolle === value}
              count={rollenZaehler[value]}
              onClick={() => setRolle(value)}
            />
          ))}
        </RailSection>
      </SecondaryRail>

      <PageTopBar
        breadcrumbs={[{ label: "Objekte" }, { label: "Kontakte" }]}
        tools={
          <>
            <ToolbarFilterMenu
              groups={[
                {
                  id: "rolle",
                  label: "Rolle",
                  options: ROLLEN_FILTER.filter((option) => option.value !== "alle").map((option) => ({
                    ...option,
                    count: rollenZaehler[option.value],
                  })),
                  selected: rolle === "alle" ? [] : [rolle],
                  onChange: (selected) => setRolle((selected[0] as RollenFilter | undefined) ?? "alle"),
                },
              ]}
              onReset={() => setRolle("alle")}
            />
            <ToolbarSortMenu
              options={KONTAKT_SORT_OPTIONS}
              sortKey={sortKey}
              direction={sortDirection}
              onChange={(key, direction) => {
                setSortKey(key as KontaktSortKey);
                setSortDirection(direction);
              }}
            />
            <ToolbarSearch
              data-testid="search-input"
              placeholder="Name, E-Mail, Telefon oder Ort suchen"
              value={suche}
              onChange={setSuche}
            />
          </>
        }
        actions={
          canCreate ? (
            <ToolbarPrimaryButton id="create-kontakt-btn" icon={Plus} onClick={oeffneNeu}>
              Person anlegen
            </ToolbarPrimaryButton>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        {ladeFehler && <div role="alert" className={FEHLER_KLASSE}>{ladeFehler}</div>}

        <KontakteTable
          kontakte={gefiltert}
          hatPersonen={initialKontakte.length > 0}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={(key, direction) => {
            setSortKey(key);
            setSortDirection(direction);
          }}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={oeffneBearbeiten}
          onDelete={setZumLoeschen}
        />
      </div>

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

      <AlertDialog open={zumLoeschen !== null} onOpenChange={(offen) => !offen && setZumLoeschen(null)}>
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
    </div>
  );
}
