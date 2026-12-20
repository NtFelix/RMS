import { cn } from "@/lib/utils";

/** Silberne Karte (surface-outer) für einen Abschnitt; die Daten darin liegen auf weißen Flächen (`DATEN_FLAECHE_CLASS`). */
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
    <section className={cn("flex flex-col gap-4 rounded-[40px] bg-surface-outer p-5", className)}>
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

/** Weiße Fläche für Daten innerhalb einer silbernen DetailKarte, wie die Kennzahlen-Box in der Secondary Rail. */
export const DATEN_FLAECHE_CLASS = "rounded-xl bg-surface-container";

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

/**
 * Kopf einer Detailseite: großes Icon, Titel und eine Zeile darunter (z. B. die Adresse). Rechts daneben optional
 * `aktion` (z. B. die Verlaufskacheln); bei wenig Platz rutscht sie unter den Titel.
 */
export function DetailKopf({
  icon,
  titel,
  untertitel,
  aktion,
}: {
  icon: React.ReactNode;
  titel: string;
  untertitel?: React.ReactNode;
  aktion?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 px-1">
      <div className="flex min-w-0 flex-[1_1_18rem] items-center gap-4">
        <span
          className="flex size-16 shrink-0 items-center justify-center rounded-[20px] bg-surface-outer text-foreground [&_svg]:size-8"
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="truncate text-3xl font-semibold tracking-tight sm:text-4xl">{titel}</h1>
          {untertitel && (
            <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground sm:text-base">{untertitel}</div>
          )}
        </div>
      </div>
      {aktion}
    </header>
  );
}
