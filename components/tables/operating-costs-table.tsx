"use client"

import React, { useState, useMemo } from "react"
import dynamic from 'next/dynamic'
import { CheckedState } from "@radix-ui/react-checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator
} from "@/components/ui/context-menu"
import type { Haus } from "@/lib/types";
import { OptimizedNebenkosten, AbrechnungModalData } from "@/types/optimized-betriebskosten"; // Removed WasserzaehlerModalData
import { isoToGermanDate } from "@/utils/date-calculations"
import { isRechenbasis360 } from "@/utils/rechentage"
import { Edit, Trash2, FileText, Droplets, ChevronsUpDown, ArrowUp, ArrowDown, Calendar, Building2, Euro, Calculator, MoreVertical, Pencil } from "lucide-react"

// Lazy load modals to reduce bundle size
const AbrechnungModal = dynamic(() => import('@/components/finance/abrechnung-modal').then(mod => mod.AbrechnungModal), { ssr: false })
const ZaehlerVerwaltungModal = dynamic(() => import('@/components/water-meters/meter-verwaltung-modal').then(mod => mod.MeterVerwaltungModal), { ssr: false })
const ZaehlerAblesenModal = dynamic(() => import('@/components/water-meters/meter-ablesungen-modal').then(mod => mod.MeterAblesungenModal), { ssr: false })

import { getAbrechnungModalDataAction } from "@/app/betriebskosten-actions" // Removed old wasserzaehler imports
import { toast } from "@/hooks/use-toast"
import { useModalStore } from "@/hooks/use-modal-store"
import { ActionMenu } from "@/components/ui/action-menu"
import { sumAllZaehlerValues } from "@/lib/zaehler-utils"
import { formatPlzOrt } from "@/lib/address"
import {
  OPERATING_COSTS_TABLE_COLUMNS,
  OPERATING_COSTS_TABLE_HAUS_MIN,
  OPERATING_COSTS_TABLE_MIN_WIDTH,
} from "@/components/tables/operating-costs-table-columns"

// Define sortable fields for operating costs table
export type OperatingCostsSortKey = "zeitraum" | "haus" | "zaehlerkosten" | ""
export type SortDirection = "asc" | "desc"

const CURRENCY_FORMATTER = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

function formatCurrency(value: number | null | undefined) {
  if (value == null) return "-"
  return CURRENCY_FORMATTER.format(value)
}

interface OperatingCostsTableProps {
  nebenkosten: OptimizedNebenkosten[];
  onEdit?: (item: OptimizedNebenkosten) => void;
  onDeleteItem: (id: string) => void;
  ownerName: string;
  allHaeuser: Haus[];
  selectedItems?: Set<string>;
  onSelectionChange?: (selected: Set<string>) => void;
  /** Sortierung von außen (Toolbar): gesteuert nur, wenn alle drei Props gesetzt sind, sonst hält die Tabelle sie selbst. */
  sortKey?: OperatingCostsSortKey;
  sortDirection?: SortDirection;
  onSortChange?: (key: OperatingCostsSortKey, direction: SortDirection) => void;
  canEdit?: boolean;
  canDelete?: boolean;
  canViewMeters?: boolean;
}

function SortIcon({ currentSortKey, sortKey, sortDirection }: { currentSortKey: OperatingCostsSortKey; sortKey: OperatingCostsSortKey; sortDirection: SortDirection }) {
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
  sortKey: OperatingCostsSortKey;
  currentSortKey: OperatingCostsSortKey;
  sortDirection: SortDirection;
  children: React.ReactNode;
  className?: string;
  icon: React.ElementType;
  sortable?: boolean;
  onSort: (key: OperatingCostsSortKey) => void;
}) {
  return (
    <TableHead
      className={`${className} group/header h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent`}
      aria-sort={sortable && currentSortKey === sortKey ? (sortDirection === "asc" ? "ascending" : "descending") : undefined}
    >
      <div
        onClick={() => sortable && onSort(sortKey)}
        onKeyUp={(e) => { if (sortable && (e.key === 'Enter' || e.key === ' ')) onSort(sortKey) }}
        role={sortable ? 'button' : undefined}
        tabIndex={sortable ? 0 : undefined}
        className={`-ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring ${sortable ? 'cursor-pointer transition-colors hover:bg-muted' : ''}`}
      >
        <Icon className="size-3.5 text-muted-foreground" />
        {children}
        {sortable && <SortIcon currentSortKey={currentSortKey} sortKey={sortKey} sortDirection={sortDirection} />}
      </div>
    </TableHead>
  )
}

