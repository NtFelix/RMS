"use client"

import React, { useMemo, MutableRefObject } from "react"
import { CheckedState } from "@radix-ui/react-checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { ApartmentContextMenu } from "@/components/apartments/apartment-context-menu"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel
} from "@/components/ui/alert-dialog"
import { toast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { ChevronsUpDown, ArrowUp, ArrowDown, Home, Ruler, Euro, Building2, CheckCircle2, MoreVertical, X, Download, Trash2, Pencil, Gauge, TrendingUp } from "lucide-react"
import { formatNumber } from "@/utils/format"
import { useOnboardingStore } from "@/hooks/use-onboarding-store"
import { useModalStore } from "@/hooks/use-modal-store"
import { ActionMenu } from "@/components/ui/action-menu"
import { cn } from "@/lib/utils"
import { formatBulkDeleteSuffix } from "@/lib/bulk-delete-summary"
import { APARTMENT_TABLE_COLUMNS, APARTMENT_TABLE_MIN_WIDTH } from "@/components/tables/apartment-table-columns"

export interface Apartment {
  id: string
  name: string
  groesse: number
  miete: number
  haus_id?: string
  Haeuser?: { name: string } | null;
  status: 'frei' | 'vermietet'
  tenant?: {
    id: string
    name: string
    einzug?: string
    auszug?: string
  } | null
  /** `false`: the user may not see tenants (mieter:ansehen); `tenant` is then absent. Absent/`true`: as before. */
  tenantAccess?: boolean
}

export type ApartmentSortKey = "name" | "groesse" | "miete" | "pricePerSqm" | "haus" | "status"
export type SortDirection = "asc" | "desc"

interface ApartmentTableProps {
  filter: string
  searchQuery: string
  /** Nur Wohnungen aus diesen Häusern anzeigen (Haus-IDs, leer = alle). */
  houseFilter?: string[]
  /** Kontrollierte Sortierung: alle drei Props gemeinsam setzen, sonst sortiert die Tabelle selbst. */
  sortKey?: ApartmentSortKey
  sortDirection?: SortDirection
  onSortChange?: (key: ApartmentSortKey, direction: SortDirection) => void
  reloadRef?: MutableRefObject<(() => void) | null>
  onEdit?: (apt: Apartment) => void
  onTableRefresh?: () => Promise<void>
  onDelete?: (id: string) => void
  initialApartments?: Apartment[]
  selectedApartments?: Set<string>
  onSelectionChange?: (selected: Set<string>) => void
  canEdit?: boolean
  canDelete?: boolean
  canViewMeters?: boolean
}

// --- Sub-components ---

interface TableHeaderCellProps {
  sortKey?: ApartmentSortKey;
  currentSortKey: ApartmentSortKey;
  sortDirection: SortDirection;
  children: React.ReactNode;
  className?: string;
  icon: React.ElementType;
  sortable?: boolean;
  onSort?: (key: ApartmentSortKey) => void;
}

// Inaktive Spalten zeigen den Sortier-Hinweis nur beim Hover, die aktive Sortierung bleibt sichtbar
function SortIcon({ active, sortDirection }: { active: boolean; sortDirection: SortDirection }) {
  if (!active) {
    return <ChevronsUpDown className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover/header:opacity-100 group-focus-within/header:opacity-100" />
  }
  return sortDirection === "asc" ? (
    <ArrowUp className="size-3.5 text-foreground" />
  ) : (
    <ArrowDown className="size-3.5 text-foreground" />
  )
}

const TableHeaderCell = ({
  sortKey,
  currentSortKey,
  sortDirection,
  children,
  className,
  icon: Icon,
  sortable = true,
  onSort,
}: TableHeaderCellProps) => {
  const isSortable = sortable && !!sortKey
  const isActive = isSortable && currentSortKey === sortKey
  const inner = (
    <>
      <Icon className="size-3.5 text-muted-foreground" />
      {children}
      {isSortable && <SortIcon active={isActive} sortDirection={sortDirection} />}
    </>
  )
  const innerClass = "-ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1"

  return (
    <TableHead
      className={cn("group/header h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent", className)}
      aria-sort={isActive ? (sortDirection === "asc" ? "ascending" : "descending") : undefined}
    >
      {isSortable ? (
        <button
          onClick={() => onSort?.(sortKey)}
          type="button"
          className={cn(innerClass, "cursor-pointer outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring")}
        >
          {inner}
        </button>
      ) : (
        <div className={innerClass}>{inner}</div>
      )}
    </TableHead>
  );
};

interface ApartmentBulkActionsProps {
  selectedCount: number;
  onClearSelection: () => void;
  onExport: () => void;
  onDeleteConfirm: () => void;
  canDelete?: boolean;
}

const ApartmentBulkActions = ({ selectedCount, onClearSelection, onExport, onDeleteConfirm, canDelete = true }: ApartmentBulkActionsProps) => (
  <div className="mb-4 p-4 bg-primary/10 dark:bg-primary/20 border border-primary/20 rounded-lg flex items-center justify-between animate-in slide-in-from-top-2 duration-200">
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-2">
        <Checkbox
          checked={true}
          onCheckedChange={onClearSelection}
          className="data-[state=checked]:bg-primary"
        />
        <span className="font-medium text-sm">
          {selectedCount} {selectedCount === 1 ? 'Wohnung' : 'Wohnungen'} ausgewählt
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
        onClick={onDeleteConfirm}
        disabled={!canDelete}
        className="h-8 gap-2 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
      >
        <Trash2 className="h-4 w-4" />
        Löschen
      </Button>
    </div>
  </div>
);

interface ApartmentTableRowProps {
  apt: Apartment;
  index: number;
  isSelected: boolean;
  isLastRow: boolean;
  onSelect: (id: string, checked: CheckedState) => void;
  onEdit?: (apt: Apartment) => void;
  onRefresh?: () => void | Promise<void>;
  contextMenuRefs: React.MutableRefObject<Map<string, HTMLElement>>;
  canEdit?: boolean;
  canDelete?: boolean;
  canViewMeters?: boolean;
}

const ApartmentTableRowItem = React.memo(({ apt, index, isSelected, isLastRow, onSelect, onEdit, onRefresh, contextMenuRefs, canEdit = true, canDelete = true, canViewMeters = true }: ApartmentTableRowProps) => (
  <ApartmentContextMenu
    key={apt.id}
    apartment={apt}
    onEdit={() => onEdit?.(apt)}
    onRefresh={() => {
      if (onRefresh) onRefresh();
    }}
    canEdit={canEdit}
    canDelete={canDelete}
    canViewMeters={canViewMeters}
  >
    <TableRow
      ref={(el) => {
        if (el) contextMenuRefs.current.set(apt.id, el)
        else contextMenuRefs.current.delete(apt.id)
      }}
      className={cn(
        "relative transition-colors duration-200 ease-out",
        canEdit && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        isSelected
          ? `bg-primary/10 dark:bg-primary/20 ${isLastRow ? 'rounded-b-lg' : ''}`
          : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
      )}
      onClick={canEdit ? () => onEdit?.(apt) : undefined}
      // Tastatur: Enter öffnet die Wohnung; Tasten in Checkbox und Aktionen (Ziel != Zeile) bleiben unberührt
      tabIndex={canEdit ? 0 : undefined}
      onKeyDown={canEdit ? (event) => {
        if (event.target === event.currentTarget && event.key === 'Enter') {
          event.preventDefault()
          onEdit?.(apt)
        }
      } : undefined}
    >
      <TableCell
        className={`py-4 ${isSelected && isLastRow ? 'rounded-bl-lg' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Flex statt inline-block: sonst sitzt die Checkbox auf der Textgrundlinie, ein paar Pixel über der Zeilenmitte */}
        <div className="flex items-center">
          <Checkbox
            aria-label={`Wohnung ${apt.name} auswählen`}
            checked={isSelected}
            onCheckedChange={(checked) => onSelect(apt.id, checked)}
          />
        </div>
      </TableCell>
      {/* Einzeilig; lange Namen werden gekürzt, der volle Name steht im Tooltip */}
      {/* Alle Textzellen einzeilig mit Ellipsis (truncate in einem Block-Element): bei table-fixed bestimmen allein die
          <col>-Breiten das Raster. Wohnung und Haus sind die einzigen Spalten, die kürzen können; der volle Text steht im
          title (native Hover-Beschriftung), eine eigene Hover-Karte würde nichts Weiteres zeigen. */}
      <TableCell className={`font-medium py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
        <span className="block truncate" title={apt.name}>{apt.name}</span>
      </TableCell>
      <TableCell className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
        <span className="block truncate">{formatNumber(apt.groesse)} m²</span>
      </TableCell>
      <TableCell className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
        <span className="block truncate">{formatNumber(apt.miete)} €</span>
      </TableCell>
      <TableCell className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
        <span className="block truncate">{formatNumber(apt.miete / apt.groesse)} €/m²</span>
      </TableCell>
      <TableCell className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
        <span className="block truncate" title={apt.Haeuser?.name || undefined}>{apt.Haeuser?.name || '-'}</span>
      </TableCell>
      <TableCell className={`py-4 px-3 md:px-3`}>
        {apt.status === 'vermietet' ? (
          <Badge variant="outline" className="bg-green-50 text-green-700 hover:bg-green-50 dark:bg-green-900/30 dark:text-green-400">
            vermietet
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 hover:bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400">
            frei
          </Badge>
        )}
      </TableCell>
      <TableCell
        // md:-Varianten nötig: TableCell setzt ab md `md:p-4`, das pl-0/pr-2 sonst überstimmt (die Buttons ragten aus der Spalte)
        className={`py-2 pl-0 pr-2 md:py-4 md:pl-0 md:pr-2 text-right ${isSelected && isLastRow ? 'rounded-br-lg' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <ActionMenu
          actions={[
            {
              id: `edit-${apt.id}`,
              icon: Pencil,
              label: "Bearbeiten",
              onClick: () => onEdit?.(apt),
              variant: 'primary' as const,
              disabled: !canEdit,
              tooltip: !canEdit ? "Keine Berechtigung zum Bearbeiten" : undefined,
            },
            ...(canViewMeters ? [{
              id: `meter-${apt.id}`,
              icon: Gauge,
              label: "Zähler verwalten",
              onClick: () => {
                useOnboardingStore.getState().completeStep('create-meter-select');
                useModalStore.getState().openZaehlerModal(apt.id, apt.name);
              },
              variant: 'default' as const,
            }] : []),
            {
              id: index === 0 ? "apartment-menu-trigger-0" : `more-${apt.id}`,
              icon: MoreVertical,
              label: "Mehr Optionen",
              onClick: (e) => {
                if (index === 0) {
                  useOnboardingStore.getState().completeStep('create-meter-open-menu');
                }
                if (!e) return;
                const rowElement = contextMenuRefs.current.get(apt.id)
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
              variant: 'default' as const,
            }
          ]}
          shape="pill"
          visibility="always"
          // Rechtsbündig in der festen Aktionen-Spalte: die Buttons verbreitern die Spalte nicht
          className="ml-auto flex w-fit"
        />
      </TableCell>
    </TableRow>
  </ApartmentContextMenu>
));

ApartmentTableRowItem.displayName = "ApartmentTableRowItem";

// --- Reducer and main component ---

type ApartmentState = {
  sortKey: ApartmentSortKey;
  sortDirection: SortDirection;
  internalSelectedApartments: Set<string>;
  showBulkDeleteConfirm: boolean;
  isBulkDeleting: boolean;
};

type ApartmentAction =
  | { type: 'SET_SORT'; payload: { key: ApartmentSortKey; direction: SortDirection } }
  | { type: 'SET_SELECTED_APARTMENTS'; payload: Set<string> }
  | { type: 'SET_BULK_DELETE_CONFIRM'; payload: boolean }
  | { type: 'SET_IS_BULK_DELETING'; payload: boolean };

function apartmentReducer(state: ApartmentState, action: ApartmentAction): ApartmentState {
  switch (action.type) {
    case 'SET_SORT': return { ...state, sortKey: action.payload.key, sortDirection: action.payload.direction };
    case 'SET_SELECTED_APARTMENTS': return { ...state, internalSelectedApartments: action.payload };
    case 'SET_BULK_DELETE_CONFIRM': return { ...state, showBulkDeleteConfirm: action.payload };
    case 'SET_IS_BULK_DELETING': return { ...state, isBulkDeleting: action.payload };
    default: return state;
  }
}

export function ApartmentTable({
  filter,
  searchQuery,
  houseFilter,
  sortKey: controlledSortKey,
  sortDirection: controlledSortDirection,
  onSortChange,
  reloadRef,
  onEdit,
  onTableRefresh,
  onDelete,
  initialApartments,
  selectedApartments: externalSelectedApartments,
  onSelectionChange,
  canEdit = true,
  canDelete = true,
  canViewMeters = true,
}: ApartmentTableProps) {
  const router = useRouter()
  const [state, dispatch] = React.useReducer(apartmentReducer, {
    sortKey: "name",
    sortDirection: "asc",
    internalSelectedApartments: new Set<string>(),
    showBulkDeleteConfirm: false,
    isBulkDeleting: false,
  });

  const contextMenuRefs = React.useRef<Map<string, HTMLElement>>(new Map())

  const isSortControlled = controlledSortKey !== undefined && controlledSortDirection !== undefined && !!onSortChange
  const sortKey = isSortControlled ? controlledSortKey : state.sortKey
  const sortDirection = isSortControlled ? controlledSortDirection : state.sortDirection

  const selectedApartments = externalSelectedApartments ?? state.internalSelectedApartments
  const setSelectedApartments = React.useCallback((next: Set<string>) => {
    if (onSelectionChange) onSelectionChange(next);
    else dispatch({ type: 'SET_SELECTED_APARTMENTS', payload: next });
  }, [onSelectionChange])

  const sortedAndFilteredData = useMemo(() => {
    let result = [...(initialApartments ?? [])]

    if (filter === 'free') result = result.filter(apt => apt.status === 'frei')
    else if (filter === 'rented') result = result.filter(apt => apt.status === 'vermietet')

    if (houseFilter && houseFilter.length > 0) {
      const houses = new Set(houseFilter)
      result = result.filter(apt => !!apt.haus_id && houses.has(apt.haus_id))
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      result = result.filter(
        (apt) =>
          apt.name.toLowerCase().includes(query) ||
          apt.groesse.toString().includes(query) ||
          apt.miete.toString().includes(query) ||
          (apt.Haeuser?.name && apt.Haeuser.name.toLowerCase().includes(query))
      )
    }

    if (sortKey) {
      result.sort((a, b) => {
        let valA, valB
        if (sortKey === 'pricePerSqm') {
          valA = a.miete / a.groesse
          valB = b.miete / b.groesse
        } else if (sortKey === 'haus') {
          valA = a.Haeuser?.name || ''
          valB = b.Haeuser?.name || ''
        } else {
          valA = a[sortKey]
          valB = b[sortKey]
        }
        if (valA === undefined || valA === null) valA = ''
        if (valB === undefined || valB === null) valB = ''

        const numA = typeof valA === 'number' ? valA : parseFloat(String(valA));
        const numB = typeof valB === 'number' ? valB : parseFloat(String(valB));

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
  }, [initialApartments, filter, houseFilter, searchQuery, sortKey, sortDirection])

  const visibleApartmentIds = useMemo(() => sortedAndFilteredData.map((apt) => apt.id), [sortedAndFilteredData])
  const allSelected = visibleApartmentIds.length > 0 && visibleApartmentIds.every((id) => selectedApartments.has(id))
  const partiallySelected = visibleApartmentIds.some((id) => selectedApartments.has(id)) && !allSelected

  const handleSelectAll = React.useCallback((checked: CheckedState) => {
    const next = new Set(selectedApartments)
    if (checked === true) visibleApartmentIds.forEach((id) => next.add(id))
    else visibleApartmentIds.forEach((id) => next.delete(id))
    setSelectedApartments(next)
  }, [selectedApartments, visibleApartmentIds, setSelectedApartments])

  const handleSelectApartment = React.useCallback((apartmentId: string, checked: CheckedState) => {
    const next = new Set(selectedApartments)
    if (checked === true) next.add(apartmentId)
    else next.delete(apartmentId)
    setSelectedApartments(next)
  }, [selectedApartments, setSelectedApartments])

  const handleSort = React.useCallback((key: ApartmentSortKey) => {
    // Gleiche Umschalt-Logik für kontrollierte und interne Sortierung
    const direction: SortDirection = sortKey === key && sortDirection === "asc" ? "desc" : "asc"
    if (isSortControlled) onSortChange(key, direction)
    else dispatch({ type: 'SET_SORT', payload: { key, direction } })
  }, [isSortControlled, onSortChange, sortKey, sortDirection])

  const handleBulkDelete = async () => {
    if (selectedApartments.size === 0) return;
    dispatch({ type: 'SET_IS_BULK_DELETING', payload: true });
    const selectedIds = Array.from(selectedApartments);
    try {
      const response = await fetch('/api/apartments/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Fehler beim Löschen der Wohnungen.');
      }
      // Teilerfolg (z. B. ein Mieter mit hinterlegter Kaution in der Wohnung): die Route nennt die Gründe der abgelehnten Löschungen.
      const { successCount, reasons = [] } = await response.json();
      const failedCount = selectedIds.length - successCount;
      dispatch({ type: 'SET_BULK_DELETE_CONFIRM', payload: false });
      setSelectedApartments(new Set());
      if (successCount > 0) {
        toast({ title: "Erfolg", description: `${successCount} Wohnungen erfolgreich gelöscht${formatBulkDeleteSuffix(failedCount, reasons)}`, variant: "success" });
        if (onTableRefresh) await onTableRefresh();
        router.refresh();
      } else {
        toast({ title: "Fehler", description: "Keine Wohnungen konnten gelöscht werden.", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Fehler", description: error instanceof Error ? error.message : "Ein Fehler ist beim Löschen der Wohnungen aufgetreten.", variant: "destructive" });
    } finally {
      dispatch({ type: 'SET_IS_BULK_DELETING', payload: false });
    }
  }

  const escapeCsvValue = (value: string | null | undefined): string => {
    if (!value) return ''
    const stringValue = String(value)
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n') || stringValue.includes('\r')) {
      return `"${stringValue.replace(/"/g, '""')}"`
    }
    return stringValue
  }

  const handleBulkExport = () => {
    const selectedApartmentsData = (initialApartments ?? []).filter(a => selectedApartments.has(a.id))
    const headers = ['Wohnung', 'Größe (m²)', 'Miete (€)', '€/m²', 'Haus', 'Status']
    const csvHeader = headers.map(h => escapeCsvValue(h)).join(',')
    const csvRows = selectedApartmentsData.map(a => {
      const row = [a.name, a.groesse.toString(), a.miete.toString(), (a.miete / a.groesse).toFixed(2), a.Haeuser?.name || '', a.status]
      return row.map(value => escapeCsvValue(value)).join(',')
    })
    const csvContent = [csvHeader, ...csvRows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = `wohnungen_export_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
    toast({ title: "Export erfolgreich", description: `${selectedApartments.size} Wohnungen exportiert.`, variant: "success" })
  }

  return (
    <div className="rounded-lg">
      {!externalSelectedApartments && selectedApartments.size > 0 && (
        <ApartmentBulkActions
          selectedCount={selectedApartments.size}
          onClearSelection={() => setSelectedApartments(new Set())}
          onExport={handleBulkExport}
          onDeleteConfirm={() => dispatch({ type: 'SET_BULK_DELETE_CONFIRM', payload: true })}
          canDelete={canDelete}
        />
      )}
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <div className="min-w-full align-middle">
          {/* table-fixed mit festem Spaltenraster (<colgroup>, apartment-table-columns.ts): nur Wohnung und Haus sind flexibel.
              Unter der Mindestbreite scrollt der Wrapper, statt die Spalten zu quetschen. */}
          <Table className="table-fixed" style={{ minWidth: APARTMENT_TABLE_MIN_WIDTH }}>
            <colgroup>
              <col style={{ width: APARTMENT_TABLE_COLUMNS.select }} />
              <col />
              <col style={{ width: APARTMENT_TABLE_COLUMNS.groesse }} />
              <col style={{ width: APARTMENT_TABLE_COLUMNS.miete }} />
              <col style={{ width: APARTMENT_TABLE_COLUMNS.pricePerSqm }} />
              <col />
              <col style={{ width: APARTMENT_TABLE_COLUMNS.status }} />
              <col style={{ width: APARTMENT_TABLE_COLUMNS.aktionen }} />
            </colgroup>
            <TableHeader>
              {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
              <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
                <TableHead className="h-10 pl-0 pr-0 -ml-2 hover:bg-transparent dark:hover:bg-transparent">
                  <div className="flex items-center justify-start w-6 h-6 rounded-md">
                    <Checkbox
                      aria-label="Alle Wohnungen auswählen"
                      checked={allSelected ? true : partiallySelected ? "indeterminate" : false}
                      onCheckedChange={handleSelectAll}
                    />
                  </div>
                </TableHead>
                <TableHeaderCell sortKey="name" currentSortKey={sortKey} sortDirection={sortDirection} icon={Home} onSort={handleSort}>Wohnung</TableHeaderCell>
                <TableHeaderCell sortKey="groesse" currentSortKey={sortKey} sortDirection={sortDirection} icon={Ruler} onSort={handleSort}>Größe</TableHeaderCell>
                <TableHeaderCell sortKey="miete" currentSortKey={sortKey} sortDirection={sortDirection} icon={Euro} onSort={handleSort}>Miete</TableHeaderCell>
                <TableHeaderCell sortKey="pricePerSqm" currentSortKey={sortKey} sortDirection={sortDirection} icon={TrendingUp} onSort={handleSort}>€/m²</TableHeaderCell>
                <TableHeaderCell sortKey="haus" currentSortKey={sortKey} sortDirection={sortDirection} icon={Building2} onSort={handleSort}>Haus</TableHeaderCell>
                <TableHeaderCell sortKey="status" currentSortKey={sortKey} sortDirection={sortDirection} icon={CheckCircle2} onSort={handleSort}>Status</TableHeaderCell>
                <TableHeaderCell currentSortKey={sortKey} sortDirection={sortDirection} className="pr-2" icon={Pencil} sortable={false}>Aktionen</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedAndFilteredData.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="h-24 text-center">Keine Wohnungen gefunden.</TableCell></TableRow>
              ) : (
                sortedAndFilteredData.map((apt, index) => (
                  <ApartmentTableRowItem
                    key={apt.id}
                    apt={apt}
                    index={index}
                    isSelected={selectedApartments.has(apt.id)}
                    isLastRow={index === sortedAndFilteredData.length - 1}
                    onSelect={handleSelectApartment}
                    onEdit={onEdit}
                    onRefresh={onTableRefresh}
                    contextMenuRefs={contextMenuRefs}
                    canEdit={canEdit}
                    canDelete={canDelete}
                    canViewMeters={canViewMeters}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <AlertDialog open={state.showBulkDeleteConfirm} onOpenChange={(open) => dispatch({ type: 'SET_BULK_DELETE_CONFIRM', payload: open })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mehrere Wohnungen löschen?</AlertDialogTitle>
            <AlertDialogDescription>Möchten Sie wirklich {selectedApartments.size} Wohnungen löschen? Diese Aktion kann nicht rückgängig gemacht werden.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={state.isBulkDeleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} disabled={state.isBulkDeleting} className="bg-red-600 hover:bg-red-700">
              {state.isBulkDeleting ? "Lösche..." : `${selectedApartments.size} Wohnungen löschen`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
