import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
import { Input } from './input';
import { Textarea } from './textarea';
import { SearchInput } from './search-input';
import { CustomDropdown, CustomDropdownItem } from './custom-dropdown';
import { CustomCombobox } from './custom-combobox';
import { TagInput } from './tag-input';
import { DatePicker } from './date-picker';

// Eingabe-Primitives (Select, Input, Textarea, Suche, Dropdown, Combobox, Tags, Datum) skalieren weder bei Hover noch bei
// Fokus oder Klick und animieren nur die Eigenschaften, die sich wirklich ändern (kein transition-all).
// jsdom wertet kein Tailwind aus; geprüft werden deshalb die Klassen, im Ruhezustand und nach Hover/Fokus/Maus-Druck.

const RING = ['focus-visible:ring-2', 'focus-visible:ring-ring', 'focus-visible:ring-offset-2'];

// Hover, Fokus und Maus-Druck auslösen (die Combobox setzt dabei per JS die Hervorhebung, daher keine Gleichheitsprüfung der Klassen).
const interact = (el: HTMLElement) => {
  fireEvent.mouseOver(el)
  fireEvent.mouseEnter(el)
  fireEvent.mouseDown(el)
  fireEvent.mouseUp(el)
  act(() => el.focus())
}

const expectNoScaleNoTransitionAll = (el: HTMLElement) => {
  // getAttribute statt className: bei SVG-Elementen (Häkchen) ist className kein String
  const cls = el.getAttribute('class') ?? ''
  expect(cls).not.toMatch(/scale-/)
  expect(cls).not.toMatch(/transition-all/)
}

type Case = {
  name: string
  // Rendert die Komponente und liefert die zu prüfenden Elemente sowie die erwartete Transition-Klasse je Element.
  setup: () => Promise<Array<{ el: HTMLElement; transition: string; keeps?: string[] }>> | Array<{ el: HTMLElement; transition: string; keeps?: string[] }>
}

// Eingabefelder animieren zusätzlich die Deckkraft (disabled:opacity-50 wird beim Absenden von Formularen zu- und abgeschaltet).
const FIELD = 'transition-[color,background-color,border-color,box-shadow,opacity]'
const BORDER_SHADOW = 'transition-[color,background-color,border-color,box-shadow]'

