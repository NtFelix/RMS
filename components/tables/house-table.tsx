"use client"

import React, { useState, useEffect, useCallback, useMemo, useReducer, MutableRefObject } from "react"
import { CheckedState } from "@radix-ui/react-checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { HouseContextMenu } from "@/components/houses/house-context-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { toast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { ChevronsUpDown, ArrowUp, ArrowDown, Home, MapPin, Ruler, Euro, TrendingUp, CheckCircle2, MoreVertical, X, Download, Trash2, Pencil, Copy } from "lucide-react"
import { ActionMenu } from "@/components/ui/action-menu"
import { formatPlzOrt, padPlz } from "@/lib/address"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { formatBulkDeleteSuffix } from "@/lib/bulk-delete-summary"
import { buildCsvContent, downloadCsv } from "@/lib/csv-export"
import { HOUSE_CSV_HEADERS, mapHouseToCsvRow } from "@/lib/csv-export-mappers"

export interface House {
  id: string
  name: string
  strasse?: string
  plz?: number | string | null
  ort: string
  size?: string
  rent?: string
  pricePerSqm?: string
  status?: string
  totalApartments?: number
  freeApartments?: number
}

export type SortKey = keyof Omit<House, 'totalApartments' | 'freeApartments'> | 'status'
export type SortDirection = "asc" | "desc"

interface HouseTableProps {
  filter: string
  searchQuery: string
  /** Nur Häuser aus diesen Orten anzeigen (leer = alle). */
  cityFilter?: string[]
  /** Kontrollierte Sortierung: alle drei Props gemeinsam setzen, sonst sortiert die Tabelle selbst. */
  sortKey?: SortKey
  sortDirection?: SortDirection
  onSortChange?: (key: SortKey, direction: SortDirection) => void
  reloadRef?: MutableRefObject<(() => void) | null>
  onEdit: (house: House) => void
  initialHouses?: House[]
  selectedHouses?: Set<string>
  onSelectionChange?: (selected: Set<string>) => void
  canEdit?: boolean
  canDelete?: boolean
}

interface SortState {
  sortKey: SortKey
  sortDirection: SortDirection
}

type SortAction =
  | { type: "TOGGLE"; payload: SortKey }
  | { type: "SET"; payload: SortState }

function sortReducer(state: SortState, action: SortAction): SortState {
  switch (action.type) {
    case "TOGGLE":
      if (state.sortKey === action.payload) {
        return { ...state, sortDirection: state.sortDirection === "asc" ? "desc" : "asc" }
      }
      return { sortKey: action.payload, sortDirection: "asc" }
    case "SET":
      return action.payload
    default:
      return state
  }
}

interface DialogState {
  showDeleteConfirm: boolean
  houseToDelete: House | null
  isDeleting: boolean
  showBulkDeleteConfirm: boolean
  isBulkDeleting: boolean
}

type DialogAction =
  | { type: "OPEN_DELETE"; payload: House }
  | { type: "CLOSE_DELETE" }
  | { type: "SET_DELETING"; payload: boolean }
  | { type: "OPEN_BULK_DELETE" }
  | { type: "CLOSE_BULK_DELETE" }
  | { type: "SET_BULK_DELETING"; payload: boolean }
  | { type: "RESET_ALL" }

const initialDialogState: DialogState = {
  showDeleteConfirm: false,
  houseToDelete: null,
  isDeleting: false,
  showBulkDeleteConfirm: false,
  isBulkDeleting: false,
}

function dialogReducer(state: DialogState, action: DialogAction): DialogState {
  switch (action.type) {
    case "OPEN_DELETE":
      return { ...state, showDeleteConfirm: true, houseToDelete: action.payload }
    case "CLOSE_DELETE":
      return { ...state, showDeleteConfirm: false, houseToDelete: null }
    case "SET_DELETING":
      return { ...state, isDeleting: action.payload }
    case "OPEN_BULK_DELETE":
      return { ...state, showBulkDeleteConfirm: true }
    case "CLOSE_BULK_DELETE":
      return { ...state, showBulkDeleteConfirm: false }
    case "SET_BULK_DELETING":
      return { ...state, isBulkDeleting: action.payload }
    case "RESET_ALL":
      return initialDialogState
    default:
      return state
  }
}

function BulkActionBar({
  selectedCount,
  onClearSelection,
  onExport,
  onDelete,
  canDelete,
}: {
  selectedCount: number;
  onClearSelection: () => void;
  onExport: () => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  return (
    <div className="mb-4 p-4 bg-primary/10 dark:bg-primary/20 border border-primary/20 rounded-lg flex items-center justify-between animate-in slide-in-from-top-2 duration-200">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            checked={true}
            onCheckedChange={onClearSelection}
            className="data-[state=checked]:bg-primary"
          />
          <span className="font-medium text-sm">
            {selectedCount} {selectedCount === 1 ? 'Haus' : 'Häuser'} ausgewählt
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          className="h-8 px-2 hover:bg-primary/20"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          className="h-8 gap-2"
        >
          <Download className="h-4 w-4" />
          Exportieren
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onDelete}
          disabled={!canDelete}
          className="h-8 gap-2 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
        >
          <Trash2 className="h-4 w-4" />
          Löschen
        </Button>
      </div>
    </div>
  );
}

/** Ort einzeilig (nur Stadt); die vollständige Adresse steht in einer Hover-Card, auf Touch-Geräten per Tipp. */
function HouseAddressCell({ house }: { house: House }) {
  const [open, setOpen] = useState(false)
  const plz = padPlz(house.plz)
  const city = (house.ort ?? '').trim().replace(/^\d{4,5}\s+/, '')
  const plzOrt = formatPlzOrt(house.plz, house.ort)
  const street = house.strasse?.trim()
  if (!city && !plz) return <>-</>

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText([street, plzOrt].filter(Boolean).join(', '))
      toast({ title: 'Adresse kopiert', variant: 'success' })
    } catch {
      toast({ title: 'Adresse konnte nicht kopiert werden', variant: 'destructive' })
    }
  }

  const free = house.freeApartments ?? 0
  const total = house.totalApartments ?? 0

  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={250} closeDelay={100}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className="whitespace-nowrap rounded-sm underline decoration-muted-foreground/40 decoration-dotted underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(e) => {
            // Nicht das Bearbeiten der Zeile auslösen; auf Touch-Geräten öffnet der Tipp die Karte
            e.stopPropagation()
            setOpen((v) => !v)
          }}
        >
          {city || plzOrt}
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        align="start"
        className="w-64 rounded-xl p-0"
        // Klicks in der (portalisierten) Karte bubbeln sonst bis zur Tabellenzeile
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2.5 p-3">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium leading-snug">{house.name}</p>
            {street && <p className="text-muted-foreground">{street}</p>}
            {plzOrt && <p className="text-muted-foreground">{plzOrt}</p>}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border-subtle px-3 py-2 text-xs text-muted-foreground">
          <span>
            {total === 0 ? 'Keine Wohnungen' : `${total} ${total === 1 ? 'Wohnung' : 'Wohnungen'} · ${free} frei`}
          </span>
          <button
            type="button"
            onClick={copyAddress}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            Kopieren
          </button>
        </div>
      </HoverCardContent>
    </HoverCard>
  )
}

