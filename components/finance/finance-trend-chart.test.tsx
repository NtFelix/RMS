import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { FinanceTrendChart } from './finance-trend-chart';

// Alle Daten sind synthetisch. recharts wird durch Platzhalter ersetzt, die die Animations-Props der Flächen zeigen.
const mockAreas: Record<string, any> = {};
jest.mock('recharts', () => {
  const React = require('react');
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Pass, AreaChart: ({ children }: { children?: React.ReactNode }) => <svg>{children}</svg>,
    Area: function Area(props: any) {
      mockAreas[props.dataKey] = props;
      return <g data-testid={`area-${props.dataKey}`} data-animating={String(props.isAnimationActive)} />;
    },
    XAxis: () => null, YAxis: () => null, CartesianGrid: () => null, Legend: () => null, Tooltip: () => null,
  };
});

const data = [
  { name: 'Jan 25', fullName: 'Januar 2025', Einnahmen: 1000, Ausgaben: 400 },
  { name: 'Feb 25', fullName: 'Februar 2025', Einnahmen: 1100, Ausgaben: 300 },
];


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe('FinanceTrendChart', () => {
  it('animiert beide Flächen beim ersten Erscheinen und danach nicht mehr (z. B. bei Größenänderung)', async () => {
    const { rerender } = render(<FinanceTrendChart data={data} />);

    expect(screen.getByTestId('area-Einnahmen')).toHaveAttribute('data-animating', 'true');
    expect(screen.getByTestId('area-Ausgaben')).toHaveAttribute('data-animating', 'true');

    await act(async () => {
      mockAreas.Einnahmen.onAnimationStart();
      mockAreas.Einnahmen.onAnimationEnd();
      await Promise.resolve();
    });
    // Neue Daten (anderer Zeitraum): kein erneutes Aufbauen
    rerender(<FinanceTrendChart data={data.slice(0, 1)} />);

    expect(screen.getByTestId('area-Einnahmen')).toHaveAttribute('data-animating', 'false');
    expect(screen.getByTestId('area-Ausgaben')).toHaveAttribute('data-animating', 'false');
  });
});
