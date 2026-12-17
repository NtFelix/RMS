import React from 'react';
import { render, screen } from '@testing-library/react';
import { Button, buttonVariants } from './button';

const VARIANTS = ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link'] as const;
const SIZES = ['default', 'xs', 'sm', 'lg', 'icon'] as const;

describe('Button', () => {
  it('hat keine Scale-Transforms und kein transition-all (Basisklasse)', () => {
    render(<Button>Speichern</Button>);
    const button = screen.getByRole('button', { name: 'Speichern' });

    expect(button.className).not.toMatch(/scale-/);
    expect(button).not.toHaveClass('transition-all');
    expect(button).toHaveClass('transition-[color,background-color,border-color,box-shadow,opacity]');
  });

  it.each(VARIANTS)('Variante %s enthält in keiner Größe scale- oder transition-all', (variant) => {
    for (const size of SIZES) {
      const classes = buttonVariants({ variant, size });
      expect(classes).not.toMatch(/scale-/);
      expect(classes).not.toMatch(/transition-all/);
    }
  });

  it('behält Hover-Schatten und Hover-Farben, gedrückt entfällt der Schatten', () => {
    render(
      <>
        <Button>default</Button>
        <Button variant="outline">outline</Button>
        <Button variant="ghost">ghost</Button>
      </>
    );

    const base = screen.getByRole('button', { name: 'default' });
    expect(base).toHaveClass('hover:shadow-md', 'active:shadow-none', 'duration-200');
    expect(base).toHaveClass('hover:bg-primary/90');
    expect(screen.getByRole('button', { name: 'outline' })).toHaveClass('hover:bg-hover-bg');
    expect(screen.getByRole('button', { name: 'ghost' })).toHaveClass('hover:bg-hover-bg');
  });

  it('animiert Deckkraft weiter (z. B. Schließen-Button im Sheet mit opacity-50 hover:opacity-100)', () => {
    render(<Button variant="ghost" size="icon" className="opacity-50 hover:opacity-100">x</Button>);
    const button = screen.getByRole('button', { name: 'x' });
    expect(button).toHaveClass('opacity-50', 'hover:opacity-100');
    expect(button.className).toMatch(/transition-\[[^\]]*opacity[^\]]*\]/);
    expect(button).not.toHaveClass('transition-all');
  });

  it('lässt className-Überschreibungen weiter zu', () => {
    render(<Button className="h-12">x</Button>);
    expect(screen.getByRole('button', { name: 'x' })).toHaveClass('h-12');
  });
});
