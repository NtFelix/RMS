"use client";

import { useCallback, useEffect, useState } from "react"
import type { CheckedState } from "@radix-ui/react-checkbox"

/** Entfernt ausgeblendete IDs; ändert sich nichts, kommt dieselbe Set-Instanz zurück (kein unnötiges Update). */
function keepVisible(selected: Set<string>, visibleIds: readonly string[]): Set<string> {
  const visible = new Set(visibleIds)
  const kept = Array.from(selected).filter((id) => visible.has(id))
  return kept.length === selected.size ? selected : new Set(kept)
}

/**
 * Zeilenauswahl einer Tabelle, kontrolliert (`selected` + `onSelectionChange` von der Seite) oder intern.
 *
 * Ausgeblendete Zeilen (Filter, Suche, neu geladene Daten) verlassen die Auswahl, sonst wirken Löschen, Zuweisen und
 * Export auf Zeilen, die der Nutzer nicht mehr sieht. `visibleIds` muss memoisiert sein: eine neue Instanz heißt
 * "Sichtbarkeit hat sich geändert".
 */
export function useTableSelection(
  visibleIds: readonly string[],
  selectedProp: Set<string> | undefined,
  onSelectionChange: ((selected: Set<string>) => void) | undefined
) {
  const [internalSelected, setInternalSelected] = useState<Set<string>>(() => new Set())

  // Interne Auswahl: beim Rendern an die neue Sichtbarkeit anpassen (React-Muster "State bei Prop-Wechsel anpassen"),
  // ohne Effect und ohne zusätzlichen sichtbaren Render
  const [prunedFor, setPrunedFor] = useState(visibleIds)
  if (prunedFor !== visibleIds) {
    setPrunedFor(visibleIds)
    setInternalSelected((prev) => keepVisible(prev, visibleIds))
  }

  // Kontrollierte Auswahl gehört der Seite: sie erfährt von ausgeblendeten Zeilen erst nach dem Rendern. Während des
  // Renderns darf die Tabelle den State der Seite nicht setzen, daher bleibt das ein Effect.
  useEffect(() => {
    if (!selectedProp || !onSelectionChange) return
    const kept = keepVisible(selectedProp, visibleIds)
    // react-doctor-disable-next-line react-doctor/no-pass-data-to-parent
    if (kept !== selectedProp) onSelectionChange(kept)
  }, [selectedProp, visibleIds, onSelectionChange])

  const selected = selectedProp ?? internalSelected
  const setSelected = useCallback(
    (next: Set<string>) => {
      if (onSelectionChange) onSelectionChange(next)
      else setInternalSelected(next)
    },
    [onSelectionChange]
  )

  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id))
  const partiallySelected = !allSelected && visibleIds.some((id) => selected.has(id))

  const handleSelectAll = useCallback(
    (checked: CheckedState) => {
      const next = new Set(selected)
      if (checked === true) visibleIds.forEach((id) => next.add(id))
      else visibleIds.forEach((id) => next.delete(id))
      setSelected(next)
    },
    [selected, visibleIds, setSelected]
  )

  const handleSelectOne = useCallback(
    (id: string, checked: CheckedState) => {
      const next = new Set(selected)
      if (checked === true) next.add(id)
      else next.delete(id)
      setSelected(next)
    },
    [selected, setSelected]
  )

  return { selected, setSelected, allSelected, partiallySelected, handleSelectAll, handleSelectOne }
}
