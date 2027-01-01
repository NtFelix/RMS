import { act, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { useIsOverflowing } from './use-responsive';

describe('useIsOverflowing', () => {
  let scrollWidth = 0;
  let resize: () => void = () => {};
  const originalResizeObserver = global.ResizeObserver;

  beforeEach(() => {
    jest.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => scrollWidth);
    jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(736);
    global.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        resize = () => callback([], this as unknown as ResizeObserver);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.ResizeObserver = originalResizeObserver;
  });

  // Wie die Navigation: Das gemessene Element entsteht erst nach dem ersten Effekt-Durchlauf.
  function LateElement() {
    const [mounted, setMounted] = useState(false);
    const { ref, isOverflowing } = useIsOverflowing();
    useEffect(() => setMounted(true), []);

    return (
      <>
        {mounted && <div ref={ref} />}
        <output>{isOverflowing ? 'overflowing' : 'fits'}</output>
      </>
    );
  }

  it('measures an element that appears after the first render', () => {
    scrollWidth = 808;
    render(<LateElement />);

    expect(screen.getByRole('status')).toHaveTextContent('overflowing');
  });

  it('follows size changes in both directions', () => {
    scrollWidth = 700;
    render(<LateElement />);
    expect(screen.getByRole('status')).toHaveTextContent('fits');

    scrollWidth = 808;
    act(() => resize());
    expect(screen.getByRole('status')).toHaveTextContent('overflowing');

    scrollWidth = 700;
    act(() => resize());
    expect(screen.getByRole('status')).toHaveTextContent('fits');
  });
});
