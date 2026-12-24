import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExportSection from './export-section';

const handleDataExport = jest.fn();
let isExporting = false;
jest.mock('@/hooks/useDataExport', () => ({ useDataExport: () => ({ isExporting, handleDataExport }) }));

const herunterladen = () => screen.getByRole('button', { name: /herunterladen|exportiere/i });

beforeEach(() => {
  handleDataExport.mockReset();
  isExporting = false;
});

describe('ExportSection', () => {
  it('exportiert ohne weitere Auswahl alle Bereiche und den gesamten Zeitraum', () => {
    render(<ExportSection />);
    fireEvent.click(herunterladen());

    expect(handleDataExport).toHaveBeenCalledWith({
      kategorien: ['objekte', 'mieter', 'finanzen', 'betriebskosten', 'zaehler', 'aufgaben'],
      format: 'csv',
      von: undefined,
      bis: undefined,
      zeitraumNach: 'eintrag',
      zuordnungen: true,
    });
  });

  it('übergibt abgewählte Bereiche und die abgeschalteten Zuordnungen', () => {
    render(<ExportSection />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mieter' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Zuordnungen mitexportieren' }));
    fireEvent.click(herunterladen());

    const anfrage = handleDataExport.mock.calls[0][0];
    expect(anfrage.kategorien).not.toContain('mieter');
    expect(anfrage.kategorien).toHaveLength(5);
    expect(anfrage.zuordnungen).toBe(false);
  });

  it('sperrt den Export ohne Bereich und erklärt warum', () => {
    render(<ExportSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Alle abwählen' }));

    expect(herunterladen()).toBeDisabled();
    expect(screen.getByText('Wählen Sie mindestens einen Bereich aus.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Alle auswählen' }));
    expect(herunterladen()).toBeEnabled();
  });

  it('übergibt den Zeitraum als ISO-Datum und sperrt ein Ende vor dem Beginn', async () => {
    render(<ExportSection />);
    const eingeben = (feld: string, wert: string) => {
      const input = screen.getByLabelText(feld);
      fireEvent.change(input, { target: { value: wert } });
      fireEvent.blur(input);
    };

    eingeben('Von (optional)', '01.03.2026');
    eingeben('Bis (optional)', '01.02.2026');
    expect(await screen.findByRole('alert')).toHaveTextContent('Das Enddatum liegt vor dem Startdatum.');
    expect(herunterladen()).toBeDisabled();

    eingeben('Bis (optional)', '31.03.2026');
    await waitFor(() => expect(herunterladen()).toBeEnabled());
    fireEvent.click(herunterladen());
    expect(handleDataExport.mock.calls[0][0]).toMatchObject({ von: '2026-03-01', bis: '2026-03-31' });
  });

  it('filtert auf Wunsch nach Erstellungsdatum und weist auf ungenaue Altdaten hin', () => {
    render(<ExportSection />);
    expect(screen.queryByText(/vor Juni 2026/)).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Zeitraum filtern nach' }), { key: 'ArrowDown' });
    fireEvent.click(screen.getByRole('option', { name: 'Erstellungsdatum in Mietevo' }));

    expect(screen.getByText(/vor Juni 2026/)).toBeInTheDocument();
    fireEvent.click(herunterladen());
    expect(handleDataExport.mock.calls[0][0]).toMatchObject({ zeitraumNach: 'erstellung' });
  });

  it('sperrt die Schaltfläche während des Exports', () => {
    isExporting = true;
    render(<ExportSection />);

    expect(herunterladen()).toBeDisabled();
  });
});
