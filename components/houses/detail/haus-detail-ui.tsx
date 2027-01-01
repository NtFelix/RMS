import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Macht eine Karte zum Einstieg in einen Bereich: Name mit Icon oben, der ganze Kopf ist der Link. */
export interface Einstieg {
  label: string;
  href: string;
  icon: React.ReactNode;
}

export function EinstiegKopf({ label, href, icon }: Einstieg) {
  return (
    <h2 className="text-sm font-medium">
      <Link
        href={href}
        scroll={false}
        className="group/einstieg -m-2 flex items-center gap-2 rounded-full p-2 text-muted-foreground transition-colors hover:text-foreground [&_svg]:size-4"
      >
        {icon}
        {label}
        <span className="ml-auto rounded-full p-1 transition-colors group-hover/einstieg:bg-surface-container">
          <ArrowUpRight aria-hidden="true" />
        </span>
      </Link>
    </h2>
  );
}

/** Silberne Karte (surface-outer) für einen Abschnitt; die Daten darin liegen auf weißen Flächen (`DATEN_FLAECHE_CLASS`). */
export function DetailKarte({
  titel,
  icon,
  aktion,
  einstieg,
  children,
  className,
}: {
  titel?: string;
  /** Mit Icon ist der Kopf klein wie der eines Einstiegs: für Karten, in denen die Werte führen. */
  icon?: React.ReactNode;
  aktion?: React.ReactNode;
  /** Statt `titel`: Kopf, der in einen Bereich führt. */
  einstieg?: Einstieg;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-[40px] bg-surface-outer p-5", className)}>
      {einstieg && <EinstiegKopf {...einstieg} />}
      {(titel || aktion) && (
        <div className="flex items-center justify-between gap-3">
          {titel && (
            <h2
              className={
                icon ? "flex items-center gap-2 text-sm font-medium text-muted-foreground [&_svg]:size-4" : "text-base font-semibold"
              }
            >
              {icon}
              {titel}
            </h2>
          )}
          {aktion}
        </div>
      )}
      {children}
    </section>
  );
}

/** Link am Ende einer Karte zu allem, was sie nicht zeigt. */
export function FussLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="mt-auto -mb-1 flex min-h-9 items-center gap-1.5 self-start rounded-full text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      {children}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

/** Aktion mit Text im Kopf einer Karte. */
export function KartenKnopf({ icon, onClick, disabled, children }: { icon?: React.ReactNode; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Button variant="outline" size="sm" className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-full [&_svg]:size-4" onClick={onClick} disabled={disabled}>
      {icon}
      {children}
    </Button>
  );
}

/** Gestrichelter Plus-Knopf im Kopf einer Karte, wie in den Zeilen der Wohnungsliste. */
export function PlusKnopf({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground transition-colors hover:border-primary/60 hover:bg-surface-container hover:text-foreground max-md:size-10"
    >
      <Plus className="size-4" aria-hidden="true" />
    </button>
  );
}

/** Karte, deren Daten nicht geladen werden konnten. */
export function KartenFehler({ titel, icon, children }: { titel: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <DetailKarte titel={titel} icon={icon}>
      <p role="alert" className="text-sm text-muted-foreground">
        {children}
      </p>
    </DetailKarte>
  );
}

/** Weiße Fläche für Daten innerhalb einer silbernen DetailKarte, wie die Kennzahlen-Box in der Secondary Rail. */
export const DATEN_FLAECHE_CLASS = "rounded-xl bg-surface-container";

/** Weiße Fläche mit Zeilen und Trennlinien dazwischen. */
export const ZEILEN_CLASS = `${DATEN_FLAECHE_CLASS} flex flex-col divide-y divide-border-subtle px-3.5`;

/** Kennzahl-Kachel auf Weiß: Wert groß, Einheit mit Icon darunter. */
export function KennzahlKachel({
  wert,
  einheit,
  icon,
  className,
}: {
  wert: React.ReactNode;
  einheit: string;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(DATEN_FLAECHE_CLASS, "flex min-w-24 flex-col gap-1 px-3.5 py-3", className)}>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {einheit}
      </span>
      <span className="text-lg font-semibold tabular-nums leading-tight">{wert}</span>
    </div>
  );
}

/** Eine Gruppe zusammengehöriger Daten (z. B. „Lage“, „Miete“) auf Weiß, als Zeilen mit Wert rechts. */
export function DatenGruppe({
  titel,
  icon,
  children,
  className,
  als = "dl",
}: {
  titel: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** "ul" für Listen (z. B. Wohnungen), sonst Bezeichnung-Wert-Zeilen (DatenZeile). */
  als?: "dl" | "ul";
}) {
  const Liste = als;
  return (
    <section className={cn(DATEN_FLAECHE_CLASS, "flex flex-col gap-1 px-3.5 pb-1.5 pt-3", className)}>
      <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {titel}
      </h3>
      <Liste className="flex flex-col divide-y divide-border-subtle">{children}</Liste>
    </section>
  );
}

/** Eine Zeile einer DatenGruppe: Bezeichnung links, Wert rechts. */
export function DatenZeile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 py-2">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
