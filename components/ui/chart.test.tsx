import { render } from "@testing-library/react";
import { ChartContainer, CHART_RESIZE_DEBOUNCE_MS } from "./chart";

// ResponsiveContainer wird gemockt: geprüft wird nur, welchen debounce ChartContainer durchreicht.
const responsiveProps: Array<Record<string, unknown>> = [];

jest.mock("recharts", () => ({
  ResponsiveContainer: (props: Record<string, unknown> & { children: React.ReactNode }) => {
    responsiveProps.push(props);
    return <div>{props.children}</div>;
  },
  Tooltip: () => null,
  Legend: () => null,
}));

const lastDebounce = () => responsiveProps[responsiveProps.length - 1].debounce;

describe("ChartContainer debounce", () => {
  beforeEach(() => {
    responsiveProps.length = 0;
  });

  it("drosselt Resize-Events standardmäßig", () => {
    render(<ChartContainer config={{}}><div /></ChartContainer>);
    expect(lastDebounce()).toBe(CHART_RESIZE_DEBOUNCE_MS);
    expect(CHART_RESIZE_DEBOUNCE_MS).toBeGreaterThan(0);
  });

  it("lässt sich per Prop überschreiben, auch auf 0", () => {
    render(<ChartContainer config={{}} debounce={0}><div /></ChartContainer>);
    expect(lastDebounce()).toBe(0);

    render(<ChartContainer config={{}} debounce={300}><div /></ChartContainer>);
    expect(lastDebounce()).toBe(300);
  });
});
