import { render, screen } from '@testing-library/react';
import BetriebskostenOverview from './overview-tab';

// Recharts ersetzt: geprüft wird, dass Flächen- und Balkendiagramm die Einmal-Animation (useAnimateOnce) bekommen
const mockAreaProps: Array<Record<string, unknown>> = [];
const mockBarProps: Array<Record<string, unknown>> = [];
jest.mock('recharts', () => ({
  AreaChart: ({ children }: { children: React.ReactNode }) => <svg data-testid="area-chart">{children}</svg>,
  Area: (props: Record<string, unknown>) => {
    mockAreaProps.push(props);
    return null;
  },
  BarChart: ({ children }: { children: React.ReactNode }) => <svg data-testid="bar-chart">{children}</svg>,
  Bar: (props: Record<string, unknown>) => {
    mockBarProps.push(props);
    return null;
  },
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
  // Tooltip rendert seinen Inhalt hier direkt, damit die Klassen geprüft werden können
  Tooltip: ({ content }: { content?: React.ReactElement | ((props: Record<string, unknown>) => React.ReactNode) }) => {
    if (!content) return null;
    const props = { active: true, label: '2024', payload: [{ value: 100, name: 'Haus A', color: '#000', payload: { total: 100, energyShare: 50, operationalShare: 50, energy: 50, operational: 50, displayTotal: '100 €' } }] };
    return <div data-testid="chart-tooltip">{typeof content === 'function' ? content(props) : null}{typeof content !== 'function' ? (content.type as (p: unknown) => React.ReactNode)(props) : null}</div>;
  },
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  // Donut-Diagramme (BaseDonutChart) werden hier nicht geprüft
  PieChart: () => null,
  Pie: () => null,
  Cell: () => null,
}));

jest.mock('@/utils/supabase/client', () => ({
  // Die Wohnungen kommen nie an: kein Zustandswechsel nach dem Rendern
  createClient: () => ({ from: () => ({ select: () => new Promise(() => {}) }) }),
}));

const stats = { totalCosts: 100, categoryTotals: { Strom: 100 }, housesCoverage: 100, uncoveredHouses: [] };

function renderOverview() {
  return render(
    <BetriebskostenOverview
      nebenkosten={[{
        id: 'n1', startdatum: '2024-01-01', enddatum: '2024-12-31', nebenkostenart: ['Strom'], betrag: [100],
        berechnungsart: ['pro Flaeche'], zaehlerkosten: null, zaehlerverbrauch: null, haeuser_id: 'h1',
        erstellt_von: 'u1', haus_name: 'Haus A', gesamt_flaeche: 100, anzahl_wohnungen: 1, anzahl_mieter: 1,
      }]}
      haeuser={[]}
      tenants={[]}
      finances={[]}
      stats={stats}
      onCreateForHouse={jest.fn()}
    />
  );
}


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe('BetriebskostenOverview', () => {
  beforeEach(() => {
    mockAreaProps.length = 0;
    mockBarProps.length = 0;
  });

  it('zeichnet Flächen- und Balkendiagramm mit Einmal-Animation (Start- und Ende-Callbacks)', () => {
    renderOverview();

    expect(screen.getByTestId('area-chart')).toBeInTheDocument();
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    expect(mockAreaProps.length).toBeGreaterThan(0);
    [...mockAreaProps, ...mockBarProps].forEach((series) => {
      expect(series.isAnimationActive).toBe(true);
      expect(series.onAnimationStart).toEqual(expect.any(Function));
      expect(series.onAnimationEnd).toEqual(expect.any(Function));
    });
    expect(mockBarProps).toHaveLength(2);
  });

  it('zeigt die Tooltips deckend ohne Backdrop-Blur', () => {
    const { container } = renderOverview();

    const tooltips = screen.getAllByTestId('chart-tooltip');
    expect(tooltips.length).toBeGreaterThan(0);
    tooltips.forEach((tooltip) => expect(tooltip.innerHTML).not.toMatch(/backdrop-blur|bg-white\/95|transition-all/));
    expect(container.innerHTML).not.toMatch(/backdrop-blur|hover:scale|transition-transform|transition-all/);
  });
});
