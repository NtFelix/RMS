import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import TenantPaymentEditModal from './tenant-payment-edit-modal'
import { useModalStore } from '@/hooks/use-modal-store'

/** Nachgetragene Monatszahlungen tragen die normalen Tags, nur die Notiz sagt "Nachtrag". Fiktive Daten. */

jest.mock('@/hooks/use-modal-store', () => ({ useModalStore: jest.fn() }))
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }))

it('trägt ausstehende Zahlungen mit normalen Tags und Nachtrag-Notiz nach', async () => {
  ;(useModalStore as unknown as jest.Mock).mockReturnValue({
    isTenantPaymentEditModalOpen: true,
    closeTenantPaymentEditModal: jest.fn(),
    tenantPaymentEditInitialData: {
      id: 't1', tenant: 'Erika Beispiel', apartment: 'W1', apartmentId: 'a1', mieteRaw: 500, nebenkostenRaw: 100,
    },
    setTenantPaymentEditModalDirty: jest.fn(),
  })
  const details = [
    { date: '2026-01-01', type: 'rent', amount: 500 },
    { date: '2026-01-01', type: 'nebenkosten', amount: 100 },
  ]
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ hasMissingPayments: true, missedPayments: { details } }),
  })) as unknown as typeof fetch

  render(<TenantPaymentEditModal />)
  fireEvent.click(await screen.findByRole('button', { name: /als bezahlt markieren/i }))
  const buttons = await screen.findAllByRole('button', { name: /bezahlt|bestätigen/i })
  fireEvent.click(buttons[buttons.length - 1])

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/finance-entries', expect.anything()))
  const call = (global.fetch as jest.Mock).mock.calls.find(([url]) => url === '/api/finance-entries')
  expect(JSON.parse(call[1].body).entries).toEqual([
    expect.objectContaining({ datum: '2026-01-01', tags: ['Miete'], notiz: 'Mietzahlung von Erika Beispiel - Nachtrag' }),
    expect.objectContaining({
      datum: '2026-01-01', tags: ['Nebenkosten', 'Vorauszahlung'], notiz: 'Nebenkosten-Vorauszahlung von Erika Beispiel - Nachtrag',
    }),
  ])
})
