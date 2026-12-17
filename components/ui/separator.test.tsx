import React from 'react';
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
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

  it('lets a border colour override replace the default border colour', () => {
    const { container } = render(<Separator className="border-gray-200 dark:border-gray-700" />);
    const el = container.firstElementChild!;

    expect(el).toHaveClass('border-gray-200', 'dark:border-gray-700', 'border-t');
    expect(el).not.toHaveClass('border-border');
  });

  it('has no consumer that still colours the line via bg-* (it has no background box anymore)', () => {
    const root = path.resolve(__dirname, '../..');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.next') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) {
          const src = fs.readFileSync(full, 'utf8');
          if (/<Separator\b[^>]*className="[^"]*\bbg-/.test(src)) offenders.push(path.relative(root, full));
        }
      }
    };
    walk(path.join(root, 'components'));
    walk(path.join(root, 'app'));

    expect(offenders).toEqual([]);
  });
});
