import React from 'react';
import { render, screen } from '@testing-library/react';
import { Checkbox } from './checkbox';

describe('Checkbox', () => {
  it.each([
    ['nicht angehakt', false, 'unchecked'],
    ['angehakt', true, 'checked'],
  ])('hat im Zustand "%s" keine Scale-Klassen und kein transition-all', (_label, checked, state) => {
    render(<Checkbox checked={checked} aria-label="Zeile wählen" />);
    const box = screen.getByRole('checkbox', { name: 'Zeile wählen' });

    expect(box).toHaveAttribute('data-state', state);
    expect(box.className).not.toMatch(/scale-/);
    expect(box).not.toHaveClass('transition-all');
    expect(box).toHaveClass('transition-[color,background-color,border-color,box-shadow]');
  });

  it('behält Fokusring und Farben im angehakten Zustand', () => {
    render(<Checkbox checked aria-label="Zeile wählen" />);
    const box = screen.getByRole('checkbox', { name: 'Zeile wählen' });

    expect(box).toHaveClass(
      'focus-visible:ring-2',
      'focus-visible:ring-ring',
      'data-[state=checked]:bg-primary',
      'data-[state=checked]:text-primary-foreground'
    );
  });
});
