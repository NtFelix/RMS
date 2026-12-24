import { create } from 'zustand'
import type { SupportTicket } from '@/lib/posthog-support'

interface SupportState {
  isOpen: boolean
  unreadCount: number
  isAvailable: boolean
  tickets: SupportTicket[]
  openSupport: () => void
  closeSupport: () => void
  setUnreadCount: (count: number) => void
  setIsAvailable: (isAvailable: boolean) => void
  setTickets: (tickets: SupportTicket[] | ((prev: SupportTicket[]) => SupportTicket[])) => void
  reset: () => void
}

const initialSupportState = {
  isOpen: false,
  unreadCount: 0,
  isAvailable: false,
  tickets: [] as SupportTicket[],
}

export const useSupportStore = create<SupportState>((set) => ({
  ...initialSupportState,
  openSupport: () => set({ isOpen: true }),
  closeSupport: () => set({ isOpen: false }),
  setUnreadCount: (unreadCount) => set({ unreadCount }),
  setIsAvailable: (isAvailable) => set({ isAvailable }),
  setTickets: (tickets) =>
    set((state) => ({
      tickets: typeof tickets === 'function' ? tickets(state.tickets) : tickets,
    })),
  reset: () => set(initialSupportState),
}))
