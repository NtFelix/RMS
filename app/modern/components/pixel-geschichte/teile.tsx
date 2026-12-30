import { ArrowRight } from "lucide-react"
import { CTAButton } from "@/components/ui/cta-button"
import { EXAMPLE_BILL_PDF_URL, ROUTES } from "@/lib/constants"
import { PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { cn } from "@/lib/utils"

export interface Knopf {
  text: string
  href: string
}

interface AufrufeProps {
  onKlick?: (text: string) => void
  className?: string
  /** Statt der Preise führt der zweite Knopf zur Beispiel-Abrechnung */
  beispiel?: boolean
  /** Ersetzt den gelben Knopf */
  erster?: Knopf
  /** Ersetzt den zweiten Knopf */
  zweiter?: Knopf
}

const KOSTENLOS: Knopf = { text: PREVIEW_PHASE_COPY.ctaLabel, href: ROUTES.LOGIN }
const PREISE: Knopf = { text: "Preise ansehen", href: ROUTES.PRICING }
const BEISPIEL: Knopf = { text: "Beispiel-Abrechnung ansehen", href: EXAMPLE_BILL_PDF_URL }

export function Aufrufe({ onKlick, className, beispiel = false, erster = KOSTENLOS, zweiter = beispiel ? BEISPIEL : PREISE }: AufrufeProps) {
  return (
    <div className={cn("flex flex-wrap gap-2.5 md:gap-3", className)}>
      <CTAButton
        size="default"
        text={erster.text}
        href={erster.href}
        icon={ArrowRight}
        onClick={() => onKlick?.(erster.text)}
        className="h-12 bg-(--knopf) px-3.5 text-base text-(--licht-text) hover:bg-(--knopf-hover) md:h-13 md:px-7 md:text-lg"
      />
      <CTAButton
        size="default"
        variant="secondary"
        text={zweiter.text}
        href={zweiter.href}
        {...(zweiter.href.startsWith("http") && { target: "_blank" as const, rel: "noopener noreferrer" })}
        onClick={() => onKlick?.(zweiter.text)}
        className="h-12 border-transparent bg-(--zweitknopf) px-3.5 text-base text-(--schrift) hover:scale-100 hover:bg-(--zweitknopf-hover) hover:text-(--schrift) dark:border-transparent md:h-13 md:px-7 md:text-lg"
      />
    </div>
  )
}

interface KopfProps extends Omit<AufrufeProps, "className"> {
  titel: React.ReactNode
  children: React.ReactNode
  /** Steht statt der beiden Aufrufe unter dem Satz */
  statt?: React.ReactNode
}

/** Seitenkopf unter der Navigation: Überschrift, ein Satz und die beiden Aufrufe */
export function Kopf({ titel, children, statt, ...aufrufe }: KopfProps) {
  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-6 pt-36 text-center md:px-10 md:pt-44">
      <h1 className="mx-auto max-w-[13em] text-[clamp(2.5rem,4.9vw,4.375rem)] font-extrabold leading-[1.02] tracking-[-0.045em] text-balance">{titel}</h1>
      <p className="mx-auto mt-5 max-w-[34em] text-lg leading-relaxed text-balance text-(--schrift-leise) md:text-xl">{children}</p>
      {statt ?? <Aufrufe className="mt-8 justify-center" {...aufrufe} />}
    </div>
  )
}
