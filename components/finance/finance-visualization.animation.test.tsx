import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { FinanceVisualization } from './finance-visualization';

// Alle Daten sind synthetisch. recharts wird durch Platzhalter ersetzt, die die Animations-Props sichtbar machen:
// geprüft wird, dass jedes Diagramm seinen eigenen "nur beim ersten Erscheinen animieren"-Zustand hat.
const mockProps: Record<string, any> = {};
jest.mock('recharts', () => {
  const React = require('react');
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Capture = (name: string) => function Captured(props: any) {
    mockProps[name] = props;
    return <div data-testid={name} data-animating={String(props.isAnimationActive)} />;
  };
  return {
    ResponsiveContainer: Pass, PieChart: Pass, LineChart: Pass, BarChart: Pass,
    Pie: Capture('pie'), Line: Capture('line'), Bar: Capture('bar'),
    XAxis: () => null, YAxis: () => null, CartesianGrid: () => null, Legend: () => null, Tooltip: () => null, Cell: () => null,
  };
});
jest.mock('@/components/ui/chart', () => ({
  ChartContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  ChartTooltip: () => null,
  ChartTooltipContent: () => null,
}));

const charts = {
  monthlyIncome: [{ month: 'Jan', einnahmen: 100 }],
  incomeExpenseRatio: [{ month: 'Jan', einnahmen: 100, ausgaben: 40 }],
  incomeByApartment: [{ name: 'Wohnung A', value: 100 }],
  expenseCategories: [{ name: 'Reinigung', value: 40 }],
};

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe('FinanceVisualization: Animation nur beim ersten Erscheinen', () => {
  beforeEach(() => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ charts }) })) as unknown as typeof fetch;
  });

  const renderVisualization = async () => {
    render(<FinanceVisualization finances={[]} summaryData={null} availableYears={[2024]} initialYear={2024} />);
    await flush();
  };

  it('animiert das Kreisdiagramm zuerst und stoppt nach dessen Ende', async () => {
    await renderVisualization();

    expect(screen.getByTestId('pie')).toHaveAttribute('data-animating', 'true');
    await act(async () => {
      mockProps.pie.onAnimationStart();
      mockProps.pie.onAnimationEnd();
      await Promise.resolve();
    });
    expect(screen.getByTestId('pie')).toHaveAttribute('data-animating', 'false');
  });

  it('jedes Diagramm hat seinen eigenen Zustand: ein fertiges Kreisdiagramm stoppt nicht die Linie der anderen Ansicht', async () => {
    await renderVisualization();
    await act(async () => {
      mockProps.pie.onAnimationStart();
      mockProps.pie.onAnimationEnd();
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: /Monatlich/ }));
    await flush();

    expect(screen.getByTestId('line')).toHaveAttribute('data-animating', 'true');
  });

  it('auch das Kategorien-Kreisdiagramm animiert beim ersten Erscheinen, unabhängig vom Kreisdiagramm der Wohnungen', async () => {
    await renderVisualization();
    await act(async () => {
      mockProps.pie.onAnimationStart();
      mockProps.pie.onAnimationEnd();
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kategorien/ }));
    await flush();

    expect(screen.getByTestId('pie')).toHaveAttribute('data-animating', 'true');
  });

  it('beide Balken eines Vergleichsdiagramms teilen sich einen Zustand', async () => {
    await renderVisualization();
    fireEvent.click(screen.getByRole('button', { name: /Vergleich/ }));
    await flush();

    expect(screen.getAllByTestId('bar').map((bar) => bar.dataset.animating)).toEqual(['true', 'true']);
    await act(async () => {
      mockProps.bar.onAnimationStart();
      mockProps.bar.onAnimationEnd();
      await Promise.resolve();
    });
    expect(screen.getAllByTestId('bar').map((bar) => bar.dataset.animating)).toEqual(['false', 'false']);
  });
});
