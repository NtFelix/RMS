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

  it("animiert beim ersten Erscheinen und danach nicht mehr", () => {
    render(<TenantFluctuationChart data={data} />);
    expect(last().isAnimationActive).toBe(true);

    act(() => (last().onAnimationEnd as () => void)());
    expect(last().isAnimationActive).toBe(false);
  });

  it("rendert bei gleichem tickCount nicht erneut (kein No-op-Commit pro Resize-Schritt)", () => {
    render(<TenantFluctuationChart data={data} />);

    act(() => resizeCallback!([{ contentRect: { height: 400 } }]));
    expect(yAxisProps[yAxisProps.length - 1].tickCount).toBe(8);
    const rendersAfterFirst = barChartRenders;

    // Höhen 400..449 ergeben alle floor(h/50) = 8
    for (let h = 401; h < 450; h += 12) {
      act(() => resizeCallback!([{ contentRect: { height: h } }]));
    }
    expect(barChartRenders).toBe(rendersAfterFirst);

    act(() => resizeCallback!([{ contentRect: { height: 500 } }]));
    expect(yAxisProps[yAxisProps.length - 1].tickCount).toBe(10);
    expect(barChartRenders).toBeGreaterThan(rendersAfterFirst);
  });
});
