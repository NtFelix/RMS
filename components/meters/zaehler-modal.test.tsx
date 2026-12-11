/**
 * Tests für das ZaehlerModal (Zähler verwalten, alle Zählertypen).
 *
 * Portiert aus den Testsuites des entfernten WasserZaehlerModal
 * (wasser-zaehler-expired-filter, wasser-zaehler-latest-reading,
 * wasser-zaehler-unsaved-changes), da das Verhalten im ZaehlerModal bzw. in
 * MeterCard weiterlebt, dort aber keine Abdeckung hatte.
 */
import type React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ZaehlerModal } from '@/components/meters/zaehler-modal'
import { useModalStore } from '@/hooks/use-modal-store'

// framer-motion mocken, damit AnimatePresence in JSDOM keine Exit-Timer zwischen Tests hinterlässt
jest.mock('framer-motion', () => {
  const stripMotionProps = (props: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(props).filter(([key]) => !['initial', 'animate', 'exit', 'transition'].includes(key))
    )
  return {
    motion: {
      div: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
        <div {...(stripMotionProps(props) as React.HTMLAttributes<HTMLDivElement>)}>{children}</div>
      ),
      rect: (props: Record<string, unknown>) => <rect {...(stripMotionProps(props) as React.SVGProps<SVGRectElement>)} />,
      path: (props: Record<string, unknown>) => <path {...(stripMotionProps(props) as React.SVGProps<SVGPathElement>)} />,
    },
    AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
  }
})

jest.mock('@/hooks/use-modal-store')
const mockUseModalStore = useModalStore as jest.MockedFunction<typeof useModalStore>

global.fetch = jest.fn()

const baseMeter = {
  wohnung_id: 'test-wohnung-id',
  erstellungsdatum: '2024-01-01',
}

const mockSetZaehlerModalDirty = jest.fn()
const mockCloseZaehlerModal = jest.fn()

function mockFetchMeters(meters: unknown[]) {
  ;(global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => meters,
  })
}

