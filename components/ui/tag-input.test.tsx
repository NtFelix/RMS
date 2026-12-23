import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TagInput } from './tag-input';

// Eigene Datei: framer-motion hält Hover-/Druck-Zustand modulglobal. Läuft vorher ein Test mit fireEvent.mouseDown/mouseUp
// (wie die Klassen-Prüfung in form-primitives-no-scale.test.tsx), erkennt der Inline-Transform-Test den Scale nicht mehr
// (in der Mutationsprobe mit eingebautem whileHover/whileTap blieb er grün).

// framer-motion setzt Hover-/Tap-Scale als Inline-Style-Transform; reagiert nur auf echte Pointer-Events (userEvent), nicht auf fireEvent.mouseOver.
describe('TagInput: kein framer-motion-Scale auf den Tag-Buttons', () => {
  it('Tag-Button bekommt bei Hover und Druck keinen Inline-Transform', async () => {
    const user = userEvent.setup()
    render(<TagInput value={[]} onChange={() => {}} />)
    await user.click(screen.getByRole('combobox'))
    const el = await screen.findByRole('button', { name: /^Wartung$/ })
    expect(el.getAttribute('style') ?? '').not.toMatch(/transform|scale/)

    await user.hover(el)
    await user.pointer({ keys: '[MouseLeft>]', target: el })
    await act(async () => { await new Promise(r => setTimeout(r, 400)) })

    expect(el.getAttribute('style') ?? '').not.toMatch(/transform|scale/)
    await user.pointer({ keys: '[/MouseLeft]', target: el })
  })
})

describe('TagInput: Bedienung', () => {
  it('entfernt das erste Tag per Badge im Trigger', async () => {
    const user = userEvent.setup()
    const onChange = jest.fn()
    render(<TagInput value={['Reparatur', 'Wartung']} onChange={onChange} />)
    await user.click(screen.getByText('Reparatur', { selector: 'span.truncate' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['Wartung'])
  })

  it('löscht alle Tags über das X im Trigger', async () => {
    const user = userEvent.setup()
    const onChange = jest.fn()
    render(<TagInput value={['Reparatur', 'Wartung']} onChange={onChange} />)
    await user.click(screen.getByRole('combobox').querySelector('svg.cursor-pointer') as unknown as Element)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith([])
  })

  it('schaltet Tags im Popover per Klick um', async () => {
    const user = userEvent.setup()
    const onChange = jest.fn()
    const { rerender } = render(<TagInput value={['Reparatur']} onChange={onChange} />)
    await user.click(screen.getByRole('combobox'))
    await user.click(await screen.findByRole('button', { name: /^Wartung$/ }))
    expect(onChange).toHaveBeenLastCalledWith(['Reparatur', 'Wartung'])

    rerender(<TagInput value={['Reparatur', 'Wartung']} onChange={onChange} />)
    await user.click(await screen.findByRole('button', { name: /^Wartung$/ }))
    expect(onChange).toHaveBeenLastCalledWith(['Reparatur'])
  })
})
