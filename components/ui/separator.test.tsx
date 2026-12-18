import React from 'react';
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { listRepoFiles, REPO_ROOT } from '@/__tests__/utils/repo-files';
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
    const isComponentFile = (name: string) => /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name);
    const skipDirs = ['node_modules', '.next'];
    const offenders: string[] = [];
    for (const file of [...listRepoFiles('components', isComponentFile, skipDirs), ...listRepoFiles('app', isComponentFile, skipDirs)]) {
      const src = fs.readFileSync(file, 'utf8');
      if (/<Separator\b[^>]*className="[^"]*\bbg-/.test(src)) offenders.push(path.relative(REPO_ROOT, file));
    }

    expect(offenders).toEqual([]);
  });
});
