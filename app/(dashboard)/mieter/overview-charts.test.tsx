import { render, screen } from '@testing-library/react';
import NebenkostenTrendCard from './overview-charts';

// Recharts ersetzt: geprüft wird nur, dass das Flächendiagramm die Einmal-Animation (useAnimateOnce) bekommt
const mockAreaProps: Array<Record<string, unknown>> = [];
jest.mock('recharts', () => ({
  AreaChart: ({ children }: { children: React.ReactNode }) => <svg data-testid="area-chart">{children}</svg>,
  Area: (props: Record<string, unknown>) => {
    mockAreaProps.push(props);
    return null;
  },
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const trend = [
  { name: 'Jan', amount: 100 },
  { name: 'Feb', amount: 120 },
];


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe('NebenkostenTrendCard', () => {
  beforeEach(() => {
    mockAreaProps.length = 0;
  });

  it('zeichnet das Flächendiagramm mit Einmal-Animation (Start- und Ende-Callbacks)', () => {
    render(<NebenkostenTrendCard trend={trend} selectedTimeframe="1" onTimeframeChange={jest.fn()} />);

    expect(screen.getByTestId('area-chart')).toBeInTheDocument();
    expect(mockAreaProps.length).toBeGreaterThan(0);
    const area = mockAreaProps[0];
    expect(area.isAnimationActive).toBe(true);
    expect(area.onAnimationStart).toEqual(expect.any(Function));
    expect(area.onAnimationEnd).toEqual(expect.any(Function));
  });
});
