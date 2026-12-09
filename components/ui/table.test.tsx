import React from 'react';
import { render, screen } from '@testing-library/react';
import { Table, TableBody, TableCell, TableRow } from './table';

describe('TableRow', () => {
  it('only transitions colors and has no transform/scale effects', () => {
    render(
      <Table>
        <TableBody>
          <TableRow data-testid="row">
            <TableCell>x</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
    const row = screen.getByTestId('row');

    expect(row).toHaveClass('border-b', 'transition-colors');
    for (const cls of ['transform', 'transition-all', 'hover-desktop', 'touch-feedback']) {
      expect(row).not.toHaveClass(cls);
    }
  });

  it('keeps the former touch-feedback side effects (no text selection / tap highlight / callout)', () => {
    render(
      <Table>
        <TableBody>
          <TableRow data-testid="row">
            <TableCell>x</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );

    expect(screen.getByTestId('row')).toHaveClass(
      'select-none',
      '[-webkit-tap-highlight-color:transparent]',
      '[-webkit-touch-callout:none]'
    );
  });
});
