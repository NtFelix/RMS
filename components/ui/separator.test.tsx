import React from 'react';
import { render } from '@testing-library/react';
import { Separator } from './separator';

describe('Separator', () => {
  it('draws the horizontal line as a top border, not as a background', () => {
    const { container } = render(<Separator />);
    const el = container.firstElementChild!;

    expect(el).toHaveClass('h-0', 'w-full', 'border-t', 'border-border');
    expect(el).not.toHaveClass('bg-border');
  });

  it('draws the vertical line as a left border, not as a background', () => {
    const { container } = render(<Separator orientation="vertical" />);
    const el = container.firstElementChild!;

    expect(el).toHaveClass('h-full', 'w-0', 'border-l', 'border-border');
    expect(el).not.toHaveClass('bg-border');
  });
});