function SortIcon({ currentSortKey, sortKey, sortDirection }: { currentSortKey: SortKey; sortKey: SortKey; sortDirection: SortDirection }) {
  // Inaktive Spalten zeigen den Sortier-Hinweis nur beim Hover, die aktive Sortierung bleibt sichtbar
  if (currentSortKey !== sortKey) {
    return <ChevronsUpDown className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover/header:opacity-100 group-focus-within/header:opacity-100" />
  }
  return sortDirection === "asc" ? (
    <ArrowUp className="size-3.5 text-foreground" />
  ) : (
    <ArrowDown className="size-3.5 text-foreground" />
  )
}

function TableHeaderCell({ sortKey, currentSortKey, sortDirection, children, className = '', icon: Icon, sortable = true, onSort }: {
  sortKey: SortKey;
  currentSortKey: SortKey;
  sortDirection: SortDirection;
  children: React.ReactNode;
  className?: string;
  icon: React.ElementType;
  sortable?: boolean;
  onSort: (key: SortKey) => void;
}) {
  return (
    <TableHead
      className={`${className} group/header h-10 whitespace-nowrap text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent`}
      aria-sort={sortable && currentSortKey === sortKey ? (sortDirection === "asc" ? "ascending" : "descending") : undefined}
    >
      <div
        onClick={() => sortable && onSort(sortKey)}
        onKeyDown={(e) => { if (sortable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSort(sortKey) } }}
        role={sortable ? 'button' : undefined}
        tabIndex={sortable ? 0 : undefined}
        className={`-ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring ${sortable ? 'cursor-pointer transition-colors hover:bg-muted' : ''}`}
      >
        <Icon className="size-3.5 text-muted-foreground" />
        {children}
        {sortable && <SortIcon currentSortKey={currentSortKey} sortKey={sortKey} sortDirection={sortDirection} />}
      </div>
    </TableHead>
  );
}

