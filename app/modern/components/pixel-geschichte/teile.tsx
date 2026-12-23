import { ArrowRight } from "lucide-react"
import { CTAButton } from "@/components/ui/cta-button"
import { EXAMPLE_BILL_PDF_URL, ROUTES } from "@/lib/constants"
import { PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { cn } from "@/lib/utils"

/** Inline-Styles, die eigene CSS-Variablen setzen */
export type Vars = React.CSSProperties & Record<`--${string}`, string | number>

export const UEBERSCHRIFT = "text-[clamp(2rem,3.8vw,3.375rem)] font-bold leading-[1.05] tracking-[-0.035em] text-balance"
export const FLIESSTEXT = "max-w-[32em] text-lg leading-relaxed"

export const begrenzt = (wert: number) => Math.min(1, Math.max(0, wert))

interface AufrufeProps {
  onKlick?: (text: string) => void
  className?: string
  /** Statt der Preise führt der zweite Knopf zur Beispiel-Abrechnung */
  beispiel?: boolean
}

export function Aufrufe({ onKlick, className, beispiel = false }: AufrufeProps) {
  const zweiter = beispiel ? "Beispiel-Abrechnung ansehen" : "Preise ansehen"
  return (
    <div className={cn("flex flex-wrap gap-2.5 md:gap-3", className)}>
      <CTAButton
        size="default"
        text={PREVIEW_PHASE_COPY.ctaLabel}
        href={ROUTES.LOGIN}
        icon={ArrowRight}
        onClick={() => onKlick?.(PREVIEW_PHASE_COPY.ctaLabel)}
        className="h-12 bg-(--knopf) px-3.5 text-base text-(--licht-text) hover:bg-(--knopf-hover) md:h-13 md:px-7 md:text-lg"
      />
      <CTAButton
        size="default"
        variant="secondary"
        text={zweiter}
        {...(beispiel ? { href: EXAMPLE_BILL_PDF_URL, target: "_blank" as const, rel: "noopener noreferrer" } : { href: ROUTES.PRICING })}
        onClick={() => onKlick?.(zweiter)}
        className="h-12 border-transparent bg-(--zweitknopf) px-3.5 text-base text-(--schrift) hover:scale-100 hover:bg-(--zweitknopf-hover) hover:text-(--schrift) dark:border-transparent md:h-13 md:px-7 md:text-lg"
      />
    </div>
  )
}

/** Seitenkopf unter der Navigation: Überschrift, ein Satz und die beiden Aufrufe */
export function Kopf({ titel, beispiel, children }: { titel: string; beispiel?: boolean; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-6 pt-36 text-center md:px-10 md:pt-44">
      <h1 className="mx-auto max-w-[13em] text-[clamp(2.5rem,4.9vw,4.375rem)] font-extrabold leading-[1.02] tracking-[-0.045em] text-balance">{titel}</h1>
      <p className="mx-auto mt-5 max-w-[34em] text-lg leading-relaxed text-balance text-(--schrift-leise) md:text-xl">{children}</p>
      <Aufrufe className="mt-8 justify-center" beispiel={beispiel} />
    </div>
  )
}
