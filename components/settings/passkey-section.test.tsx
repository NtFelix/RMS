import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PasskeySection from './passkey-section'

const mockToast = jest.fn()
const mockRegister = jest.fn()
const mockPasskey = { list: jest.fn(), update: jest.fn(), delete: jest.fn() }
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }))
jest.mock('@/utils/supabase/client', () => ({
  createClient: () => ({ auth: { registerPasskey: mockRegister, passkey: mockPasskey } }),
}))

const laptop = { id: 'pk-1', friendly_name: 'Laptop', created_at: '2026-01-05T10:00:00Z' }
const handy = { id: 'pk-2', friendly_name: 'Handy', created_at: '2026-02-05T10:00:00Z', last_used_at: '2026-03-01T10:00:00Z' }

describe('PasskeySection', () => {
  beforeEach(() => {
    mockToast.mockReset()
    mockRegister.mockReset().mockResolvedValue({ data: { id: 'pk-3' }, error: null })
    mockPasskey.list.mockReset().mockResolvedValue({ data: [laptop, handy], error: null })
    mockPasskey.update.mockReset().mockResolvedValue({ data: {}, error: null })
    mockPasskey.delete.mockReset().mockResolvedValue({ data: null, error: null })
  })

  it('lists the passkeys with their dates', async () => {
    render(<PasskeySection />)
    expect(await screen.findByText('2 Passkeys registriert')).toBeInTheDocument()
    expect(screen.getByText('Registriert am 05.02.2026 · Zuletzt genutzt am 01.03.2026')).toBeInTheDocument()
  })

  it('shows a failed load as an error, not as "0 Passkeys", and can retry', async () => {
    mockPasskey.list.mockResolvedValueOnce({ data: null, error: { message: 'boom' } })
    render(<PasskeySection />)
    expect(await screen.findByRole('alert')).toHaveTextContent('konnten nicht geladen werden')
    expect(screen.queryByText(/registriert$/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(await screen.findByText('Laptop')).toBeInTheDocument()
  })

  it('does not carry a typed name over to another passkey', async () => {
    const user = userEvent.setup()
    render(<PasskeySection />)

    await user.click(await screen.findByRole('button', { name: 'Laptop umbenennen' }))
    expect(screen.getByLabelText('Name')).toHaveValue('Laptop')
    await user.clear(screen.getByLabelText('Name'))
    await user.type(screen.getByLabelText('Name'), 'Falscher Name')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Handy umbenennen' }))
    expect(screen.getByLabelText('Name')).toHaveValue('Handy')
    await user.type(screen.getByLabelText('Name'), ' neu')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))

    await waitFor(() => expect(mockPasskey.update).toHaveBeenCalledWith({ passkeyId: 'pk-2', friendlyName: 'Handy neu' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('limits the name to the 120 characters the server accepts and rejects blank names', async () => {
    const user = userEvent.setup()
    render(<PasskeySection />)
    await user.click(await screen.findByRole('button', { name: 'Laptop umbenennen' }))
    const input = screen.getByLabelText('Name')
    expect(input).toHaveAttribute('maxLength', '120')
    fireEvent.change(input, { target: { value: '   ' } })
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  })

  it('keeps the rename dialog open when saving fails', async () => {
    mockPasskey.update.mockResolvedValue({ data: null, error: { code: 'x', message: 'server text' } })
    const user = userEvent.setup()
    render(<PasskeySection />)
    await user.click(await screen.findByRole('button', { name: 'Laptop umbenennen' }))
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })))
    expect(mockToast.mock.calls[0][0].description).not.toContain('server text')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('deletes only after confirmation and only the chosen passkey', async () => {
    const user = userEvent.setup()
    render(<PasskeySection />)
    await user.click(await screen.findByRole('button', { name: 'Handy löschen' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('Handy')
    expect(mockPasskey.delete).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(mockPasskey.delete).toHaveBeenCalledWith({ passkeyId: 'pk-2' }))
    expect(mockPasskey.delete).toHaveBeenCalledTimes(1)
  })

  it('registers a passkey and reloads the list', async () => {
    render(<PasskeySection />)
    await screen.findByText('Laptop')
    await userEvent.click(screen.getByRole('button', { name: 'Passkey hinzufügen' }))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' })))
    await waitFor(() => expect(mockPasskey.list).toHaveBeenCalledTimes(2))
  })

  it.each([
    ['returned', () => mockRegister.mockResolvedValue({ data: null, error: { name: 'NotAllowedError', message: 'x' } }), 'Abgebrochen'],
    ['thrown', () => mockRegister.mockRejectedValue(new TypeError('x')), 'Fehler'],
  ])('frees the button after a %s registration error', async (_kind, arrange, title) => {
    arrange()
    render(<PasskeySection />)
    await screen.findByText('Laptop')
    await userEvent.click(screen.getByRole('button', { name: 'Passkey hinzufügen' }))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title })))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Passkey hinzufügen' })).toBeEnabled())
  })
})
