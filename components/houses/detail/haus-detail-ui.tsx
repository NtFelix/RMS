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

/** Kleine Kennzahl-Kachel: Wert groß, Einheit darunter. */
export function KennzahlKachel({ wert, einheit, icon }: { wert: React.ReactNode; einheit: string; icon?: React.ReactNode }) {
  return (
    <div className="flex min-w-20 flex-col items-center justify-center gap-0.5 rounded-xl border border-border-subtle bg-muted/40 px-3 py-2.5">
      <span className="text-lg font-semibold tabular-nums leading-tight">{wert}</span>
      <span className="flex items-center gap-1 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {einheit}
      </span>
    </div>
  );
}

/** Ein Stammdatum: Bezeichnung klein, Wert darunter. */
export function Stammdatum({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-semibold tabular-nums">{children}</dd>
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
