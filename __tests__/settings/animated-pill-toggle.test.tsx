import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Brain } from 'lucide-react';
import { AnimatedPillToggle } from '@/components/ui/animated-pill-toggle';

/**
 * Gemeinsame Pille (KI-Nutzung, API-Key-Auswertung, Dashboard-Seiten): Auswahl, Beschriftung, Größen.
 * Alle Texte sind fiktiv.
 */

jest.mock('framer-motion', () => {
  const strip = ({ layout, layoutId, transition, ...rest }: Record<string, unknown>) => rest;
  return {
    motion: {
      button: ({ children, ...props }: Record<string, unknown>) => <button {...strip(props)}>{children as React.ReactNode}</button>,
      div: ({ children, ...props }: Record<string, unknown>) => <div data-testid="indicator" {...strip(props)}>{children as React.ReactNode}</div>,
    },
  };
});

const tabs = [
  { value: 'a', label: 'Eins' },
  { value: 'b', label: 'Zwei' },
];

describe('AnimatedPillToggle', () => {
  it('markiert die aktive Option und meldet Klicks', async () => {
    const onChange = jest.fn();
    render(<AnimatedPillToggle tabs={tabs} activeTab="a" onTabChange={onChange} layoutId="t" />);

    expect(screen.getByRole('button', { name: 'Eins' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Zwei' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByTestId('indicator')).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Zwei' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('bleibt ohne Icon und ohne Beschriftung nutzbar und hält den Indikator im eigenen Stapelkontext (z-0)', () => {
    const { container } = render(<AnimatedPillToggle tabs={tabs} activeTab="b" onTabChange={() => {}} layoutId="t" />);

    expect(screen.queryByRole('group')).toBeNull();
    expect(container.firstElementChild).toHaveClass('z-0');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('zeigt optionale Icons, eine Gruppenbeschriftung und die kleine Größe', () => {
    render(
      <AnimatedPillToggle
        tabs={[{ value: 'a', label: 'Eins', icon: Brain }, { value: 'b', label: 'Zwei' }]}
        activeTab="a"
        onTabChange={() => {}}
        layoutId="t"
        size="sm"
        ariaLabel="Kennzahl"
      />
    );

    const group = screen.getByRole('group', { name: 'Kennzahl' });
    expect(group.querySelectorAll('svg')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Eins' })).toHaveClass('h-8', 'text-xs');
  });
});
