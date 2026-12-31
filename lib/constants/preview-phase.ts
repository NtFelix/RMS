/**
 * Vorschau-Phase: Solange nur der kostenlose Tarif nutzbar ist, passen die Texte der öffentlichen
 * Seite (Preise, FAQ, Funktionsseiten) dazu. Alle betroffenen Texte stehen hier in beiden Varianten
 * nebeneinander, damit der Release eine Ein-Zeilen-Änderung bleibt.
 *
 * Release-Checkliste (siehe Notion "Release-Vorbereitung: Stripe-Status und Vorschau-Texte"):
 * 1. Stripe: `status` der bezahlten Produkte von `preview` auf `active` setzen.
 * 2. Hier `IS_PREVIEW_PHASE` auf `false` setzen.
 * 3. Die Texttests (preis-geschichte/index.test.tsx, preis-geschichte/faq-eintraege.test.ts) prüfen die Vorschau-Texte und müssen dabei auf die Release-Texte angepasst werden.
 */
export const IS_PREVIEW_PHASE = true;

const pick = <T>(preview: T, release: T): T => (IS_PREVIEW_PHASE ? preview : release);

/** Kostenlose Wohnungen im Free-Tarif während der Vorschau-Phase. */
export const PREVIEW_FREE_UNIT_LIMIT = 25;

export const PREVIEW_PHASE_COPY = {
  /** Seitenkopf der Preisseite. */
  preisseite: {
    titel: pick(`Für bis zu ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen zahlen Sie heute nichts`, 'Ihr Haus wächst, der Preis geht mit'),
    satz: pick(
      'In der Vorschau-Phase ist Mietevo kostenlos. Der Regler zeigt, was danach kommen könnte.',
      'Der Regler zeigt, welcher Tarif zu Ihren Wohnungen passt.'
    ),
  },

  /** Hinweis unter den Plan-Karten. */
  pricingNote: pick(
    'In der Vorschau-Phase ist Mietevo kostenlos. Eine Zahlungsmethode ist nicht nötig.',
    'Alle Pläne beinhalten eine 14-tägige kostenlose Testversion. Keine Kreditkarte erforderlich.'
  ),

  /** Satz über dem Aufruf am Ende der Wohnungsverwaltung. */
  unitsNote: pick(
    `In der Vorschau-Phase verwalten Sie bis zu ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos. Eine Zahlungsmethode ist nicht nötig.`,
    'Testen Sie alle Funktionen 14 Tage kostenlos. Eine Kreditkarte ist nicht nötig.'
  ),

  /** Button-Text der Call-to-Actions auf den Funktionsseiten. */
  ctaLabel: pick('Kostenlos nutzen', '14 Tage kostenlos testen'),

  /** Letzter Satz der Beschreibung in Suchergebnissen und strukturierten Daten. */
  seo: pick('Aktuell kostenlos nutzbar, keine Kreditkarte erforderlich.', '14 Tage kostenlos testen!'),

  faq: {
    trial: pick(
      `Aktuell läuft eine kostenlose Vorschau-Phase: Sie können Mietevo im kostenlosen Tarif mit bis zu ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen nutzen. Eine Zahlungsmethode ist nicht erforderlich.`,
      'Ja, wir bieten eine 14-tägige kostenlose Testphase für alle Pläne an. Sie können alle Funktionen uneingeschränkt testen, bevor Sie sich entscheiden.'
    ),
    payment: pick(
      'Während der Vorschau-Phase ist Mietevo kostenlos nutzbar; eine Zahlungsmethode ist nicht erforderlich.',
      'Wir akzeptieren alle gängigen Kreditkarten (Visa, Mastercard) sowie SEPA-Lastschriftverfahren.'
    ),
    unitLimit: pick(
      `In der Vorschau-Phase sind im kostenlosen Tarif bis zu ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen enthalten. Kostenpflichtige Tarife mit höheren Limits sind noch nicht buchbar; sobald sie verfügbar sind, können Sie einfach upgraden.`,
      'Wenn Sie das Limit Ihres aktuellen Plans erreichen, werden Sie benachrichtigt. Sie können dann ganz einfach auf den nächsthöheren Plan upgraden, um weitere Einheiten hinzuzufügen.'
    ),
  },
} as const;
