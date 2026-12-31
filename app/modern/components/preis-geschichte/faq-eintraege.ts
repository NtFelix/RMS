import { PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"

/** Fragen der Preisseite. Dieselben Texte stehen als strukturierte Daten im Seitenkopf (app/(landing)/preise/layout.tsx). */
export const faqItems = [
  { question: "Welche Zahlungsmethoden werden akzeptiert?", answer: PREVIEW_PHASE_COPY.faq.payment },
  { question: "Gibt es eine kostenlose Testphase?", answer: PREVIEW_PHASE_COPY.faq.trial },
  { question: "Was passiert, wenn ich das Limit für Wohneinheiten erreiche?", answer: PREVIEW_PHASE_COPY.faq.unitLimit },
  {
    question: "Kann ich im kostenlosen Tarif Dokumente ablegen?",
    answer: "Nein, die Dokumentenablage gehört zu den bezahlten Tarifen. Alle anderen Funktionen sind auch im kostenlosen Tarif dabei.",
  },
  {
    question: "Kann ich meinen Tarif jederzeit ändern?",
    answer: "Ja. Ein größerer Tarif gilt sofort, ein kleinerer ab dem Ende des laufenden Abrechnungszeitraums.",
  },
]
