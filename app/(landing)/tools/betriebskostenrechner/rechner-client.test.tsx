import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { RechnerClient } from './rechner-client';

interface AxeResult {
  violations: Array<{ id: string; description: string }>;
}

describe('RechnerClient', () => {
  it('rendert das vorbelegte Ergebnis sofort ohne Ladezustand', () => {
    render(<RechnerClient />);

    expect(screen.getByText('Voraussichtliche Nachzahlung')).toBeInTheDocument();
    expect(screen.getByTestId('ergebnis-saldo')).toHaveTextContent('166,00');
    expect(screen.getByTestId('gesamtkosten-wohnung')).toHaveTextContent('2.806,00');
    expect(screen.getByTestId('summe-vorauszahlungen')).toHaveTextContent('2.640,00');
  });

  it('aktualisiert Nachzahlung zu Guthaben bei höherer Vorauszahlung', async () => {
    const user = userEvent.setup();
    render(<RechnerClient />);

    const advanceInput = screen.getByLabelText('Monatliche Vorauszahlung');
    await user.clear(advanceInput);
    await user.type(advanceInput, '300');

    expect(screen.getByText('Voraussichtliches Guthaben')).toBeInTheDocument();
    expect(screen.getByTestId('summe-vorauszahlungen')).toHaveTextContent('3.600,00');
    expect(screen.getByTestId('ergebnis-saldo')).toHaveTextContent('794,00');
  });

  it('unterstützt das Umschalten des Umlageschlüssels pro Zeile und global', async () => {
    const user = userEvent.setup();
    render(<RechnerClient />);

    const heizungSelect = screen.getAllByLabelText('Umlageschlüssel')[0];
    await user.selectOptions(heizungSelect, 'wohnung');
    // 5600 / 5 = 1120 statt 1050 (+70 €)
    expect(screen.getByTestId('gesamtkosten-wohnung')).toHaveTextContent('2.876,00');

    await user.click(screen.getByRole('button', { name: 'pro Wohnung' }));
    // Alle 8 Positionen Summe Gebäudekosten: 13.920 / 5 = 2.784,00 €
    expect(screen.getByTestId('gesamtkosten-wohnung')).toHaveTextContent('2.784,00');
  });

  it('zeigt eine Warnung bei 0 m² Gesamtfläche und kann Werte zurücksetzen/neu laden', async () => {
    const user = userEvent.setup();
    render(<RechnerClient />);

    const areaInput = screen.getByLabelText('Gesamtfläche Gebäude');
    await user.clear(areaInput);
    await user.type(areaInput, '0');

    expect(screen.getByRole('alert')).toHaveTextContent('Gesamtfläche ist 0 m²');

    await user.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(screen.getByTestId('gesamtkosten-wohnung')).toHaveTextContent('0,00');

    await user.click(screen.getByRole('button', { name: 'Beispielwerte' }));
    expect(screen.getByTestId('ergebnis-saldo')).toHaveTextContent('166,00');
  });

  it('verarbeitet Kommazahlen und hat keine A11y-Verstöße', async () => {
    const user = userEvent.setup();
    const { container } = render(<RechnerClient />);

    const areaInput = screen.getByLabelText('Wohnungsfläche');
    await user.clear(areaInput);
    await user.type(areaInput, '75,5');

    expect(screen.getByTestId('gesamtkosten-wohnung')).not.toHaveTextContent('NaN');

    const results = (await axe(container)) as AxeResult;
    expect(results.violations).toEqual([]);
  });
});