export function OperatingCostsTable({
  nebenkosten,
  onEdit,
  onDeleteItem,
  ownerName,
  allHaeuser,
  selectedItems: externalSelectedItems,
  onSelectionChange,
  sortKey: controlledSortKey,
  sortDirection: controlledSortDirection,
  onSortChange,
  canEdit = true,
  canDelete = true,
  canViewMeters = true,
}: OperatingCostsTableProps) {
  // Old openWasserzaehlerModalOptimized removed - now using new ZaehlerAblesenModal
  // Selektor: die Tabelle rendert nicht bei jeder Änderung des Modal-Stores neu (nur die Action wird gebraucht)
  const openOperatingCostsOverviewModal = useModalStore((s) => s.openOperatingCostsOverviewModal);
  // Old wasserzähler modal state removed - now using new ZaehlerAblesenModal
  const [isAbrechnungModalOpen, setIsAbrechnungModalOpen] = useState(false);
  const [selectedNebenkostenForAbrechnung, setSelectedNebenkostenForAbrechnung] = useState<OptimizedNebenkosten | null>(null);
  const [abrechnungModalData, setAbrechnungModalData] = useState<AbrechnungModalData | null>(null);
  const [isLoadingAbrechnungData, setIsLoadingAbrechnungData] = useState(false);
  const [internalSort, setInternalSort] = useState<{ sortKey: OperatingCostsSortKey; sortDirection: SortDirection }>({
    sortKey: "zeitraum",
    sortDirection: "desc",
  })
  const isSortControlled = controlledSortKey !== undefined && controlledSortDirection !== undefined && !!onSortChange
  const sortKey = isSortControlled ? controlledSortKey : internalSort.sortKey
  const sortDirection = isSortControlled ? controlledSortDirection : internalSort.sortDirection
  const [internalSelectedItems, setInternalSelectedItems] = useState<Set<string>>(new Set())
  const contextMenuRefs = React.useRef<Map<string, HTMLElement>>(new Map())
  const [isZaehlerVerwaltungOpen, setIsZaehlerVerwaltungOpen] = useState(false)
  const [selectedHausForVerwaltung, setSelectedHausForVerwaltung] = useState<{ id: string; name: string } | null>(null)
  const [isZaehlerAblesenOpen, setIsZaehlerAblesenOpen] = useState(false)
  const [selectedNebenkostenForAblesen, setSelectedNebenkostenForAblesen] = useState<OptimizedNebenkosten | null>(null)

  // Use external selection state if provided, otherwise use internal
  const selectedItems = externalSelectedItems ?? internalSelectedItems
  const setSelectedItems = onSelectionChange ?? setInternalSelectedItems
  // Sorting and filtering logic
  const sortedData = useMemo(() => {
    const result = [...nebenkosten]

    // Apply sorting
    if (sortKey !== "") {
      result.sort((a, b) => {
        let valA, valB

        if (sortKey === 'zeitraum') {
          valA = a.startdatum || ''
          valB = b.startdatum || ''
        } else if (sortKey === 'haus') {
          valA = a.haus_name || ''
          valB = b.haus_name || ''
        } else if (sortKey === 'zaehlerkosten') {
          // Sum all meter costs from JSONB
          valA = sumAllZaehlerValues(a.zaehlerkosten)
          valB = sumAllZaehlerValues(b.zaehlerkosten)
        } else {
          return 0
        }

        // Convert to number if it's a numeric value for proper sorting
        const numA = parseFloat(String(valA));
        const numB = parseFloat(String(valB));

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
  }, [nebenkosten, sortKey, sortDirection])

  const visibleItemIds = useMemo(() => sortedData.map((item) => item.id), [sortedData])

  const allSelected = visibleItemIds.length > 0 && visibleItemIds.every((id) => selectedItems.has(id))
  const partiallySelected = visibleItemIds.some((id) => selectedItems.has(id)) && !allSelected

  const handleSelectAll = (checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedItems)
    if (isChecked) {
      visibleItemIds.forEach((id) => next.add(id))
    } else {
      visibleItemIds.forEach((id) => next.delete(id))
    }
    setSelectedItems(next)
  }

  const handleSelectItem = (itemId: string, checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedItems)
    if (isChecked) {
      next.add(itemId)
    } else {
      next.delete(itemId)
    }
    setSelectedItems(next)
  }

  const handleSort = (key: OperatingCostsSortKey) => {
    if (key === "") return
    const nextDirection: SortDirection = sortKey === key ? (sortDirection === "asc" ? "desc" : "asc") : "asc"
    if (isSortControlled) {
      onSortChange(key, nextDirection)
      return
    }
    setInternalSort({ sortKey: key, sortDirection: nextDirection })
  }

  const handleOpenOverview = (item: OptimizedNebenkosten) => {
    openOperatingCostsOverviewModal(item);
  };

  const openRow = (item: OptimizedNebenkosten) => {
    if (canEdit) onEdit?.(item)
    else handleOpenOverview(item)
  }

  // Old handleOpenWasserzaehlerModal function removed - now using new WasserZaehlerAblesenModal

  // Old handleSaveWasserzaehler function removed - now using new WasserZaehlerAblesenModal

  const handleOpenAbrechnungModal = async (item: OptimizedNebenkosten) => {
    setIsLoadingAbrechnungData(true);
    setSelectedNebenkostenForAbrechnung(item);

    try {
      // Use the optimized single server action call
      const result = await getAbrechnungModalDataAction(item.id);

      if (result.success && result.data) {
        // Debug: log fetched data before updating state
        console.debug('[OperatingCostsTable] getAbrechnungModalDataAction success', {
          nebenkostenId: item.id,
          tenantsCount: Array.isArray(result.data.tenants) ? result.data.tenants.length : 'n/a',
          rechnungenCount: Array.isArray(result.data.rechnungen) ? result.data.rechnungen.length : 'n/a',
          metersCount: Array.isArray(result.data.meters) ? result.data.meters.length : 'n/a',
          readingsCount: Array.isArray(result.data.readings) ? result.data.readings.length : 'n/a',
          firstTenant: Array.isArray(result.data.tenants) && result.data.tenants.length > 0 ? {
            id: result.data.tenants[0].id,
            name: result.data.tenants[0].name,
            wohnung_id: result.data.tenants[0].wohnung_id,
          } : null,
        });
        setAbrechnungModalData(result.data);
        setIsAbrechnungModalOpen(true);
      } else {
        console.error("Error fetching Abrechnung modal data:", result.message);
        toast({
          title: "Fehler",
          description: `Fehler beim Laden der Abrechnungsdaten: ${result.message || "Unbekannter Fehler"}`,
          variant: "destructive"
        });
        setAbrechnungModalData(null);
      }
    } catch (error) {
      console.error("Error calling getAbrechnungModalDataAction:", error);
      toast({
        title: "Fehler",
        description: "Ein unerwarteter Fehler ist beim Abrufen der Daten für die Abrechnung aufgetreten.",
        variant: "destructive"
      });
      setAbrechnungModalData(null);
    } finally {
      setIsLoadingAbrechnungData(false);
    }
  };

  const handleCloseAbrechnungModal = () => {
    setIsAbrechnungModalOpen(false);
    setSelectedNebenkostenForAbrechnung(null);
    setAbrechnungModalData(null);
  };

  return (
    <div>
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <div className="min-w-full align-middle">
          {/* table-fixed mit festem Spaltenraster (<colgroup>): bei jeder Breite und mit jedem Inhalt gleich, nur Haus
              ist flexibel. Unter der Mindestbreite scrollt der Wrapper, statt die Spalten zu quetschen. */}
          <Table data-mobile-cards className="table-fixed" style={{ minWidth: OPERATING_COSTS_TABLE_MIN_WIDTH }}>
            <colgroup>
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.select }} />
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.zeitraum }} />
              <col style={{ minWidth: OPERATING_COSTS_TABLE_HAUS_MIN }} />
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.kostenarten }} />
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.betraege }} />
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.berechnungsarten }} />
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.zaehlerkosten }} />
              <col style={{ width: OPERATING_COSTS_TABLE_COLUMNS.aktionen }} />
            </colgroup>
            <TableHeader>
              {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
              <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
                <TableHead data-mobile="select" className="h-10 pl-0 pr-0 -ml-2 hover:bg-transparent dark:hover:bg-transparent">
                  <div className="flex items-center justify-start w-6 h-6 rounded-md">
                    <Checkbox
                      aria-label="Alle Abrechnungen auswählen"
                      checked={allSelected ? true : partiallySelected ? "indeterminate" : false}
                      onCheckedChange={handleSelectAll}
                    />
                  </div>
                </TableHead>
                <TableHeaderCell sortKey="zeitraum" currentSortKey={sortKey} sortDirection={sortDirection} icon={Calendar} onSort={handleSort}>Zeitraum</TableHeaderCell>
                <TableHeaderCell sortKey="haus" currentSortKey={sortKey} sortDirection={sortDirection} icon={Building2} onSort={handleSort}>Haus</TableHeaderCell>
                <TableHeaderCell sortKey="" currentSortKey={sortKey} sortDirection={sortDirection} icon={FileText} sortable={false} onSort={handleSort}>Kostenarten</TableHeaderCell>
                <TableHeaderCell sortKey="" currentSortKey={sortKey} sortDirection={sortDirection} icon={Euro} sortable={false} onSort={handleSort}>Beträge</TableHeaderCell>
                <TableHeaderCell sortKey="" currentSortKey={sortKey} sortDirection={sortDirection} icon={Calculator} sortable={false} onSort={handleSort}>Berechnungsarten</TableHeaderCell>
                <TableHeaderCell sortKey="zaehlerkosten" currentSortKey={sortKey} sortDirection={sortDirection} icon={Droplets} onSort={handleSort}>Zählerkosten</TableHeaderCell>
                <TableHeaderCell sortKey="" currentSortKey={sortKey} sortDirection={sortDirection} className="pr-2" icon={Pencil} sortable={false} onSort={handleSort}>Aktionen</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center">
                    Keine Betriebskostenabrechnungen gefunden.
                  </TableCell>
                </TableRow>
              ) : (
                sortedData.map((item, index) => {
                  const isLastRow = index === sortedData.length - 1
                  const isSelected = selectedItems.has(item.id)
                  const periodLabel = item.startdatum && item.enddatum
                    ? `${isoToGermanDate(item.startdatum)} bis ${isoToGermanDate(item.enddatum)}`
                    : '-'

                  return (
                    <ContextMenu key={item.id}>
                      <ContextMenuTrigger asChild>
                        <TableRow
                          ref={(el) => {
                            if (el) {
                              contextMenuRefs.current.set(item.id, el)
                            } else {
                              contextMenuRefs.current.delete(item.id)
                            }
                          }}
                          tabIndex={0}
                          className={`relative cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${isSelected
                            ? `bg-primary/10 dark:bg-primary/20 ${isLastRow ? 'rounded-b-lg' : ''}`
                            : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                            }`}
                          onClick={() => openRow(item)}
                          onKeyDown={(event) => {
                            // Nur Tastendrücke auf der Zeile selbst (nicht aus Checkbox oder Aktionen)
                            if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                              event.preventDefault()
                              openRow(item)
                            }
                          }}
                        >
                          <TableCell
                            data-mobile="select"
                            className={`py-4 ${isSelected && isLastRow ? 'rounded-bl-lg' : ''}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            {/* Flex im inneren Element: sonst sitzt die Checkbox auf der Textgrundlinie, ein paar Pixel über der Zeilenmitte */}
                            <div className="flex items-center">
                              <Checkbox
                                aria-label={`Abrechnung auswählen`}
                                checked={selectedItems.has(item.id)}
                                onCheckedChange={(checked) => handleSelectItem(item.id, checked)}
                              />
                            </div>
                          </TableCell>
                          {/* Alle Textzellen einzeilig mit Ellipsis (truncate in einem Block-Element mit min-w-0): bei table-fixed
                              bestimmen allein die <col>-Breiten das Raster. Der volle Text steht im Tooltip (title). */}
                          <TableCell data-mobile="title" className={`font-medium py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
                            <div className="flex min-w-0 items-center gap-2 whitespace-nowrap max-md:flex-wrap max-md:gap-y-0">
                              <span className="min-w-0 truncate" title={periodLabel}>
                                {periodLabel}
                              </span>
                              {isRechenbasis360(item) && (
                                <Badge variant="outline" className="shrink-0 bg-purple-50 text-purple-700 hover:bg-purple-50 dark:bg-purple-900/30 dark:text-purple-400">
                                  360 Tage
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell data-mobile="meta" className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
                            <span className="block truncate max-md:min-w-0" title={item.haus_name || undefined}>
                              {item.haus_name || 'N/A'}
                            </span>
                          </TableCell>
                          <TableCell data-mobile={item.nebenkostenart?.length ? "meta" : "hide"} className={`py-4 px-3 md:px-3 whitespace-nowrap dark:text-[#f3f4f6]`}>
                            {item.nebenkostenart && item.nebenkostenart.length > 0 ? (
                              <Badge variant="outline" className="bg-blue-50 text-blue-700 hover:bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400">
                                {item.nebenkostenart.length} {item.nebenkostenart.length === 1 ? 'Kostenart' : 'Kostenarten'}
                              </Badge>
                            ) : '-'}
                          </TableCell>
                          <TableCell data-mobile={item.betrag?.length ? "meta" : "hide"} data-mobile-label="Kosten" className={`py-4 px-3 md:px-3 whitespace-nowrap dark:text-[#f3f4f6]`}>
                            {item.betrag && item.betrag.length > 0 ? (
                              <>
                                <span className="font-medium">
                                  {formatCurrency(
                                    item.betrag.reduce((sum, b) => sum + (typeof b === 'number' ? b : 0), 0)
                                  )}
                                </span>
                                {item.betrag.length > 1 && (
                                  <span className="ml-1.5 text-xs text-muted-foreground">{item.betrag.length} Positionen</span>
                                )}
                              </>
                            ) : '-'}
                          </TableCell>
                          <TableCell data-mobile={item.berechnungsart?.length ? "meta" : "hide"} className={`py-4 px-3 md:px-3 whitespace-nowrap dark:text-[#f3f4f6]`}>
                            {item.berechnungsart && item.berechnungsart.length > 0 ? (
                              <Badge variant="outline" className="bg-gray-100 text-gray-700 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-300">
                                {item.berechnungsart.length} {item.berechnungsart.length === 1 ? 'Berechnungsart' : 'Berechnungsarten'}
                              </Badge>
                            ) : '-'}
                          </TableCell>
                          <TableCell data-mobile={sumAllZaehlerValues(item.zaehlerkosten) ? "meta" : "hide"} data-mobile-label="Zähler" className={`py-4 px-3 md:px-3 whitespace-nowrap dark:text-[#f3f4f6]`}>{formatCurrency(sumAllZaehlerValues(item.zaehlerkosten) || null)}</TableCell>
                          <TableCell
                            data-mobile="actions"
                            className={`py-2 pl-0 pr-2 text-right ${isSelected && isLastRow ? 'rounded-br-lg' : ''}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <ActionMenu
                              actions={[
                                {
                                  id: `edit-${item.id}`,
                                  icon: Pencil,
                                  label: "Bearbeiten",
                                  onClick: () => onEdit?.(item),
                                  variant: 'primary',
                                  disabled: !canEdit,
                                  tooltip: !canEdit ? "Keine Berechtigung zum Bearbeiten" : undefined,
                                },
                                {
                                  id: `overview-${item.id}`,
                                  icon: FileText,
                                  label: "Übersicht",
                                  onClick: () => handleOpenOverview(item),
                                  variant: 'default',
                                },
                                {
                                  id: `more-${item.id}`,
                                  icon: MoreVertical,
                                  label: "Mehr Optionen",
                                  onClick: (e) => {
                                    if (!e) return;
                                    const rowElement = contextMenuRefs.current.get(item.id)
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
                              // Rechtsbündig, feste Spaltenbreite: die Knöpfe sitzen am rechten Rand der Spalte
                              className="ml-auto flex w-fit"
                            />
                          </TableCell>
                        </TableRow>
                      </ContextMenuTrigger>
                      <ContextMenuContent className="w-56">
                        <ContextMenuItem
                          onClick={(e) => { e.stopPropagation(); setTimeout(() => handleOpenOverview(item), 0); }}
                          className="flex items-center gap-2 cursor-pointer"
                        >
                          <FileText className="h-4 w-4" />
                          <span>Übersicht</span>
                        </ContextMenuItem>
                        <ContextMenuItem
                          onClick={(e) => { e.stopPropagation(); setTimeout(() => onEdit?.(item), 0); }}
                          disabled={!canEdit}
                          className="flex items-center gap-2 cursor-pointer"
                        >
                          <Edit className="h-4 w-4" />
                          <span>Bearbeiten</span>
                        </ContextMenuItem>
                        {/* Old Wasserzähler modal button removed - now using new ZaehlerAblesenModal */}
                        {canViewMeters && (
                          <ContextMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedNebenkostenForAblesen(item);
                              setTimeout(() => {
                                setIsZaehlerAblesenOpen(true);
                              }, 0);
                            }}
                            disabled={!canEdit}
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <Droplets className="h-4 w-4" />
                            <span>Zähler</span>
                          </ContextMenuItem>
                        )}
                        <ContextMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            setTimeout(() => {
                              handleOpenAbrechnungModal(item);
                            }, 0);
                          }}
                          className="flex items-center gap-2 cursor-pointer"
                          disabled={isLoadingAbrechnungData && selectedNebenkostenForAbrechnung?.id === item.id}
                        >
                          <FileText className="h-4 w-4" />
                          <span>{isLoadingAbrechnungData && selectedNebenkostenForAbrechnung?.id === item.id ? "Lade Daten..." : "Abrechnung erstellen"}</span>
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          onClick={(e) => { e.stopPropagation(); onDeleteItem(item.id); }}
                          disabled={!canDelete}
                          className="flex items-center gap-2 cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50 dark:text-red-500 dark:focus:text-red-500 dark:focus:bg-red-900/50"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>Löschen</span>
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Overview Modal is now handled globally via ModalStore */}

      {/* Zaehler Modal is now handled by the modal store */}

      {/* Abrechnung Modal */}
      {selectedNebenkostenForAbrechnung && abrechnungModalData && (
        <AbrechnungModal
          isOpen={isAbrechnungModalOpen}
          onClose={handleCloseAbrechnungModal}
          nebenkostenItem={abrechnungModalData?.nebenkosten_data || selectedNebenkostenForAbrechnung}
          tenants={abrechnungModalData.tenants ?? []}
          rechnungen={abrechnungModalData.rechnungen ?? []}
          meters={abrechnungModalData.meters ?? []}
          readings={abrechnungModalData.readings ?? []}
          actualPayments={abrechnungModalData.actualPayments ?? []}
          ladefehler={abrechnungModalData.ladefehler}
          ownerName={ownerName}
          ownerAddress={(() => {
            const selectedHaus = allHaeuser.find(h => h.id === selectedNebenkostenForAbrechnung.haeuser_id);
            if (!selectedHaus) {
              return "Platzhalter Adresse";
            }
            const plzOrt = formatPlzOrt(selectedHaus.plz, selectedHaus.ort);
            const addressParts = [selectedHaus.strasse, plzOrt].filter(Boolean);
            return addressParts.length > 0 ? addressParts.join(', ') : "Platzhalter Adresse";
          })()}
        />
      )}

      {/* Zaehler Verwaltung Modal */}
      {selectedHausForVerwaltung && (
        <ZaehlerVerwaltungModal
          isOpen={isZaehlerVerwaltungOpen}
          onClose={() => {
            setIsZaehlerVerwaltungOpen(false);
            setSelectedHausForVerwaltung(null);
          }}
          hausId={selectedHausForVerwaltung.id}
          hausName={selectedHausForVerwaltung.name}
        />
      )}

      {/* Zaehler Ablesungen Modal */}
      {selectedNebenkostenForAblesen && (
        <ZaehlerAblesenModal
          isOpen={isZaehlerAblesenOpen}
          onClose={() => {
            setIsZaehlerAblesenOpen(false);
            setSelectedNebenkostenForAblesen(null);
          }}
          hausId={selectedNebenkostenForAblesen.haeuser_id || ''}
          hausName={selectedNebenkostenForAblesen.haus_name || 'Unbekanntes Haus'}
          startdatum={selectedNebenkostenForAblesen.startdatum || ''}
          enddatum={selectedNebenkostenForAblesen.enddatum || ''}
          nebenkostenId={selectedNebenkostenForAblesen.id}
        />
      )}
    </div>
  )
}
