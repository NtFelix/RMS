import React from 'react';
import { renderToString } from 'react-dom/server';
import { fireEvent, render, screen } from '@testing-library/react';

// recharts misst in jsdom keine Größe: Pie/Cell durch einfache Elemente ersetzen, die Hover-Props durchreichen.
jest.mock('recharts', () => {
  const React = require('react');
  return {
    ResponsiveContainer: ({ children }: any) => <div data-testid="container">{children}</div>,
    PieChart: ({ children }: any) => <div>{children}</div>,
    Pie: ({ children, onMouseEnter, onMouseLeave }: any) => (
      <div>
        {React.Children.map(children, (child: any, i: number) => (
          <div
            data-testid={`sector-${i}`}
            onMouseEnter={() => onMouseEnter?.({}, i)}
            onMouseLeave={() => onMouseLeave?.()}
          >
            {child}
          </div>
        ))}
      </div>
    ),
    Cell: ({ style, className }: any) => <span data-testid="cell" style={style} className={className} />,
    Legend: () => null,
    Tooltip: () => null,
    BarChart: () => null,
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
  };
});

import { BaseDonutChart } from './dashboard-charts';

const data = [
  { name: 'A', value: 10 },
  { name: 'B', value: 20 },
];

describe('BaseDonutChart', () => {
  it('rendert auf dem Server den Platzhalter statt des Diagramms', () => {
    const html = renderToString(<BaseDonutChart data={data} />);
    expect(html).toContain('animate-spin');
    expect(html).not.toContain('data-testid="container"');
  });

  it('zeigt nach dem Mount das Diagramm statt des Platzhalters', () => {
    const { container } = render(<BaseDonutChart data={data} />);
    expect(screen.getByTestId('container')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });

  it('nutzt beim Hover weder Scale-Klasse noch Transform, sondern Strich und Deckkraft', () => {
    render(<BaseDonutChart data={data} />);
    const cells = screen.getAllByTestId('cell');

    fireEvent.mouseEnter(screen.getByTestId('sector-0'));

    for (const cell of cells) {
      expect(cell.className).not.toMatch(/scale-/);
      expect(cell.getAttribute('style') ?? '').not.toMatch(/transform|scale/);
      expect(cell.getAttribute('style') ?? '').not.toMatch(/transition:\s*all/);
    }
    expect(cells[0].style.strokeWidth).toBe('3');
    expect(cells[0].style.opacity).toBe('1');
    expect(cells[1].style.opacity).toBe('0.7');

    fireEvent.mouseLeave(screen.getByTestId('sector-0'));
    expect(cells[0].style.strokeWidth).toBe('');
    expect(cells[0].style.stroke).toBe('');
    expect(cells[1].style.opacity).toBe('1');
  });

  it('zeigt bei leeren Daten die Leer-Meldung', () => {
    render(<BaseDonutChart data={[]} emptyMessage="Nichts da" />);
    expect(screen.getByText('Nichts da')).toBeInTheDocument();
  });
});