describe('ZaehlerModal', () => {
  beforeEach(() => {
    jest.clearAllMocks()

    mockUseModalStore.mockReturnValue({
      isZaehlerModalOpen: true,
      zaehlerModalData: { wohnungId: 'test-wohnung-id', wohnungName: 'Test Wohnung' },
      closeZaehlerModal: mockCloseZaehlerModal,
      setZaehlerModalDirty: mockSetZaehlerModalDirty,
      openAblesungenModal: jest.fn(),
    } as any)
  })

  describe('Filter für abgelaufene Zähler', () => {
    const activeMeters = [
      { ...baseMeter, id: '1', custom_id: 'Active-001', eichungsdatum: '2030-12-31' },
      { ...baseMeter, id: '2', custom_id: 'Active-002', eichungsdatum: '2028-06-15' },
    ]
    const expiredMeters = [
      { ...baseMeter, id: '3', custom_id: 'Expired-001', eichungsdatum: '2023-12-31' },
      { ...baseMeter, id: '4', custom_id: 'Expired-002', eichungsdatum: '2022-06-15' },
    ]

    beforeEach(() => {
      mockFetchMeters([...activeMeters, ...expiredMeters])
    })

    it('zeigt initial nur aktive Zähler und blendet abgelaufene aus', async () => {
      render(<ZaehlerModal />)

      await waitFor(() => {
        expect(screen.getByText('Active-001')).toBeInTheDocument()
        expect(screen.getByText('Active-002')).toBeInTheDocument()
      })
      expect(screen.queryByText('Expired-001')).not.toBeInTheDocument()
      expect(screen.queryByText('Expired-002')).not.toBeInTheDocument()
    })

    it('zeigt einen Button mit der Anzahl abgelaufener Zähler', async () => {
      render(<ZaehlerModal />)

      const showButton = await screen.findByText(/Alte Zähler anzeigen \(2\)/)
      expect(showButton.closest('button')).toBeInTheDocument()
    })

    it('zeigt abgelaufene Zähler nach Klick und markiert sie als "Abgelaufen"', async () => {
      render(<ZaehlerModal />)

      fireEvent.click(await screen.findByText(/Alte Zähler anzeigen/))

      await waitFor(() => {
        expect(screen.getByText('Expired-001')).toBeInTheDocument()
        expect(screen.getByText('Expired-002')).toBeInTheDocument()
      })
      expect(screen.getByText('Active-001')).toBeInTheDocument()
      expect(screen.getAllByText('Abgelaufen')).toHaveLength(2)
      expect(screen.getByText(/Alte Zähler ausblenden \(2\)/)).toBeInTheDocument()
    })

    it('blendet abgelaufene Zähler per Klick wieder aus', async () => {
      render(<ZaehlerModal />)

      fireEvent.click(await screen.findByText(/Alte Zähler anzeigen/))
      await screen.findByText('Expired-001')

      fireEvent.click(screen.getByText(/Alte Zähler ausblenden/))

      await waitFor(() => {
        expect(screen.queryByText('Expired-001')).not.toBeInTheDocument()
        expect(screen.queryByText('Expired-002')).not.toBeInTheDocument()
      })
      expect(screen.getByText('Active-001')).toBeInTheDocument()
      expect(screen.getByText('Active-002')).toBeInTheDocument()
    })

    it('zeigt keinen Button, wenn es keine abgelaufenen Zähler gibt', async () => {
      mockFetchMeters(activeMeters)
      render(<ZaehlerModal />)

      await screen.findByText('Active-001')
      expect(screen.queryByText(/Alte Zähler anzeigen/)).not.toBeInTheDocument()
    })

    it('behandelt Zähler ohne Eichungsdatum als nicht abgelaufen', async () => {
      mockFetchMeters([
        ...activeMeters,
        { ...baseMeter, id: '5', custom_id: 'No-Date', eichungsdatum: null },
      ])
      render(<ZaehlerModal />)

      expect(await screen.findByText('No-Date')).toBeInTheDocument()
      expect(screen.queryByText(/Alte Zähler anzeigen/)).not.toBeInTheDocument()
    })
  })

  describe('Letzte Ablesung', () => {
    it('zeigt Zählerstand und Ablesedatum des letzten Stands', async () => {
      mockFetchMeters([
        {
          ...baseMeter,
          id: '1',
          custom_id: 'Meter-001',
          eichungsdatum: '2030-12-31',
          latest_reading: { ablese_datum: '2024-11-01', zaehlerstand: 123.45, verbrauch: 15.5 },
        },
      ])
      render(<ZaehlerModal />)

      expect(await screen.findByText('123,450 m³')).toBeInTheDocument()
      expect(screen.getByText('01.11.2024')).toBeInTheDocument()
      expect(screen.queryByText('Noch nicht erfasst')).not.toBeInTheDocument()
      expect(screen.queryByText('Noch keine Ablesung')).not.toBeInTheDocument()
    })

    it('zeigt Platzhalter, wenn keine Ablesung vorliegt', async () => {
      mockFetchMeters([
        { ...baseMeter, id: '1', custom_id: 'Meter-001', eichungsdatum: '2030-12-31', latest_reading: null },
      ])
      render(<ZaehlerModal />)

      expect(await screen.findByText('Noch nicht erfasst')).toBeInTheDocument()
      expect(screen.getByText('Noch keine Ablesung')).toBeInTheDocument()
    })

    it('zeigt je Zähler den eigenen letzten Stand (gemischt mit und ohne Ablesung)', async () => {
      mockFetchMeters([
        {
          ...baseMeter,
          id: '1',
          custom_id: 'Meter-With-Reading',
          eichungsdatum: '2030-12-31',
          latest_reading: { ablese_datum: '2024-11-01', zaehlerstand: 123.45, verbrauch: 15.5 },
        },
        {
          ...baseMeter,
          id: '2',
          custom_id: 'Meter-With-Reading-2',
          eichungsdatum: '2030-12-31',
          latest_reading: { ablese_datum: '2024-10-15', zaehlerstand: 456.78, verbrauch: 22.3 },
        },
        { ...baseMeter, id: '3', custom_id: 'Meter-Without-Reading', eichungsdatum: '2030-12-31', latest_reading: null },
      ])
      render(<ZaehlerModal />)

      expect(await screen.findByText('123,450 m³')).toBeInTheDocument()
      expect(screen.getByText('456,780 m³')).toBeInTheDocument()
      expect(screen.getByText('01.11.2024')).toBeInTheDocument()
      expect(screen.getByText('15.10.2024')).toBeInTheDocument()
      expect(screen.getAllByText('Noch nicht erfasst')).toHaveLength(1)
      expect(screen.getAllByText('Noch keine Ablesung')).toHaveLength(1)
    })

    it('zeigt den letzten Stand auch für eingeblendete abgelaufene Zähler', async () => {
      mockFetchMeters([
        {
          ...baseMeter,
          id: '1',
          custom_id: 'Expired-Meter',
          eichungsdatum: '2023-12-31',
          latest_reading: { ablese_datum: '2024-11-01', zaehlerstand: 999.99, verbrauch: 50 },
        },
      ])
      render(<ZaehlerModal />)

      fireEvent.click(await screen.findByText(/Alte Zähler anzeigen/))

      expect(await screen.findByText('Expired-Meter')).toBeInTheDocument()
      expect(screen.getByText('999,990 m³')).toBeInTheDocument()
      expect(screen.getByText('01.11.2024')).toBeInTheDocument()
    })
  })

  describe('Erkennung ungespeicherter Änderungen', () => {
    const meters = [{ ...baseMeter, id: '1', custom_id: 'Meter-001', eichungsdatum: '2030-12-31' }]

    beforeEach(() => {
      mockFetchMeters(meters)
    })

    const startEditing = async () => {
      await screen.findByText('Meter-001')
      // Bearbeiten-Button folgt direkt auf den Button "Ablesungen verwalten"
      const editButton = screen.getByTitle('Ablesungen verwalten').nextElementSibling as HTMLElement
      expect(editButton).toBeInTheDocument()
      fireEvent.click(editButton)
      return screen.findByDisplayValue('Meter-001')
    }

    it('meldet keine ungespeicherten Änderungen, solange nichts geändert wurde', async () => {
      render(<ZaehlerModal />)
      await screen.findByText('Meter-001')

      expect(mockSetZaehlerModalDirty).toHaveBeenCalled()
      expect(mockSetZaehlerModalDirty).not.toHaveBeenCalledWith(true)
      expect(mockSetZaehlerModalDirty.mock.calls.at(-1)?.[0]).toBe(false)
    })

    it('markiert das Formular als geändert, wenn eine Zähler-ID eingegeben wird', async () => {
      render(<ZaehlerModal />)

      fireEvent.change(await screen.findByPlaceholderText('Zähler-ID eingeben...'), {
        target: { value: 'New-Meter' },
      })

      await waitFor(() => {
        expect(mockSetZaehlerModalDirty).toHaveBeenCalledWith(true)
      })
    })

    it('markiert das Formular als geändert, wenn eine bestehende Zähler-ID bearbeitet wird', async () => {
      render(<ZaehlerModal />)

      const editInput = await startEditing()
      // Reines Öffnen des Bearbeitungsmodus ist noch keine Änderung
      expect(mockSetZaehlerModalDirty).not.toHaveBeenCalledWith(true)

      fireEvent.change(editInput, { target: { value: 'Meter-001-Modified' } })

      await waitFor(() => {
        expect(mockSetZaehlerModalDirty).toHaveBeenCalledWith(true)
      })
    })

    it('setzt den Dirty-Zustand beim Abbrechen der Bearbeitung zurück', async () => {
      render(<ZaehlerModal />)

      const editInput = await startEditing()
      fireEvent.change(editInput, { target: { value: 'Meter-001-Modified' } })
      await waitFor(() => {
        expect(mockSetZaehlerModalDirty).toHaveBeenCalledWith(true)
      })
      mockSetZaehlerModalDirty.mockClear()

      // Abbrechen-Button (X) folgt direkt auf "Speichern"
      const cancelButton = screen.getByRole('button', { name: /Speichern/ }).nextElementSibling as HTMLElement
      fireEvent.click(cancelButton)

      await waitFor(() => {
        expect(mockSetZaehlerModalDirty).toHaveBeenCalledWith(false)
      })
      expect(screen.queryByDisplayValue('Meter-001-Modified')).not.toBeInTheDocument()
    })

    it('setzt den Dirty-Zustand beim Schließen zurück und schließt das Modal', async () => {
      render(<ZaehlerModal />)

      fireEvent.change(await screen.findByPlaceholderText('Zähler-ID eingeben...'), {
        target: { value: 'New-Meter' },
      })
      await waitFor(() => {
        expect(mockSetZaehlerModalDirty).toHaveBeenCalledWith(true)
      })
      mockSetZaehlerModalDirty.mockClear()

      fireEvent.click(screen.getAllByRole('button', { name: /Schließen/i })[0])

      await waitFor(() => {
        expect(mockSetZaehlerModalDirty).toHaveBeenCalledWith(false)
      })
      expect(mockCloseZaehlerModal).toHaveBeenCalledTimes(1)
    })
  })
})
