import { renderToString } from 'react-dom/server'
import { render, screen } from '@testing-library/react'
import { ApartmentsRentPerSqmBarChart } from './dashboard-charts'

// recharts selbst ist hier nicht Gegenstand: die Stubs reichen die Props des Balkens an den Test durch
const mockBarProps = jest.fn()
jest.mock('recharts', () => {
  const Passthrough = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  return {
    ResponsiveContainer: Passthrough,
    BarChart: ({ children }: { children?: React.ReactNode }) => <div data-testid="bar-chart">{children}</div>,
    Bar: (props: Record<string, unknown>) => {
      mockBarProps(props)
      return null
    },
    Cell: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    PieChart: Passthrough,
    Pie: Passthrough,
    Legend: () => null,
  }
})

const apartments = [
  { id: '1', groesse: 40, miete: 600, status: 'frei' },
  { id: '2', groesse: 80, miete: 1200, status: 'vermietet' },
]


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe('ApartmentsRentPerSqmBarChart', () => {
  beforeEach(() => mockBarProps.mockClear())

  it('draws the chart in the very first render, without a mounted gate or spinner (it only loads client-side via next/dynamic)', () => {
    // renderToString führt keine Effekte aus: ein mounted-Gate würde hier nur den Spinner liefern
    const html = renderToString(<ApartmentsRentPerSqmBarChart apartments={apartments} />)

    expect(html).toContain('data-testid="bar-chart"')
    expect(html).not.toContain('animate-spin')
  })

  it('animates the bars only the first time (useAnimateOnce), not on every resize', () => {
    render(<ApartmentsRentPerSqmBarChart apartments={apartments} />)

    const props = mockBarProps.mock.calls[0][0]
    expect(props.isAnimationActive).toBe(true)
    expect(props.onAnimationStart).toEqual(expect.any(Function))
    expect(props.onAnimationEnd).toEqual(expect.any(Function))
  })

  it('shows the empty message without data', () => {
    render(<ApartmentsRentPerSqmBarChart apartments={[]} />)

    expect(screen.getByText('Keine Daten erfasst.')).toBeInTheDocument()
  })
})
