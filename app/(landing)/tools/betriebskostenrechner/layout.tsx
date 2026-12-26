import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo/metadata';
import { BASE_URL, BRAND_NAME, ROUTES } from '@/lib/constants';
import { BreadcrumbJsonLd, FAQJsonLd, JsonLd } from '@/components/seo/json-ld';
import { BETRIEBSKOSTENRECHNER_FAQS } from './faq-data';

export const metadata: Metadata = pageMetadata.toolsBetriebskostenrechner;

const breadcrumbItems = [
  { name: 'Startseite', url: `${BASE_URL}${ROUTES.LANDING}` },
  {
    name: 'Betriebskostenrechner',
    url: `${BASE_URL}${ROUTES.TOOLS_BETRIEBSKOSTENRECHNER}`,
  },
];

const webApplicationSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: `${BRAND_NAME} Betriebskostenrechner`,
  url: `${BASE_URL}${ROUTES.TOOLS_BETRIEBSKOSTENRECHNER}`,
  applicationCategory: 'FinanceApplication',
  operatingSystem: 'Web Browser',
  browserRequirements: 'JavaScript',
  inLanguage: 'de-DE',
  isAccessibleForFree: true,
  description: pageMetadata.toolsBetriebskostenrechner.description,
  featureList: [
    'Berechnung umlagefähiger Betriebskosten nach § 2 BetrKV',
    'Flexible Umlageschlüssel: Fläche, Personen, Wohnung oder Verbrauch',
    'Anteilige Berechnung nach Nutzungstagen im Abrechnungszeitraum',
    'Sofortige Berechnung von Nachzahlung oder Guthaben und Kosten pro m²/Monat',
  ],
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'EUR',
  },
  provider: {
    '@type': 'Organization',
    name: BRAND_NAME,
    url: BASE_URL,
  },
};

export default function BetriebskostenrechnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbItems} />
      <FAQJsonLd faqs={BETRIEBSKOSTENRECHNER_FAQS} />
      <JsonLd data={webApplicationSchema} />
      {children}
    </>
  );
}
