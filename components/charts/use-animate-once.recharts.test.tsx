import React, { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { Bar, BarChart, Pie, PieChart } from "recharts";
import { useAnimateOnce } from "./use-animate-once";

// Echtes recharts (kein Mock): recharts ruft onAnimationEnd nicht nur am echten Ende auf,
// sondern auch im Cleanup des Animations-Effekts (Remount bei neuer animationId, Strict Mode,
// geänderte Callback-Identität). Genau das hat das "einmal animieren" früh verbraucht.

const dataA = [{ name: "A", v: 1 }, { name: "B", v: 2 }];
const dataB = [{ name: "A", v: 3 }, { name: "B", v: 1 }];

type Probe = { active: boolean | undefined };

function BarProbe({ data, ready = true, probe }: { data: typeof dataA; ready?: boolean; probe: Probe }) {
  const anim = useAnimateOnce(ready);
  probe.active = anim.isAnimationActive;
  return (
    <BarChart width={300} height={200} data={data}>
      <Bar dataKey="v" {...anim} />
    </BarChart>
  );
}

function PieProbe({ data, probe }: { data: typeof dataA; probe: Probe }) {
  const anim = useAnimateOnce();
  probe.active = anim.isAnimationActive;
  return (
    <PieChart width={300} height={200}>
      <Pie data={data} dataKey="v" nameKey="name" {...anim} />
    </PieChart>
  );
}

const flush = () => act(async () => { await Promise.resolve(); });
const advance = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); await Promise.resolve(); });


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe("useAnimateOnce mit echtem recharts", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("verbraucht das Einmal-Kontingent nicht durch einen Remount der Animation (neue Daten mitten im Aufbau)", async () => {
    const probe: Probe = { active: undefined };
    const { rerender } = render(<BarProbe data={dataA} probe={probe} />);
    await flush();
    expect(probe.active).toBe(true);

    rerender(<BarProbe data={dataB} probe={probe} />);
    await flush();
    expect(probe.active).toBe(true);

    await advance(3000);
    expect(probe.active).toBe(false);
  });

  it("verbraucht es auch im Strict Mode (simulierter Unmount/Remount der Effekte) nicht", async () => {
    const probe: Probe = { active: undefined };
    const { rerender } = render(<StrictMode><BarProbe data={dataA} probe={probe} /></StrictMode>);
    await flush();
    expect(probe.active).toBe(true);

    rerender(<StrictMode><BarProbe data={dataB} probe={probe} /></StrictMode>);
    await flush();
    expect(probe.active).toBe(true);

    await advance(3000);
    expect(probe.active).toBe(false);
  });

  it("animiert die geladenen Daten, auch wenn 'ready' und Daten gleichzeitig wechseln", async () => {
    const probe: Probe = { active: undefined };
    const { rerender } = render(<BarProbe data={dataA} ready={false} probe={probe} />);
    await advance(3000); // Platzhalter-Animation endet vor 'ready'
    expect(probe.active).toBe(true);

    rerender(<BarProbe data={dataB} ready probe={probe} />);
    await flush();
    expect(probe.active).toBe(true);

    await advance(3000);
    expect(probe.active).toBe(false);
  });

  it("gilt auch für Pie: Remount bei neuen Daten verbraucht nichts, danach ist Schluss", async () => {
    const probe: Probe = { active: undefined };
    const { rerender } = render(<StrictMode><PieProbe data={dataA} probe={probe} /></StrictMode>);
    await flush();
    rerender(<StrictMode><PieProbe data={dataB} probe={probe} /></StrictMode>);
    await flush();
    expect(probe.active).toBe(true);

    await advance(3000);
    expect(probe.active).toBe(false);
  });
});