const cases: Case[] = [
  {
    name: 'SelectTrigger und SelectItem',
    setup: () => {
      render(
        <Select open defaultValue="a">
          <SelectTrigger aria-label="Auswahl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a">Alpha</SelectItem>
            <SelectItem value="b">Beta</SelectItem>
          </SelectContent>
        </Select>
      )
      return [
        {
          el: screen.getByRole('combobox', { name: 'Auswahl', hidden: true }),
          transition: FIELD,
          keeps: [...RING, 'hover:shadow-md', 'hover:bg-hover-bg', 'disabled:opacity-50'],
        },
        {
          el: screen.getByRole('option', { name: 'Beta' }),
          transition: 'transition-colors',
          keeps: ['hover:bg-hover-bg', 'focus:bg-hover-bg', 'data-disabled:opacity-50'],
        },
      ]
    },
  },
  {
    name: 'Input (Standard)',
    setup: () => {
      render(<Input aria-label="Feld" />)
      return [{ el: screen.getByRole('textbox', { name: 'Feld' }), transition: FIELD, keeps: [...RING, 'hover:border-ring/50', 'disabled:opacity-50'] }]
    },
  },
  {
    name: 'Input (sm)',
    setup: () => {
      render(<Input aria-label="Feld" sizeVariant="sm" />)
      return [{ el: screen.getByRole('textbox', { name: 'Feld' }), transition: FIELD, keeps: [...RING, 'focus:border-primary', 'hover:border-border/80'] }]
    },
  },
  {
    name: 'Textarea',
    setup: () => {
      render(<Textarea aria-label="Text" />)
      return [{ el: screen.getByRole('textbox', { name: 'Text' }), transition: FIELD, keeps: [...RING, 'hover:border-ring/50', 'disabled:opacity-50'] }]
    },
  },
  {
    name: 'SearchInput (Wrapper, Feld und Löschen-Button)',
    setup: () => {
      const { container } = render(<SearchInput aria-label="Suche" value="abc" onChange={() => {}} onClear={() => {}} />)
      const wrapper = container.firstElementChild as HTMLElement
      return [
        { el: wrapper, transition: '' },
        { el: screen.getByRole('searchbox', { name: 'Suche' }), transition: FIELD, keeps: RING },
        { el: screen.getByRole('button', { name: 'Suche löschen' }), transition: 'transition-colors' },
      ]
    },
  },
  {
    name: 'CustomDropdownItem',
    setup: async () => {
      render(
        <CustomDropdown trigger={<button type="button">Menü</button>}>
          <CustomDropdownItem>Eintrag</CustomDropdownItem>
        </CustomDropdown>
      )
      await userEvent.click(screen.getByRole('button', { name: 'Menü' }))
      return [{ el: await screen.findByRole('menuitem', { name: 'Eintrag' }), transition: 'transition-colors' }]
    },
  },
  {
    name: 'CustomCombobox (Optionen und Häkchen)',
    setup: async () => {
      render(
        <CustomCombobox
          options={[{ value: '1', label: 'Eins' }, { value: '2', label: 'Zwei' }]}
          value="1"
          onChange={() => {}}
        />
      )
      await userEvent.click(screen.getByRole('combobox'))
      const options = await screen.findAllByRole('option')
      const [selected, other] = options
      return [
        { el: selected, transition: 'transition-colors', keeps: ['text-foreground'] },
        { el: other, transition: 'transition-colors', keeps: ['hover:bg-hover-bg'] },
        // Häkchen blendet nur per Deckkraft ein/aus
        { el: selected.querySelector('svg') as unknown as HTMLElement, transition: 'transition-opacity', keeps: ['opacity-100'] },
        { el: other.querySelector('svg') as unknown as HTMLElement, transition: 'transition-opacity', keeps: ['opacity-0'] },
      ]
    },
  },
  {
    name: 'TagInput (Tag-Buttons)',
    setup: async () => {
      render(<TagInput value={['Reparatur']} onChange={() => {}} />)
      await userEvent.click(screen.getByRole('combobox'))
      const selected = await screen.findByRole('button', { name: /^Reparatur$/ })
      const other = await screen.findByRole('button', { name: /^Wartung$/ })
      return [
        { el: selected, transition: BORDER_SHADOW, keeps: ['border-primary/50', 'text-primary'] },
        { el: other, transition: BORDER_SHADOW, keeps: ['hover:border-primary/30', 'hover:text-foreground'] },
      ]
    },
  },
  {
    name: 'DatePicker (Variante input: Feld und Kalender-Button)',
    setup: () => {
      render(<DatePicker value="2025-01-15" />)
      return [
        { el: screen.getByPlaceholderText('Datum auswählen'), transition: FIELD, keeps: RING },
        { el: screen.getByRole('button', { name: 'Kalender öffnen' }), transition: 'transition-[color,background-color,border-color,box-shadow,opacity]', keeps: ['hover:bg-muted', 'hover:text-foreground'] },
      ]
    },
  },
  {
    name: 'DatePicker (Variante button)',
    setup: () => {
      render(<DatePicker variant="button" value="2025-01-15" />)
      return [{ el: screen.getByRole('button'), transition: 'transition-[color,background-color,border-color,box-shadow,opacity]' }]
    },
  },
]

describe('Eingabe-Primitives ohne Scale und ohne transition-all', () => {
  it.each(cases)('$name: keine scale-/transition-all-Klassen im Ruhe-, Hover-, Fokus- und Druck-Zustand', async ({ setup }) => {
    const targets = await setup()
    expect(targets.length).toBeGreaterThan(0)
    for (const { el } of targets) {
      expect(el).toBeTruthy()
      expectNoScaleNoTransitionAll(el)
      interact(el)
      expectNoScaleNoTransitionAll(el)
    }
  })

  it.each(cases)('$name: gezielte Transition und Fokusring/Hover-Farben bleiben', async ({ setup }) => {
    const targets = await setup()
    for (const { el, transition, keeps } of targets) {
      if (transition) {
        expect(el).toHaveClass(transition)
      } else {
        expect(el.getAttribute('class') ?? '').not.toMatch(/\btransition/)
      }
      if (keeps) expect(el).toHaveClass(...keeps)
    }
  })
})
