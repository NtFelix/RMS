import { PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase';

// Shared server-safe FAQ items for both the interactive FAQ component and FAQPage JSON-LD markup.
// Kept outside `'use client'` modules so Server Components receive the real array instead of a client reference.
export const faqItems = [
    {
        question: "Kann ich meinen Plan jederzeit ändern?",
        answer: "Ja, Sie können Ihren Plan jederzeit anpassen. Upgrades werden sofort wirksam und erhöhen Ihre Limits direkt. Downgrades werden zum Ende des aktuellen Abrechnungszeitraums wirksam."
    },
    {
        question: "Gibt es eine kostenlose Testphase?",
        answer: PREVIEW_PHASE_COPY.faq.trial
    },
    {
        question: "Welche Zahlungsmethoden werden akzeptiert?",
        answer: PREVIEW_PHASE_COPY.faq.payment
    },
    {
        question: "Was passiert, wenn ich das Limit für Wohneinheiten erreiche?",
        answer: PREVIEW_PHASE_COPY.faq.unitLimit
    }
];