function DeleteConfirmDialog({
  open,
  onOpenChange,
  houseName,
  isDeleting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseName: string;
  isDeleting: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sind Sie sicher?</AlertDialogTitle>
          <AlertDialogDescription>
            Möchten Sie das Haus &quot;{houseName}&quot; wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Abbrechen</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isDeleting} className="bg-red-600 hover:bg-red-700">
            {isDeleting ? "Löschen..." : "Löschen"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BulkDeleteConfirmDialog({
  open,
  onOpenChange,
  selectedCount,
  isBulkDeleting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedCount: number;
  isBulkDeleting: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mehrere Häuser löschen?</AlertDialogTitle>
          <AlertDialogDescription>
            Möchten Sie wirklich {selectedCount} Häuser löschen? Diese Aktion kann nicht rückgängig gemacht werden.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isBulkDeleting}>Abbrechen</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isBulkDeleting} className="bg-red-600 hover:bg-red-700">
            {isBulkDeleting ? "Lösche..." : `${selectedCount} Häuser löschen`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function HouseTableRow({ house, isLastRow, isSelected, selectedHouses, onSelectHouse, onEdit, contextMenuRefs, flags }: {
  house: House;
  isLastRow: boolean;
  isSelected: boolean;
  selectedHouses: Set<string>;
  onSelectHouse: (id: string, checked: CheckedState) => void;
  onEdit: (house: House) => void;
  contextMenuRefs: React.MutableRefObject<Map<string, HTMLElement>>;
  flags: { canEdit: boolean; canDelete: boolean };
}) {
  return (
    <HouseContextMenu
      house={house}
      onEdit={() => onEdit(house)}
      onRefresh={() => {}}
      canEdit={flags.canEdit}
      canDelete={flags.canDelete}
    >
      <TableRow
        ref={(el) => {
          if (el) {
            contextMenuRefs.current.set(house.id, el)
          } else {
            contextMenuRefs.current.delete(house.id)
          }
        }}
        className={`relative transition-colors duration-200 ease-out ${flags.canEdit ? 'cursor-pointer' : ''} ${isSelected
          ? `bg-primary/10 dark:bg-primary/20 ${isLastRow ? 'rounded-b-lg' : ''}`
          : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
        }`}
        onClick={flags.canEdit ? () => onEdit(house) : undefined}
      >
        <TableCell
          className={`py-4 ${isSelected && isLastRow ? 'rounded-bl-lg' : ''}`}
          onClick={(event) => event.stopPropagation()}
        >
          {/* Flex statt inline-block: sonst sitzt die Checkbox auf der Textgrundlinie, ein paar Pixel über der Zeilenmitte */}
          <div className="flex items-center">
            <Checkbox
              aria-label={`Haus ${house.name} auswählen`}
              checked={selectedHouses.has(house.id)}
              onCheckedChange={(checked) => onSelectHouse(house.id, checked)}
            />
          </div>
        </TableCell>
        <TableCell className={`font-medium py-4 dark:text-[#f3f4f6]`}>{house.name}</TableCell>
        <TableCell className={`py-4 dark:text-[#f3f4f6]`}><HouseAddressCell house={house} /></TableCell>
        <TableCell className={`py-4 dark:text-[#f3f4f6]`}>{house.size ? `${house.size} m²` : "-"}</TableCell>
        <TableCell className={`py-4 dark:text-[#f3f4f6]`}>{house.rent ? `${house.rent} €` : "-"}</TableCell>
        <TableCell className={`py-4 dark:text-[#f3f4f6]`}>{house.pricePerSqm ? `${house.pricePerSqm} €/m²` : "-"}</TableCell>
        <TableCell className={`py-4`}>
          {(house.totalApartments ?? 0) === 0 ? (
            <Badge variant="outline" className="bg-gray-50 text-gray-700 hover:bg-gray-50 dark:bg-gray-800/50 dark:text-gray-300">
              Keine Wohnungen
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className={
                (house.freeApartments ?? 0) > 0
                  ? "bg-blue-50 text-blue-700 hover:bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400"
                  : "bg-green-50 text-green-700 hover:bg-green-50 dark:bg-green-900/30 dark:text-green-400"
              }
            >
              {(house.totalApartments ?? 0) - (house.freeApartments ?? 0)}/{house.totalApartments ?? 0} belegt
            </Badge>
          )}
        </TableCell>
        <TableCell
          className={`py-2 pr-2 text-right w-[130px] ${isSelected && isLastRow ? 'rounded-br-lg' : ''}`}
          onClick={(event) => event.stopPropagation()}
        >
          <ActionMenu
            actions={[
              {
                id: `edit-${house.id}`,
                icon: Pencil,
                label: "Bearbeiten",
                onClick: () => onEdit(house),
                variant: 'primary',
                disabled: !flags.canEdit,
                tooltip: !flags.canEdit ? "Keine Berechtigung zum Bearbeiten" : undefined,
              },
              {
                id: `more-${house.id}`,
                icon: MoreVertical,
                label: "Mehr Optionen",
                onClick: (e) => {
                  if (!e) return;
                  const rowElement = contextMenuRefs.current.get(house.id)
                  if (rowElement) {
                    const contextMenuEvent = new MouseEvent('contextmenu', {
                      bubbles: true,
                      cancelable: true,
                      view: window,
                      clientX: e.clientX,
                      clientY: e.clientY,
                    })
                    rowElement.dispatchEvent(contextMenuEvent)
                  }
                },
                variant: 'default',
              }
            ]}
            shape="pill"
            visibility="always"
            className="inline-flex"
          />
        </TableCell>
      </TableRow>
    </HouseContextMenu>
  );
}

function HouseTableContent({
  allSelected,
  partiallySelected,
  handleSelectAll,
  sortKey,
  sortDirection,
  handleSort,
  sortedAndFilteredData,
  selectedHouses,
  handleSelectHouse,
  onEdit,
  canEdit,
  canDelete,
  contextMenuRefs,
}: {
  allSelected: boolean;
  partiallySelected: boolean;
  handleSelectAll: (checked: CheckedState) => void;
  sortKey: SortKey;
  sortDirection: SortDirection;
  handleSort: (key: SortKey) => void;
  sortedAndFilteredData: House[];
  selectedHouses: Set<string>;
  handleSelectHouse: (id: string, checked: CheckedState) => void;
  onEdit: (house: House) => void;
  canEdit: boolean;
  canDelete: boolean;
  contextMenuRefs: React.MutableRefObject<Map<string, HTMLElement>>;
}) {
  return (
    <div className="overflow-x-auto -mx-4 sm:mx-0">
      <div className="inline-block min-w-full align-middle">
        <Table className="min-w-full">
          <TableHeader>
            {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
            <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
              <TableHead className="h-10 w-12 pl-0 pr-0 -ml-2 hover:bg-transparent dark:hover:bg-transparent">
                <div className="flex items-center justify-start w-6 h-6 rounded-md transition-transform duration-100">
                  <Checkbox
                    aria-label="Alle Häuser auswählen"
                    checked={allSelected ? true : partiallySelected ? "indeterminate" : false}
                    onCheckedChange={handleSelectAll}
                    className="transition-transform duration-100 hover:scale-105"
                  />
                </div>
              </TableHead>
              <TableHeaderCell sortKey="name" currentSortKey={sortKey} sortDirection={sortDirection} className="w-[250px]" icon={Home} onSort={handleSort}>Häuser</TableHeaderCell>
              <TableHeaderCell sortKey="ort" currentSortKey={sortKey} sortDirection={sortDirection} icon={MapPin} onSort={handleSort}>Ort</TableHeaderCell>
              <TableHeaderCell sortKey="size" currentSortKey={sortKey} sortDirection={sortDirection} icon={Ruler} onSort={handleSort}>Größe</TableHeaderCell>
              <TableHeaderCell sortKey="rent" currentSortKey={sortKey} sortDirection={sortDirection} icon={Euro} onSort={handleSort}>Miete</TableHeaderCell>
              <TableHeaderCell sortKey="pricePerSqm" currentSortKey={sortKey} sortDirection={sortDirection} icon={TrendingUp} onSort={handleSort}>Miete pro m²</TableHeaderCell>
              <TableHeaderCell sortKey="status" currentSortKey={sortKey} sortDirection={sortDirection} icon={CheckCircle2} onSort={handleSort}>Status</TableHeaderCell>
              <TableHeaderCell sortKey="name" currentSortKey={sortKey} sortDirection={sortDirection} className="w-[80px] pr-2" icon={Pencil} sortable={false} onSort={handleSort}>Aktionen</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedAndFilteredData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center">
                  Keine Häuser gefunden.
                </TableCell>
              </TableRow>
            ) : (
              sortedAndFilteredData.map((house, index) => {
                const isLastRow = index === sortedAndFilteredData.length - 1
                const isSelected = selectedHouses.has(house.id)
                return (
                  <HouseTableRow
                    key={house.id}
                    house={house}
                    isLastRow={isLastRow}
                    isSelected={isSelected}
                    selectedHouses={selectedHouses}
                    onSelectHouse={handleSelectHouse}
                    onEdit={onEdit}
                    contextMenuRefs={contextMenuRefs}
                    flags={{ canEdit, canDelete }}
                  />
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// Zahlen in der Tabelle sind de-DE formatiert ("2.500,00"); parseFloat läse daraus 2.5. Nur reine Zahlen werden
// numerisch verglichen, alles andere (Namen, Orte) per localeCompare.
const GERMAN_NUMBER = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/
export function parseSortNumber(value: unknown): number {
  if (typeof value === "number") return value
  const str = String(value).trim()
  // "16.67" ist ein Dezimalpunkt, "2.500" ein Tausenderpunkt (de-DE)
  if (PLAIN_NUMBER.test(str) && !/^-?\d{1,3}(\.\d{3})+$/.test(str)) return Number(str)
  return GERMAN_NUMBER.test(str) ? Number(str.replace(/\./g, "").replace(",", ".")) : NaN
}

function useHouseTable({ filter, searchQuery, cityFilter, sortKey: controlledSortKey, sortDirection: controlledSortDirection, onSortChange, reloadRef, initialHouses, selectedHouses: externalSelectedHouses, onSelectionChange }: {
  filter?: string;
  searchQuery?: string;
  cityFilter?: string[];
  sortKey?: SortKey;
  sortDirection?: SortDirection;
  onSortChange?: (key: SortKey, direction: SortDirection) => void;
  reloadRef?: React.MutableRefObject<(() => void) | null>;
  initialHouses?: House[];
  selectedHouses?: Set<string>;
  onSelectionChange?: (houses: Set<string>) => void;
}) {
  const router = useRouter()
  const [houses, setHouses] = useState<House[]>(initialHouses ?? [])
  const [internalSort, dispatchSort] = useReducer(sortReducer, { sortKey: "name" as SortKey, sortDirection: "asc" as SortDirection })
  const isSortControlled = controlledSortKey !== undefined && controlledSortDirection !== undefined && !!onSortChange
  const sortKey = isSortControlled ? controlledSortKey : internalSort.sortKey
  const sortDirection = isSortControlled ? controlledSortDirection : internalSort.sortDirection
  const [internalSelectedHouses, setInternalSelectedHouses] = useState<Set<string>>(new Set())
  const [dialogState, dispatchDialog] = useReducer(dialogReducer, initialDialogState)
  // Stable ref-shaped holder, lazily created once (no ref `.current` write during render)
  const [contextMenuRefs] = useState<React.MutableRefObject<Map<string, HTMLElement>>>(() => ({
    current: new Map<string, HTMLElement>(),
  }))

  const selectedHouses = externalSelectedHouses ?? internalSelectedHouses
  const setSelectedHouses = onSelectionChange ?? setInternalSelectedHouses

  const fetchHouses = useCallback(async () => {
    try {
      const res = await fetch("/api/haeuser")
      if (res.ok) {
        const data = await res.json()
        setHouses(data)
        return data
      }
      return []
    } catch (error) {
      console.error('Error fetching houses:', error)
      return []
    }
  }, [])

  useEffect(() => {
    if (reloadRef) {
      reloadRef.current = fetchHouses
    }
    if (!initialHouses || initialHouses.length === 0) {
      fetchHouses()
    }
    return () => {
      if (reloadRef) {
        reloadRef.current = null
      }
    }
  }, [fetchHouses, initialHouses, reloadRef])

  const sortedAndFilteredData = useMemo(() => {
    let result = [...houses]

    if (filter === "full") {
      result = result.filter((house) => house.freeApartments === 0)
    } else if (filter === "vacant") {
      result = result.filter((house) => (house.freeApartments ?? 0) > 0)
    }

    if (cityFilter && cityFilter.length > 0) {
      const cities = new Set(cityFilter)
      result = result.filter((house) => !!house.ort && cities.has(house.ort))
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      result = result.filter(
        (house) =>
          house.name.toLowerCase().includes(query) ||
          (house.ort && house.ort.toLowerCase().includes(query)) ||
          (house.size && house.size.toLowerCase().includes(query)) ||
          (house.rent && house.rent.toLowerCase().includes(query)) ||
          (house.pricePerSqm && house.pricePerSqm.toLowerCase().includes(query))
      )
    }

    if (sortKey) {
      result.sort((a, b) => {
        let valA, valB

        if (sortKey === 'status') {
          valA = (a.totalApartments ?? 0) - (a.freeApartments ?? 0)
          valB = (b.totalApartments ?? 0) - (b.freeApartments ?? 0)
        } else {
          valA = a[sortKey]
          valB = b[sortKey]
        }

        if (valA === undefined || valA === null) valA = ''
        if (valB === undefined || valB === null) valB = ''

        const numA = parseSortNumber(valA);
        const numB = parseSortNumber(valB);

        if (!isNaN(numA) && !isNaN(numB)) {
          if (numA < numB) return sortDirection === "asc" ? -1 : 1;
          if (numA > numB) return sortDirection === "asc" ? 1 : -1;
          return 0;
        } else {
          const strA = String(valA);
          const strB = String(valB);
          return sortDirection === "asc" ? strA.localeCompare(strB) : strB.localeCompare(strA);
        }
      })
    }

    return result
  }, [houses, filter, searchQuery, cityFilter, sortKey, sortDirection])

  const visibleHouseIds = useMemo(() => sortedAndFilteredData.map((house) => house.id), [sortedAndFilteredData])

  // Ausgeblendete Häuser (Filter, Suche, Ortsfilter, nach dem Neuladen entfernte) verlassen die Auswahl,
  // sonst wirken Löschen und Export auf Zeilen, die der Nutzer nicht mehr sieht
  useEffect(() => {
    const visible = new Set(visibleHouseIds)
    const kept = Array.from(selectedHouses).filter((id) => visible.has(id))
    if (kept.length !== selectedHouses.size) setSelectedHouses(new Set(kept))
  }, [visibleHouseIds, selectedHouses, setSelectedHouses])

  const allSelected = visibleHouseIds.length > 0 && visibleHouseIds.every((id) => selectedHouses.has(id))
  const partiallySelected = visibleHouseIds.some((id) => selectedHouses.has(id)) && !allSelected

  const handleSelectAll = (checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedHouses)
    if (isChecked) {
      visibleHouseIds.forEach((id) => next.add(id))
    } else {
      visibleHouseIds.forEach((id) => next.delete(id))
    }
    setSelectedHouses(next)
  }

  const handleSelectHouse = (houseId: string, checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedHouses)
    if (isChecked) {
      next.add(houseId)
    } else {
      next.delete(houseId)
    }
    setSelectedHouses(next)
  }

  const handleSort = (key: SortKey) => {
    if (isSortControlled) {
      // Gleiche Umschalt-Logik wie sortReducer
      onSortChange(key, key === sortKey ? (sortDirection === "asc" ? "desc" : "asc") : "asc")
      return
    }
    dispatchSort({ type: "TOGGLE", payload: key })
  }

  const handleBulkDelete = async () => {
    if (selectedHouses.size === 0) return;

    dispatchDialog({ type: "SET_BULK_DELETING", payload: true });
    const selectedIds = Array.from(selectedHouses);

    try {
      const response = await fetch('/api/haeuser/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Fehler beim Löschen der Häuser.');
      }

      // Teilerfolg (z. B. ein Mieter mit hinterlegter Kaution im Haus): die Route nennt die Gründe der abgelehnten Löschungen.
      const { successCount, reasons = [] } = await response.json();
      const failedCount = selectedIds.length - successCount;

      dispatchDialog({ type: "CLOSE_BULK_DELETE" });
      setSelectedHouses(new Set());

      if (successCount > 0) {
        toast({
          title: "Erfolg",
          description: `${successCount} Häuser erfolgreich gelöscht${formatBulkDeleteSuffix(failedCount, reasons)}`,
          variant: "success",
        });

        await fetchHouses();
        router.refresh();
      } else {
        toast({
          title: "Fehler",
          description: "Keine Häuser konnten gelöscht werden.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Bulk delete error:", error);
      toast({
        title: "Fehler",
        description: error instanceof Error ? error.message : "Ein Fehler ist beim Löschen der Häuser aufgetreten.",
        variant: "destructive",
      });
    } finally {
      dispatchDialog({ type: "SET_BULK_DELETING", payload: false });
    }
  }

  const handleBulkExport = () => {
    const selectedHousesData = houses.filter(h => selectedHouses.has(h.id))
    const csvContent = buildCsvContent(
      HOUSE_CSV_HEADERS,
      selectedHousesData.map(mapHouseToCsvRow)
    )
    downloadCsv(csvContent, `haeuser_export_${new Date().toISOString().split('T')[0]}.csv`)

    toast({
      title: "Export erfolgreich",
      description: `${selectedHouses.size} Häuser exportiert.`,
      variant: "success",
    })
  }

  const handleDeleteConfirm = async () => {
    if (!dialogState.houseToDelete) return
    dispatchDialog({ type: "SET_DELETING", payload: true })

    try {
      const response = await fetch(`/api/haeuser/${dialogState.houseToDelete.id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        toast({
          title: 'Haus gelöscht',
          description: `Das Haus "${dialogState.houseToDelete.name}" wurde erfolgreich gelöscht.`,
          variant: 'success',
        })
        await fetchHouses()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Löschen fehlgeschlagen')
      }
    } catch (error) {
      toast({
        title: 'Fehler',
        description: error instanceof Error ? error.message : 'Ein Fehler ist beim Löschen aufgetreten',
        variant: 'destructive',
      })
    } finally {
      dispatchDialog({ type: "CLOSE_DELETE" })
      dispatchDialog({ type: "SET_DELETING", payload: false })
    }
  }

  return {
    selectedHouses,
    setSelectedHouses,
    allSelected,
    partiallySelected,
    handleSelectAll,
    handleSelectHouse,
    handleSort,
    handleBulkDelete,
    handleBulkExport,
    handleDeleteConfirm,
    sortedAndFilteredData,
    sortKey,
    sortDirection,
    dialogState,
    dispatchDialog,
    contextMenuRefs,
    fetchHouses,
  }
}

export function HouseTable({ filter, searchQuery, cityFilter, sortKey: sortKeyProp, sortDirection: sortDirectionProp, onSortChange, reloadRef, onEdit, initialHouses, selectedHouses: externalSelectedHouses, onSelectionChange, canEdit = true, canDelete = true }: HouseTableProps) {
  const {
    selectedHouses,
    setSelectedHouses,
    allSelected,
    partiallySelected,
    handleSelectAll,
    handleSelectHouse,
    handleSort,
    handleBulkDelete,
    handleBulkExport,
    handleDeleteConfirm,
    sortedAndFilteredData,
    sortKey,
    sortDirection,
    dialogState,
    dispatchDialog,
    contextMenuRefs,
  } = useHouseTable({ filter, searchQuery, cityFilter, sortKey: sortKeyProp, sortDirection: sortDirectionProp, onSortChange, reloadRef, initialHouses, selectedHouses: externalSelectedHouses, onSelectionChange })

  return (
    <div className="rounded-lg">
      {!externalSelectedHouses && selectedHouses.size > 0 && (
        <BulkActionBar
          selectedCount={selectedHouses.size}
          onClearSelection={() => setSelectedHouses(new Set())}
          onExport={handleBulkExport}
          onDelete={() => dispatchDialog({ type: "OPEN_BULK_DELETE" })}
          canDelete={canDelete}
        />
      )}
      <HouseTableContent
        allSelected={allSelected}
        partiallySelected={partiallySelected}
        handleSelectAll={handleSelectAll}
        sortKey={sortKey}
        sortDirection={sortDirection}
        handleSort={handleSort}
        sortedAndFilteredData={sortedAndFilteredData}
        selectedHouses={selectedHouses}
        handleSelectHouse={handleSelectHouse}
        onEdit={onEdit}
        canEdit={canEdit}
        canDelete={canDelete}
        contextMenuRefs={contextMenuRefs}
      />

      <DeleteConfirmDialog
        open={dialogState.showDeleteConfirm}
        onOpenChange={(open) => !open && dispatchDialog({ type: "CLOSE_DELETE" })}
        houseName={dialogState.houseToDelete?.name ?? ""}
        isDeleting={dialogState.isDeleting}
        onConfirm={handleDeleteConfirm}
      />

      <BulkDeleteConfirmDialog
        open={dialogState.showBulkDeleteConfirm}
        onOpenChange={(open) => !open && dispatchDialog({ type: "CLOSE_BULK_DELETE" })}
        selectedCount={selectedHouses.size}
        isBulkDeleting={dialogState.isBulkDeleting}
        onConfirm={handleBulkDelete}
      />
    </div>
  )
}
