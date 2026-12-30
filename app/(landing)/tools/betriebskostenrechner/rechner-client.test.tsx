import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { RechnerClient } from './rechner-client';

interface AxeResult {
  violations: Array<{ id: string; description: string }>;
}

describe('RechnerClient (4-Schritt-Assistent)', () => {
  it('startet auf Schritt 1 mit klickbarem Stepper und Live-Zwischenstand', () => {
    render(<RechnerClient />);

    expect(screen.getByRole('heading', { name: /1\. Objekt, Wohnung/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Objekt/i })).toHaveAttribute('aria-current', 'step');
    // 4 initiale Positionen: 1050 + 400 + 270 + 270 = 1.990,00 €
    expect(screen.getByTestId('live-vorschau')).toHaveTextContent('1.990,00');
  });

  it('führt durch alle 4 Schritte inkl. Quick-Add-Chips und berechnet Nachzahlung/Guthaben', async () => {
    const user = userEvent.setup();
    render(<RechnerClient />);

    // Schritt 1 -> Schritt 2
    await user.click(screen.getByRole('button', { name: /Weiter zu den Kosten/i }));
    expect(screen.getByRole('heading', { name: /2\. Umlagefähige Betriebskosten/i })).toBeInTheDocument();

    // Quick-Add-Chip „Gebäudeversicherung“ (+300 € -> 2.290,00 €) hinzufügen
    await user.click(screen.getByRole('button', { name: /Gebäudeversicherung/i }));
    expect(screen.getByTestId('live-vorschau')).toHaveTextContent('2.290,00');

    // Alle weiteren Chips hinzufügen -> 2.806,00 €
    await user.click(screen.getByRole('button', { name: /Hausmeister & Reinigung/i }));
    await user.click(screen.getByRole('button', { name: /Allgemeinstrom/i }));
    await user.click(screen.getByRole('button', { name: /Sonstige Betriebskosten/i }));
    expect(screen.getByTestId('live-vorschau')).toHaveTextContent('2.806,00');

    // Schritt 2 -> Schritt 3 (Vorauszahlungen)
    await user.click(screen.getByRole('button', { name: /Weiter zu Vorauszahlungen/i }));
    expect(screen.getByRole('heading', { name: /3\. Geleistete Vorauszahlungen/i })).toBeInTheDocument();

    // Schritt 3 -> Schritt 4 (Ergebnis: Nachzahlung 166,00 €)
    await user.click(screen.getByRole('button', { name: /Ergebnis berechnen/i }));
    expect(screen.getByText('Voraussichtliche Nachzahlung')).toBeInTheDocument();
    expect(screen.getByTestId('ergebnis-saldo')).toHaveTextContent('166,00');
    expect(screen.getByTestId('gesamtkosten-wohnung')).toHaveTextContent('2.806,00');
    expect(screen.getByTestId('summe-vorauszahlungen')).toHaveTextContent('2.640,00');

    // Direkt zurück zu Schritt 3 über Stepper-Nav und Vorauszahlung auf 300 € erhöhen -> Guthaben 794,00 €
    await user.click(screen.getByRole('button', { name: /Vorauszahlung/i }));
    const advanceInput = screen.getByLabelText('Monatliche Vorauszahlung');
    await user.clear(advanceInput);
    await user.type(advanceInput, '300');
    await user.click(screen.getByRole('button', { name: /Ergebnis berechnen/i }));

    expect(screen.getByText('Voraussichtliches Guthaben')).toBeInTheDocument();
    expect(screen.getByTestId('ergebnis-saldo')).toHaveTextContent('794,00');
  });

  it('unterstützt +/- Stepper, abweichende Nutzungsdauer per Datum, Zurücksetzen und Beispielwerte', async () => {
    const user = userEvent.setup();
    render(<RechnerClient />);

    // +/- Stepper für Personen in Wohnung (2 -> 3)
    await user.click(screen.getByRole('button', { name: 'Personen in Wohnung erhöhen' }));
    expect(screen.getByLabelText('Personen in Wohnung')).toHaveValue('3');

    // Abweichende Nutzungsdauer einblenden und verkürzen (Halbjahr: 181 Tage)
    await user.click(screen.getByLabelText(/Abweichende Nutzungsdauer/i));
    const nutzungBis = screen.getByLabelText('Nutzung bis');
    await user.clear(nutzungBis);
    await user.type(nutzungBis, '2025-06-30');
    expect(screen.getByText('181 Tage')).toBeInTheDocument();

    // Warnung bei 0 m² Gesamtfläche
    const areaInput = screen.getByLabelText('Gesamtfläche Gebäude');
    await user.clear(areaInput);
    await user.type(areaInput, '0');
    expect(screen.getByRole('alert')).toHaveTextContent('Gesamtfläche ist 0 m²');

    // Zurücksetzen & Beispielwerte
    await user.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(screen.getByTestId('live-vorschau')).toHaveTextContent('0,00');

    await user.click(screen.getByRole('button', { name: 'Beispielwerte' }));
    expect(screen.getByTestId('live-vorschau')).toHaveTextContent('1.990,00');
  });

  it('unterstützt das Entfernen einer Kostenposition und globales Umschalten des Umlageschlüssels', async () => {
    const user = userEvent.setup();
    render(<RechnerClient />);

    await user.click(screen.getByRole('button', { name: 'Betriebskosten' }));
    await user.click(screen.getByRole('button', { name: 'pro Wohnung' }));
    // 4 Positionen: (5600 + 1600 + 1080 + 1440) / 5 = 1.944,00 €
    expect(screen.getByTestId('live-vorschau')).toHaveTextContent('1.944,00');

    // Müllabfuhr entfernen -> taucht wieder als Quick-Add-Chip auf
    const removeButtons = screen.getAllByRole('button', { name: 'Müllabfuhr entfernen' });
    await user.click(removeButtons[0]);
    expect(screen.getByRole('button', { name: 'Müllabfuhr' })).toBeInTheDocument();
  });

  it('hat auf Schritt 1 und Schritt 4 keine A11y-Verstöße (jest-axe)', async () => {
    const user = userEvent.setup();
    const { container } = render(<RechnerClient />);

    const res1 = (await axe(container)) as AxeResult;
    expect(res1.violations).toEqual([]);

    await user.click(screen.getByRole('button', { name: /Ergebnis/i }));
    const res4 = (await axe(container)) as AxeResult;
    expect(res4.violations).toEqual([]);
  });
});
