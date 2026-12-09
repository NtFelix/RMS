import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Tabs, TabsList, TabsTrigger } from './tabs';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from './context-menu';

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

  const dropdown = (name: string, role: string) => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Menü</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Item</DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>Check</DropdownMenuCheckboxItem>
          <DropdownMenuRadioGroup value="r">
            <DropdownMenuRadioItem value="r">Radio</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Sub</DropdownMenuSubTrigger>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    return screen.getByRole(role, { name });
  };

  it.each([
    ['DropdownMenuItem', 'Item', 'menuitem'],
    ['DropdownMenuCheckboxItem', 'Check', 'menuitemcheckbox'],
    ['DropdownMenuRadioItem', 'Radio', 'menuitemradio'],
    ['DropdownMenuSubTrigger', 'Sub', 'menuitem'],
  ])('%s animiert nur Farben', (_component, name, role) => {
    const el = dropdown(name, role);
    expect(el).not.toHaveClass('transition-all');
    expect(el).toHaveClass('transition-colors', 'hover:bg-hover-bg');
    expect(el.className).not.toMatch(/scale-/);
  });

  it('ContextMenuItem animiert nur Farben', () => {
    render(
      <ContextMenu>
        <ContextMenuTrigger>Fläche</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Aktion</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
    fireEvent.contextMenu(screen.getByText('Fläche'));
    const el = screen.getByRole('menuitem', { name: 'Aktion' });
    expect(el).not.toHaveClass('transition-all');
    expect(el).toHaveClass('transition-colors', 'hover:bg-hover-bg');
  });
});
