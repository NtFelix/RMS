import { act, render } from "@testing-library/react";
import { TenantFluctuationChart } from "./tenant-fluctuation-chart";

// recharts wird gemockt: wir prüfen nur die Props, die das Diagramm an Bar/YAxis gibt.
const barProps: Array<Record<string, unknown>> = [];
const yAxisProps: Array<Record<string, unknown>> = [];
let barChartRenders = 0;

jest.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: React.ReactNode }) => {
    barChartRenders += 1;
    return <div>{children}</div>;
  },
  Bar: (props: Record<string, unknown>) => {
    barProps.push(props);
    return null;
  },
  YAxis: (props: Record<string, unknown>) => {
    yAxisProps.push(props);
    return null;
  },
  XAxis: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
  Tooltip: () => null,
}));

jest.mock("@/components/ui/chart", () => ({
  ChartContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ChartTooltip: () => null,
  ChartTooltipContent: () => null,
}));

const data = [{ month: "Jan", einzüge: 1, auszüge: 0 }];


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe("TenantFluctuationChart", () => {
  let resizeCallback: ((entries: Array<{ contentRect: { height: number } }>) => void) | undefined;

  beforeEach(() => {
    barProps.length = 0;
    yAxisProps.length = 0;
    barChartRenders = 0;
    resizeCallback = undefined;
    global.ResizeObserver = class {
      constructor(cb: typeof resizeCallback) {
        resizeCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  const last = () => barProps[barProps.length - 1];

  it("animiert beim ersten Erscheinen und danach nicht mehr", async () => {
    render(<TenantFluctuationChart data={data} />);
    expect(last().isAnimationActive).toBe(true);

    await act(async () => {
      (last().onAnimationEnd as () => void)();
      await Promise.resolve();
    });
    expect(last().isAnimationActive).toBe(false);
  });

  it("leitet tickCount aus der Containerhöhe ab (mindestens 3) und rendert bei gleichem Wert nicht neu", () => {
    render(<TenantFluctuationChart data={data} />);
    const tick = () => yAxisProps[yAxisProps.length - 1].tickCount;

    act(() => resizeCallback!([{ contentRect: { height: 400 } }]));
    expect(tick()).toBe(8);
    const rendersAfterFirst = barChartRenders;

    // Höhen 401..449 ergeben alle floor(h/50) = 8: React bricht den No-op-setState ab,
    // das ist Verhalten von React, nicht des Guards (der Guard ist nur kosmetisch).
    for (let h = 401; h < 450; h += 12) {
      act(() => resizeCallback!([{ contentRect: { height: h } }]));
    }
    expect(barChartRenders).toBe(rendersAfterFirst);

    act(() => resizeCallback!([{ contentRect: { height: 500 } }]));
    expect(tick()).toBe(10);
    expect(barChartRenders).toBeGreaterThan(rendersAfterFirst);

    act(() => resizeCallback!([{ contentRect: { height: 80 } }]));
    expect(tick()).toBe(3);
  });
});
