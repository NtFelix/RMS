"use client"

import { trackFAQQuestionExpanded } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import seite from "../pixel-geschichte/seite.module.css"
import { FLIESSTEXT, UEBERSCHRIFT } from "../pixel-geschichte/stil"
import { faqItems } from "./faq-eintraege"
import styles from "./preis-geschichte.module.css"

export function FAQ() {
  return (
    <section id="faq" className={cn(seite.abschnitt, seite.grund2)}>
      <div className={cn(seite.breite, seite.zwei, seite.oben)}>
        <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Bevor Sie einziehen</h2>
        <div>
          {faqItems.map(({ question, answer }, i) => (
            <details key={question} open={i === 0} className={styles.frage}>
              <summary onClick={(e) => !(e.currentTarget.parentElement as HTMLDetailsElement).open && trackFAQQuestionExpanded(question, i)}>{question}</summary>
              <p className={cn(FLIESSTEXT, "pb-6 text-pretty text-(--schrift-leise)")}>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
