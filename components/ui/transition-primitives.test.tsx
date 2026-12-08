import React from 'react';
import { render, screen } from '@testing-library/react';
import { Tabs, TabsList, TabsTrigger } from './tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './dropdown-menu';

// Alltägliche Primitives animieren nur die Eigenschaften, die sich wirklich ändern (kein transition-all).
describe('Primitives ohne transition-all', () => {
  it('TabsTrigger animiert nur Farben und Schatten', () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>
    );
    const tab = screen.getByRole('tab', { name: 'A' });
    expect(tab).not.toHaveClass('transition-all');
    expect(tab).toHaveClass('transition-[color,background-color,border-color,box-shadow]');
  });

  it('DropdownMenuItem animiert nur Farben', () => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Menü</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Bearbeiten</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    const item = screen.getByRole('menuitem', { name: 'Bearbeiten' });
    expect(item).not.toHaveClass('transition-all');
    expect(item).toHaveClass('transition-colors', 'hover:bg-hover-bg');
  });
});
