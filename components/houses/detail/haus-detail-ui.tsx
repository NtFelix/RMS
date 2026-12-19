import { cn } from "@/lib/utils";

/** Weiße Karte mit feinem Rand, wie in den Entwürfen der Haus-Detailansicht. */
export function DetailKarte({
  titel,
  aktion,
  children,
  className,
}: {
  titel?: string;
  aktion?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-container p-5", className)}>
      {(titel || aktion) && (
        <div className="flex items-center justify-between gap-3">
          {titel && <h2 className="text-base font-semibold">{titel}</h2>}
          {aktion}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Silberne Fläche für Daten innerhalb einer weißen Karte (surface-outer, wie die Außenfläche der Shell). Gibt
 * Kennzahlen und Stammdaten einen eigenen Rahmen, ohne weitere Ränder zu brauchen.
 */
export const DATEN_FLAECHE_CLASS = "rounded-xl bg-surface-outer";

/** Kennzahl-Kachel auf Silber: Wert groß, Einheit mit Icon darunter. */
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

/** Eine Gruppe zusammengehöriger Daten (z. B. „Lage“, „Miete“) auf Silber, als Zeilen mit Wert rechts. */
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

/** Belegungs-Pille, z. B. "1/2 Wohnungen belegt". */
export function BelegungsPille({ belegt, gesamt }: { belegt: number; gesamt: number }) {
  const voll = gesamt > 0 && belegt === gesamt;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        gesamt === 0
          ? "bg-muted text-muted-foreground"
          : voll
            ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400"
            : "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {gesamt === 0 ? "Keine Wohnungen" : `${belegt}/${gesamt} Wohnungen belegt`}
    </span>
  );
}
