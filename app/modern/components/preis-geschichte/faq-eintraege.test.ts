import { faqItems } from './faq-eintraege';

describe('FAQ copy in the preview phase', () => {
  const answerTo = (fragment: string) =>
    faqItems.find((item) => item.question.includes(fragment))?.answer ?? '';

  it('describes the free preview phase instead of a 14-day trial', () => {
    const answer = answerTo('kostenlose Testphase');
    expect(answer).toContain('kostenlose Vorschau-Phase');
    expect(answer).not.toContain('14-tägige');
  });

  it('states that no payment method is needed instead of listing Visa/Mastercard/SEPA', () => {
    const answer = answerTo('Zahlungsmethoden');
    expect(answer).toBe(
      'Während der Vorschau-Phase ist Mietevo kostenlos nutzbar; eine Zahlungsmethode ist nicht erforderlich.'
    );
    expect(answer).not.toMatch(/Visa|Mastercard|SEPA/);
  });

  it('ties the unit limit to the 25 free apartments of the preview phase', () => {
    const answer = answerTo('Limit für Wohneinheiten');
    expect(answer).toContain('25 Wohnungen');
    expect(answer).toContain('noch nicht buchbar');
  });
});
