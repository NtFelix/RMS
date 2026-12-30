import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  ChevronDown,
  FileCheck2,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ROUTES } from '@/lib/constants';
import { PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase';
import { BETRIEBSKOSTENRECHNER_FAQS } from './faq-data';
import { RechnerClient } from './rechner-client';

export default function BetriebskostenrechnerPage() {
  return (
    <div className="bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 sm:pt-28 sm:pb-24 space-y-20">
        {/* Breadcrumb + zentrierter Hero (fokussiert auf den Stepper darunter) */}
        <header className="max-w-3xl mx-auto text-center space-y-5">
          <nav
            aria-label="Brotkrümelnavigation"
            className="text-sm text-muted-foreground flex justify-center print:hidden"
          >
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href={ROUTES.LANDING} className="hover:text-foreground transition-colors">
                  Startseite
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-foreground font-medium">
                Betriebskostenrechner
              </li>
            </ol>
          </nav>

          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            Kostenlos, ohne Anmeldung – Ihre Daten bleiben lokal im Browser
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground leading-tight">
            Betriebskostenrechner für Wohnung &amp; Haus
          </h1>

          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            Berechnen Sie umlagefähige Betriebskosten nach § 2 BetrKV in vier klaren Schritten –
            inklusive Umlageschlüssel, zeitanteiliger Berechnung und direkter Einordnung pro m².
          </p>
        </header>

        {/* Geführter 4-Schritt-Rechner */}
        <section aria-label="Interaktiver Betriebskostenrechner">
          <RechnerClient />
        </section>

        {/* Kompakter Ratgeber */}
        <section className="space-y-8 print:hidden" aria-labelledby="ratgeber-heading">
          <div className="max-w-3xl space-y-2">
            <h2 id="ratgeber-heading" className="text-2xl sm:text-3xl font-bold tracking-tight">
              Kompakter Ratgeber zur Berechnung der Betriebskosten
            </h2>
            <p className="text-muted-foreground">
              Die wichtigsten Grundlagen für Vermieter und Mieter im Überblick.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="rounded-2xl border-border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  Umlagefähige Kosten (§ 2 BetrKV)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed space-y-2">
                <p>
                  Auf Mieter umgelegt werden dürfen nur laufende Kosten, die im Mietvertrag
                  vereinbart und in der Betriebskostenverordnung (§ 2 BetrKV) genannt sind – etwa
                  Grundsteuer, Wasser, Heizung, Müllabfuhr, Gebäudeversicherung, Hausmeister und
                  Allgemeinstrom.
                </p>
                <p>
                  <strong className="text-foreground font-medium">Nicht umlagefähig</strong> sind
                  insbesondere Verwaltungskosten sowie Reparatur- und Instandhaltungskosten.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Scale className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  Umlageschlüssel in der Praxis
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed space-y-2">
                <p>
                  Fehlt im Mietvertrag eine besondere Vereinbarung, gilt nach § 556a Abs. 1 BGB
                  die <strong className="text-foreground font-medium">Wohnfläche (m²)</strong>.
                  Alternativ werden Kosten häufig nach Personen, Wohneinheiten oder direktem
                  Verbrauch verteilt.
                </p>
                <p>
                  Hinweis: Für zentrale Heiz- und Warmwasseranlagen schreibt die
                  Heizkostenverordnung in der Regel eine gemischte Abrechnung nach Verbrauch
                  (50–70 %) und Fläche (30–50 %) vor.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  Frist nach § 556 Abs. 3 BGB
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed space-y-2">
                <p>
                  Die Betriebskostenabrechnung muss dem Mieter spätestens{' '}
                  <strong className="text-foreground font-medium">12 Monate nach Ende</strong> des
                  Abrechnungszeitraums zugehen.
                </p>
                <p>
                  Danach sind Nachforderungen grundsätzlich ausgeschlossen, sofern der Vermieter die
                  Verspätung nicht zu vertreten hat. Besteht ein Guthaben, bleibt der
                  Auszahlungsanspruch des Mieters bestehen.
                </p>
              </CardContent>
            </Card>
          </div>

          <p className="text-xs text-muted-foreground rounded-xl border border-border bg-card px-4 py-3 max-w-4xl">
            <strong className="text-foreground font-medium">Rechtlicher Hinweis:</strong> Dieser
            Betriebskostenrechner dient ausschließlich der unverbindlichen Orientierung und
            ersetzt keine Rechts- oder Steuerberatung. Verbindlich sind stets die Regelungen im
            jeweiligen Mietvertrag sowie die geltenden gesetzlichen Bestimmungen.
          </p>
        </section>

        {/* FAQ (1:1 passend zu FAQJsonLd in layout.tsx) */}
        <section className="max-w-3xl space-y-6 print:hidden" aria-labelledby="faq-heading">
          <div className="space-y-2">
            <h2 id="faq-heading" className="text-2xl sm:text-3xl font-bold tracking-tight">
              Häufig gestellte Fragen zum Betriebskostenrechner
            </h2>
            <p className="text-muted-foreground">
              Antworten rund um Umlageschlüssel, Fristen und umlagefähige Nebenkosten.
            </p>
          </div>

          <div className="space-y-3">
            {BETRIEBSKOSTENRECHNER_FAQS.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-2xl border border-border bg-card open:border-primary/25 transition-colors"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-left font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  <span>{faq.question}</span>
                  <ChevronDown
                    className="w-5 h-5 text-muted-foreground shrink-0 transition-transform duration-200 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed">
                  {faq.answer}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* Interne Verlinkung / CTA */}
        <section
          aria-labelledby="cta-heading"
          className="rounded-3xl border border-border bg-card p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 print:hidden"
        >
          <div className="space-y-2 max-w-2xl">
            <h2 id="cta-heading" className="text-2xl font-bold tracking-tight">
              Von der Berechnung zur fertigen Betriebskostenabrechnung
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
              Sie möchten Betriebskostenabrechnungen für mehrere Wohnungen nicht mehr manuell in
              Tabellen pflegen? Mit Mietevo erfassen Sie Zählerstände, verteilen Kosten automatisch
              nach Umlageschlüssel und exportieren fertige PDF-Abrechnungen.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Button asChild size="lg" className="rounded-xl min-h-11">
              <Link href={ROUTES.REGISTER}>
                {PREVIEW_PHASE_COPY.ctaLabel}
                <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-xl min-h-11">
              <Link href={ROUTES.FEATURES_BETRIEBSKOSTEN}>Mehr zur Software</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="rounded-xl min-h-11">
              <Link href={ROUTES.PRICING}>Preise ansehen</Link>
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
