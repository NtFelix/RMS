import React from 'react';
import { renderToString } from 'react-dom/server';
import { act, fireEvent, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';

// Echtes recharts (kein Mock). Nur die Einblend-Animation wird abgeschaltet, damit die Sektoren sofort in
// Endgröße stehen, und jsdom bekommt eine Größe für den ResponsiveContainer.
jest.mock('@/components/charts/use-animate-once', () => ({
  useAnimateOnce: () => ({ isAnimationActive: false }),
}));

import { BaseDonutChart } from './dashboard-charts';

const data = [
  { name: 'A', value: 10 },
  { name: 'B', value: 20 },
  { name: 'C', value: 30 },
];

const originalRect = Element.prototype.getBoundingClientRect;
const originalRO = (global as any).ResizeObserver;

let warn: jest.SpyInstance;
beforeAll(() => {
  // recharts warnt beim allerersten Render (Größe noch -1), bevor der ResizeObserver misst
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, top: 0, left: 0, right: 400, bottom: 300, width: 400, height: 300, toJSON() {} } as DOMRect;
  };
  (global as any).ResizeObserver = class {
    cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) { this.cb = cb; }
    observe(el: Element) {
      this.cb([{ target: el, contentRect: { width: 400, height: 300 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
    }
    unobserve() {}
    disconnect() {}
  };
});
afterAll(() => {
  warn.mockRestore();
  Element.prototype.getBoundingClientRect = originalRect;
  (global as any).ResizeObserver = originalRO;
});

const sectors = (root: ParentNode) => Array.from(root.querySelectorAll<SVGPathElement>('path.recharts-sector'));

describe('BaseDonutChart mit echtem recharts', () => {
  it('lässt im Ruhezustand die recharts-Kontur (stroke="#fff") unverändert', () => {
    const { container } = render(
      <div style={{ width: 400, height: 300 }}><BaseDonutChart data={data} /></div>
    );
    const s = sectors(container);
    expect(s).toHaveLength(3);
    for (const el of s) {
      expect(el.getAttribute('stroke')).toBe('#fff');
      // keine Inline-Überschreibung von Kontur/Strichstärke im Ruhezustand
      expect(el.style.stroke).toBe('');
      expect(el.style.strokeWidth).toBe('');
      expect(el.style.opacity).toBe('1');
    }
  });

  it('ändert beim Hover nur den gehoverten Sektor (Kontur), die übrigen werden nur abgeblendet', () => {
    const { container } = render(
      <div style={{ width: 400, height: 300 }}><BaseDonutChart data={data} /></div>
    );
    fireEvent.mouseEnter(sectors(container)[1]);

    const s = sectors(container);
    expect(s[1].style.strokeWidth).toBe('3');
    expect(s[1].style.stroke).not.toBe('');
    expect(s[1].style.opacity).toBe('1');
    for (const i of [0, 2]) {
      expect(s[i].getAttribute('stroke')).toBe('#fff');
      expect(s[i].style.stroke).toBe('');
      expect(s[i].style.strokeWidth).toBe('');
      expect(s[i].style.opacity).toBe('0.7');
    }
    for (const el of s) expect(el.getAttribute('style') ?? '').not.toMatch(/transform|scale|transition:\s*all/);

    fireEvent.mouseLeave(sectors(container)[1]);
    for (const el of sectors(container)) {
      expect(el.style.strokeWidth).toBe('');
      expect(el.style.opacity).toBe('1');
    }
  });

  it('hydriert den Server-Platzhalter ohne Fehler und zeigt danach das Diagramm', async () => {
    // React 19 meldet Hydration-Abweichungen über onRecoverableError, nicht über console.error: beides prüfen
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = jest.fn();
    const html = renderToString(<div style={{ width: 400, height: 300 }}><BaseDonutChart data={data} /></div>);
    expect(html).toContain('animate-spin');

    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    expect(host.querySelector('.recharts-wrapper')).toBeNull();

    await act(async () => {
      hydrateRoot(host, <div style={{ width: 400, height: 300 }}><BaseDonutChart data={data} /></div>, {
        onRecoverableError: recoverable,
      });
    });

    expect(recoverable).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(host.querySelector('.animate-spin')).toBeNull();
    expect(sectors(host)).toHaveLength(3);
    errors.mockRestore();
    document.body.removeChild(host);
  });
});
