import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface RailLabelsState {
  /** Name under each icon of the primary rail; off by default (icons only). */
  showLabels: boolean;
  setShowLabels: (showLabels: boolean) => void;
}

export const useRailLabelsStore = create<RailLabelsState>()(
  persist(
    (set) => ({
      showLabels: false,
      setShowLabels: (showLabels) => set({ showLabels }),
    }),
    { name: 'rail-labels-preference-storage' }
  )
);
