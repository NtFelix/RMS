export interface BetriebskostenFAQItem {
  question: string;
  answer: string;
}

export const BETRIEBSKOSTENRECHNER_FAQS: BetriebskostenFAQItem[] = [
  {
    question: 'Welche Kosten dürfen als Betriebskosten umgelegt werden?',
    answer:
      'Umlagefähig sind ausschließlich die in § 2 der Betriebskostenverordnung (BetrKV) aufgeführten laufenden Kosten – sofern dies im Mietvertrag vereinbart wurde. Dazu gehören unter anderem Grundsteuer, Wasser und Abwasser, Heizung und Warmwasser, Müllabfuhr, Gebäudeversicherung, Hausmeister, Gebäudereinigung, Allgemeinstrom sowie sonstige vereinbarte Betriebskosten.',
  },
  {
    question: 'Welche Kosten sind nicht umlagefähig?',
    answer:
      'Nicht auf Mieter umgelegt werden dürfen Verwaltungskosten (z. B. Hausverwaltung, Kontoführung, Porto) sowie Instandhaltungs- und Instandsetzungskosten (z. B. Reparaturen an Dach, Heizung oder Fassade).',
  },
  {
    question: 'Welcher Umlageschlüssel gilt, wenn im Mietvertrag nichts vereinbart ist?',
    answer:
      'Nach § 556a Abs. 1 BGB werden Betriebskosten grundsätzlich nach dem Anteil der Wohnfläche umgelegt, sofern nichts anderes vereinbart ist. Bei erfasstem Verbrauch (z. B. Heizung und Warmwasser nach Heizkostenverordnung) gelten die verbrauchsabhängigen Regeln. Typische Alternativen im Mietvertrag sind die Verteilung nach Personenzahl oder pro Wohneinheit.',
  },
  {
    question: 'Wie werden Betriebskosten bei Ein- oder Auszug unterjährig berechnet?',
    answer:
      'Zieht ein Mieter während des Abrechnungszeitraums ein oder aus, werden zeitabhängige Kosten anteilig nach Nutzungstagen im Verhältnis zur Gesamtdauer des Abrechnungszeitraums (z. B. 180 von 365 Tagen) verteilt. Verbrauchsabhängige Positionen werden direkt anhand der abgelesenen Zählerstände zum Übergabetag zugeordnet.',
  },
  {
    question: 'Welche Abrechnungsfrist gilt nach § 556 Abs. 3 BGB?',
    answer:
      'Vermieter müssen die Betriebskostenabrechnung spätestens zwölf Monate nach Ende des jeweiligen Abrechnungszeitraums beim Mieter zustellen. Geht die Abrechnung erst nach Ablauf dieser Frist zu, sind Nachforderungen grundsätzlich ausgeschlossen, sofern der Vermieter die Verspätung nicht unverschuldet zu vertreten hat. Guthaben müssen weiterhin ausgezahlt werden.',
  },
  {
    question: 'Werden meine Eingaben im Betriebskostenrechner gespeichert?',
    answer:
      'Nein. Die gesamte Berechnung läuft ausschließlich lokal in Ihrem Browser. Es werden keine Eingaben an einen Server übertragen, gespeichert oder mit einem Konto verknüpft.',
  },
];
