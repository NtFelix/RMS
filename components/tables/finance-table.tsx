"use client"

import React, { useState, useMemo, useRef, useCallback } from "react"
import { CheckedState } from "@radix-ui/react-checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FinanceContextMenu } from "@/components/finance/finance-context-menu"
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from "@/components/ui/alert-dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useRouter } from "next/navigation"
import { ChevronsUpDown, ArrowUp, ArrowDown, FileText, Home, Calendar, Euro, TrendingUp, Pencil, Trash2, MoreVertical, X, Download, Loader2, CheckCircle2, Filter, Database, Search, ArrowUpDown, Paperclip } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/utils/format"
import { toggleFinanceStatusAction } from "@/app/finanzen-actions"

import { ActionMenu } from "@/components/ui/action-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { FINANCE_TABLE_COLUMNS, FINANCE_TABLE_MIN_WIDTH, FINANCE_TABLE_WOHNUNG_SHARE } from "@/components/tables/finance-table-columns"
import { useFinanceHoverCard } from "@/components/tables/finance-hover-card"
import { buildCsvContent, downloadCsv } from "@/lib/csv-export"
import { FINANCE_CSV_HEADERS, mapFinanceToCsvRow } from "@/lib/csv-export-mappers"

interface Finanz {
  id: string;
  wohnung_id?: string;
  name: string;
  datum?: string;
  betrag: number;
  ist_einnahmen: boolean;
  notiz?: string;
  dokument_id?: string | null;
  tags?: string[] | null;
  Wohnungen?: { name: string };
}

interface Wohnung {
  id: string;
  name: string;
}

// Define sortable fields for finance table
export type FinanceSortKey = "name" | "wohnung" | "datum" | "betrag" | "typ" | ""
export type SortDirection = "asc" | "desc"

interface FinanceTableProps {
  finances: Finanz[];
  wohnungen: Wohnung[];
  filter: string;
  searchQuery: string;
  onEdit?: (f: Finanz) => void;
  onRefresh?: () => void;
  onDelete?: (id: string) => void;
  selectedFinances?: Set<string>;
  onSelectionChange?: (selected: Set<string>) => void;
  isFilterLoading?: boolean;
  hasMore?: boolean;
  isLoading?: boolean;
  error?: string | null;
  loadFinances?: () => void;
  /** Sortierung von außen (Toolbar): gesteuert nur, wenn alle drei Props gesetzt sind, sonst hält die Tabelle sie selbst. */
  sortKey?: FinanceSortKey;
  sortDirection?: SortDirection;
  onSortChange?: (key: FinanceSortKey, direction: SortDirection) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

// Expliziter Zeitraum und Locale: Server und Browser rendern denselben Text (die Daten sind reine Kalendertage).
const dateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Europe/Berlin',
})

const formatDate = (dateString: string | undefined): string => {
  if (!dateString) return '-'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return '-'
  return dateFormatter.format(date)
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .substring(0, 2)
}

function SortIcon({ currentSortKey, sortKey, sortDirection }: { currentSortKey: FinanceSortKey; sortKey: FinanceSortKey; sortDirection: SortDirection }) {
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
  sortKey: FinanceSortKey;
  currentSortKey: FinanceSortKey;
  sortDirection: SortDirection;
  children: React.ReactNode;
  className?: string;
  icon: React.ElementType;
  sortable?: boolean;
  onSort: (key: FinanceSortKey) => void;
}) {
  return (
    <TableHead
      className={`${className} group/header h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent`}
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
  )
}

export function FinanceTable({
  finances,
  wohnungen,
  filter,
  searchQuery,
  onEdit,
  onRefresh,
  onDelete,
  selectedFinances: externalSelectedFinances,
  onSelectionChange,
  isFilterLoading = false,
  hasMore = false,
  isLoading = false,
  error = null,
  loadFinances,
  sortKey: controlledSortKey,
  sortDirection: controlledSortDirection,
  onSortChange,
  canEdit = true,
  canDelete = true,
}: FinanceTableProps) {
  const router = useRouter()
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [financeToDelete, setFinanceToDelete] = useState<Finanz | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [internalSort, setInternalSort] = useState<{ sortKey: FinanceSortKey; sortDirection: SortDirection }>({ sortKey: "datum", sortDirection: "desc" })
  const isSortControlled = controlledSortKey !== undefined && controlledSortDirection !== undefined && !!onSortChange
  const sortKey = isSortControlled ? controlledSortKey : internalSort.sortKey
  const sortDirection = isSortControlled ? controlledSortDirection : internalSort.sortDirection
  const [internalSelectedFinances, setInternalSelectedFinances] = useState<Set<string>>(new Set())
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false)
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)
  const contextMenuRefs = React.useRef<Map<string, HTMLElement>>(new Map())

  // Use external selection state if provided, otherwise use internal
  const selectedFinances = externalSelectedFinances ?? internalSelectedFinances
  const setSelectedFinances = onSelectionChange ?? setInternalSelectedFinances

  // Infinite scroll observer
  const observer = useRef<IntersectionObserver | null>(null)
  const lastTransactionElementRef = useCallback((node: HTMLTableRowElement | null) => {
    // Auch die letzte Zeile braucht ihren Eintrag, sonst öffnet ihr ⋮-Knopf kein Menü
    if (node?.dataset.financeId) contextMenuRefs.current.set(node.dataset.financeId, node)
    if (isLoading) return
    if (observer.current) observer.current.disconnect()
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        loadFinances?.()
      }
    })
    if (node) observer.current.observe(node)
  }, [isLoading, hasMore, loadFinances])

  const wohnungsMap = useMemo(() => {
    const map: Record<string, string> = {}
    wohnungen?.forEach(w => { map[w.id] = w.name })
    return map
  }, [wohnungen])

  const handleToggleStatus = useCallback(async (finance: Finanz) => {
    try {
      const result = await toggleFinanceStatusAction(finance.id, finance.ist_einnahmen);
      if (result.success) {
        toast({
          title: "Status aktualisiert",
          description: `Die Transaktion wurde erfolgreich als ${!finance.ist_einnahmen ? "Einnahme" : "Ausgabe"} markiert.`,
          variant: "success",
        });
        onRefresh?.();
      } else {
        toast({
          title: "Fehler",
          description: result.error?.message || "Der Status konnte nicht aktualisiert werden.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Systemfehler",
        description: "Ein unerwarteter Fehler ist aufgetreten.",
        variant: "destructive",
      });
    }
  }, [onRefresh])

  // Sorting logic - filtering is handled by the server
  const sortedData = useMemo(() => {
    let result = [...finances];

    // Apply sorting
    if (sortKey) {
      result.sort((a, b) => {
        let valA, valB

        if (sortKey === 'wohnung') {
          valA = a.Wohnungen?.name || ''
          valB = b.Wohnungen?.name || ''
        } else if (sortKey === 'typ') {
          valA = a.ist_einnahmen ? 'Einnahme' : 'Ausgabe'
          valB = b.ist_einnahmen ? 'Einnahme' : 'Ausgabe'
        } else if (sortKey === 'datum') {
          valA = a.datum ? new Date(a.datum).getTime() : 0
          valB = b.datum ? new Date(b.datum).getTime() : 0
        } else {
          valA = a[sortKey]
          valB = b[sortKey]
        }

        if (valA === undefined || valA === null) valA = ''
        if (valB === undefined || valB === null) valB = ''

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
  }, [finances, sortKey, sortDirection])

  const { tbodyProps, card } = useFinanceHoverCard({ finances: sortedData })

  // Get IDs of all currently visible finance records for selection handling
  const visibleFinanceIds = useMemo(() =>
    sortedData.map((finance: Finanz) => finance.id),
    [sortedData]
  )

  const allSelected = visibleFinanceIds.length > 0 && visibleFinanceIds.every((id) => selectedFinances.has(id))
  const partiallySelected = visibleFinanceIds.some((id) => selectedFinances.has(id)) && !allSelected

  const handleSelectAll = (checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedFinances)
    if (isChecked) {
      visibleFinanceIds.forEach((id) => next.add(id))
    } else {
      visibleFinanceIds.forEach((id) => next.delete(id))
    }
    setSelectedFinances(next)
  }

  const handleSelectFinance = (financeId: string, checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedFinances)
    if (isChecked) {
      next.add(financeId)
    } else {
      next.delete(financeId)
    }
    setSelectedFinances(next)
  }

  const handleSort = (key: FinanceSortKey) => {
    // Gleiche Umschalt-Logik für gesteuerte und eigene Sortierung
    const nextDirection: SortDirection = key === sortKey ? (sortDirection === "asc" ? "desc" : "asc") : "asc"
    if (isSortControlled) {
      onSortChange(key, nextDirection)
    } else {
      setInternalSort({ sortKey: key, sortDirection: nextDirection })
    }
  }

  const handleBulkDelete = async () => {
    if (selectedFinances.size === 0) return;

    setIsBulkDeleting(true);
    const selectedIds = Array.from(selectedFinances);

    try {
      const response = await fetch('/api/finanzen/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ids: selectedIds })
      });

      const result = await response.json();

      if (response.ok) {
        toast({
          title: "Erfolg",
          description: `${selectedIds.length} Transaktionen erfolgreich gelöscht.`,
          variant: "success",
        });

        // Refresh the data after successful deletion
        if (onRefresh) {
          onRefresh();
        }
      } else {
        throw new Error(result.error || 'Fehler beim Löschen der Transaktionen');
      }
    } catch (error) {
      console.error('Bulk delete error:', error);
      toast({
        title: "Fehler",
        description: "Beim Löschen der ausgewählten Transaktionen ist ein Fehler aufgetreten.",
        variant: "destructive",
      });
    } finally {
      setIsBulkDeleting(false);
      setShowBulkDeleteConfirm(false);
      setSelectedFinances(new Set());
    }
  }

  const handleBulkExport = () => {
    const selectedFinancesData = finances.filter(f => selectedFinances.has(f.id))
    const csvContent = buildCsvContent(
      FINANCE_CSV_HEADERS,
      selectedFinancesData.map(mapFinanceToCsvRow)
    )
    downloadCsv(csvContent, `finanzen_export_${new Date().toISOString().split('T')[0]}.csv`)

    toast({
      title: "Export erfolgreich",
      description: `${selectedFinances.size} Transaktionen exportiert.`,
      variant: "success",
    })
  }

  return (
    <div className="rounded-lg">
      {/* Bulk Action Bar - only show if using internal state */}
      {!externalSelectedFinances && selectedFinances.size > 0 && (
        <div className="mb-4 p-4 bg-primary/10 dark:bg-primary/20 border border-primary/20 rounded-lg flex items-center justify-between animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={true}
                onCheckedChange={() => setSelectedFinances(new Set())}
                className="data-[state=checked]:bg-primary"
              />
              <span className="font-medium text-sm">
                {selectedFinances.size} {selectedFinances.size === 1 ? 'Transaktion' : 'Transaktionen'} ausgewählt
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedFinances(new Set())}
              className="h-8 px-2 hover:bg-primary/20"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleBulkExport}
              className="h-8 gap-2"
            >
              <Download className="h-4 w-4" />
              Exportieren
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowBulkDeleteConfirm(true)}
              className="h-8 gap-2 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
            >
              <Trash2 className="h-4 w-4" />
              Löschen
            </Button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <div className="min-w-full align-middle">
          {/* table-fixed mit festem Spaltenraster (<colgroup>, finance-table-columns.ts): nur die Bezeichnung nimmt den Rest.
              Unter der Mindestbreite scrollt der Wrapper, statt die Spalten zu quetschen. */}
          <Table data-mobile-cards className="table-fixed" style={{ minWidth: FINANCE_TABLE_MIN_WIDTH }}>
            <colgroup>
              <col style={{ width: FINANCE_TABLE_COLUMNS.select }} />
              <col />
              <col style={{ width: `${FINANCE_TABLE_WOHNUNG_SHARE}%` }} />
              <col style={{ width: FINANCE_TABLE_COLUMNS.datum }} />
              <col style={{ width: FINANCE_TABLE_COLUMNS.betrag }} />
              <col style={{ width: FINANCE_TABLE_COLUMNS.typ }} />
              <col style={{ width: FINANCE_TABLE_COLUMNS.aktionen }} />
            </colgroup>
            <TableHeader>
              {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
              <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
                <TableHead data-mobile="select" className="h-10 pl-0 pr-0 -ml-2 hover:bg-transparent dark:hover:bg-transparent">
                  <div className="flex items-center justify-start w-6 h-6 rounded-md">
                    <Checkbox
                      aria-label="Alle Transaktionen auswählen"
                      checked={allSelected ? true : partiallySelected ? "indeterminate" : false}
                      onCheckedChange={handleSelectAll}
                    />
                  </div>
                </TableHead>
                <TableHeaderCell sortKey="name" currentSortKey={sortKey} sortDirection={sortDirection} icon={FileText} onSort={handleSort}>Bezeichnung</TableHeaderCell>
                <TableHeaderCell sortKey="wohnung" currentSortKey={sortKey} sortDirection={sortDirection} icon={Home} onSort={handleSort}>Wohnung</TableHeaderCell>
                <TableHeaderCell sortKey="datum" currentSortKey={sortKey} sortDirection={sortDirection} icon={Calendar} onSort={handleSort}>Datum</TableHeaderCell>
                <TableHeaderCell sortKey="betrag" currentSortKey={sortKey} sortDirection={sortDirection} icon={Euro} onSort={handleSort}>Betrag</TableHeaderCell>
                <TableHeaderCell sortKey="typ" currentSortKey={sortKey} sortDirection={sortDirection} icon={TrendingUp} onSort={handleSort}>Typ</TableHeaderCell>
                <TableHeaderCell sortKey="" currentSortKey={sortKey} sortDirection={sortDirection} className="pr-2" icon={Pencil} sortable={false} onSort={handleSort}>Aktionen</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody {...tbodyProps}>
              {isFilterLoading && (
                Array.from({ length: 10 }).map((_, i) => (
                  <TableRow key={`skeleton-${i}`}>
                    <TableCell data-mobile="select" className="py-4">
                      <Skeleton className="h-4 w-4 rounded" />
                    </TableCell>
                    <TableCell data-mobile="title" className="py-4 px-3 md:px-3">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                        <Skeleton className="h-4 w-32 max-w-full" />
                      </div>
                    </TableCell>
                    <TableCell data-mobile="value" className="py-4 px-3 md:px-3">
                      <Skeleton className="h-4 w-4/5" />
                    </TableCell>
                    <TableCell data-mobile="meta" className="py-4 px-3 md:px-3">
                      <Skeleton className="h-4 w-4/5" />
                    </TableCell>
                    <TableCell data-mobile="meta" className="py-4 px-3 md:px-3">
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                    <TableCell data-mobile="hide" className="py-4 px-3 md:px-3">
                      <Skeleton className="h-6 w-4/5 rounded-full" />
                    </TableCell>
                    <TableCell data-mobile="hide" className="py-4 pl-0 pr-2 md:py-4 md:pl-0 md:pr-2 text-right">
                      <Skeleton className="h-8 w-24 ml-auto rounded-full" />
                    </TableCell>
                  </TableRow>
                ))
              )}
              {!isFilterLoading && sortedData.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center h-64">
                    <div className="flex flex-col items-center gap-4">
                      <div className="relative">
                        <Database className="h-12 w-12 text-muted-foreground/40" />
                        <div className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-muted flex items-center justify-center">
                          <Search className="h-2.5 w-2.5 text-muted-foreground" />
                        </div>
                      </div>
                      <div className="flex flex-col items-center gap-2">
                        <h3 className="text-sm font-medium text-foreground">Keine Transaktionen gefunden</h3>
                        <p className="text-xs text-muted-foreground max-w-sm text-center">
                          Es wurden noch keine Transaktionen erstellt oder die aktuellen Filter ergeben keine Ergebnisse.
                        </p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : !isFilterLoading ? (
                sortedData.map((finance: Finanz, index: number) => {
                  const isLastElement = sortedData.length === index + 1;
                  const isLastRow = index === sortedData.length - 1
                  const isSelected = selectedFinances.has(finance.id)

                  return (
                    <FinanceContextMenu
                      key={finance.id}
                      finance={finance}
                      onEdit={() => onEdit?.(finance)}
                      onRefresh={onRefresh} // Pass the onRefresh prop here
                      canEdit={canEdit}
                      canDelete={canDelete}
                    >
                      <TableRow
                        ref={isLastElement ? lastTransactionElementRef : (el) => {
                          if (el) {
                            contextMenuRefs.current.set(finance.id, el)
                          } else {
                            contextMenuRefs.current.delete(finance.id)
                          }
                        }}
                        data-finance-id={finance.id}
                        className={`relative transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${canEdit ? 'cursor-pointer' : ''} ${isSelected
                          ? `bg-primary/10 dark:bg-primary/20 ${isLastRow ? 'rounded-b-lg' : ''}`
                          : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                          }`}
                        onClick={() => canEdit ? onEdit?.(finance) : undefined}
                        // Tastatur: Enter öffnet die Zeile, aber nur wenn sie selbst den Fokus hat (nicht Checkbox oder Aktionen)
                        tabIndex={canEdit ? 0 : undefined}
                        onKeyDown={(event) => {
                          if (canEdit && event.target === event.currentTarget && event.key === 'Enter') {
                            event.preventDefault()
                            onEdit?.(finance)
                          }
                        }}
                      >
                        <TableCell
                          data-mobile="select"
                          className={`py-4 ${isSelected && isLastRow ? 'rounded-bl-lg' : ''}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {/* Flex statt inline-block: sonst sitzt die Checkbox auf der Textgrundlinie, ein paar Pixel über der Zeilenmitte */}
                          <div className="flex items-center">
                            <Checkbox
                              aria-label={`Transaktion ${finance.name} auswählen`}
                              checked={selectedFinances.has(finance.id)}
                              onCheckedChange={(checked) => handleSelectFinance(finance.id, checked)}
                            />
                          </div>
                        </TableCell>
                        {/* Flex im inneren Element: display:flex auf dem <td> bricht die Tabellen-Ausrichtung der Zeile */}
                        {/* Alle Textzellen einzeilig mit Ellipsis (truncate in einem Block-Element): bei table-fixed bestimmen
                            allein die <col>-Breiten das Raster. data-hover-anchor markiert, wo die Hover-Karte andocken darf. */}
                        <TableCell data-mobile="title" className={`font-medium py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 shrink-0 bg-primary text-primary-foreground max-md:hidden">
                              <AvatarImage src="" alt={finance.name} />
                              <AvatarFallback className="bg-primary text-primary-foreground">
                                {getInitials(finance.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="block min-w-0 truncate max-md:whitespace-normal max-md:break-words max-md:hyphens-auto" data-hover-anchor="name">{finance.name}</span>
                            {finance.dokument_id && (
                              <span title="Dokument angehängt">
                                <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                              </span>
                            )}
                          </div>
                        </TableCell>
                        {/* Mobil: Wohnung steht hinter dem Datum */}
                        <TableCell data-mobile={finance.Wohnungen?.name ? "meta" : "hide"} className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6] max-md:!order-4`}>
                          <span className="block truncate" data-hover-anchor="wohnung">
                            {finance.Wohnungen?.name || '-'}
                          </span>
                        </TableCell>
                        <TableCell data-mobile={formatDate(finance.datum) !== "-" ? "meta" : "hide"} className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6]`}>
                          <span className="block truncate">{formatDate(finance.datum)}</span>
                        </TableCell>
                        <TableCell data-mobile="value" className={`py-4 px-3 md:px-3`}>
                          {/* Mobil ersetzt das Vorzeichen die Typ-Spalte */}
                          <span className={`block truncate ${finance.ist_einnahmen ? `text-green-600 dark:text-green-400 ${finance.betrag >= 0 ? "max-md:before:content-['+']" : ""}` : `text-red-600 dark:text-red-400 ${finance.betrag >= 0 ? "max-md:before:content-['−']" : ""}`}`}>
                            {formatCurrency(finance.betrag)}
                          </span>
                        </TableCell>
                        {/* Mobil unsichtbar, für Screenreader weiter vorhanden */}
                        <TableCell className={`py-4 px-3 md:px-3 max-md:!sr-only`}>
                          <Badge
                            variant="outline"
                            className={finance.ist_einnahmen
                              ? "bg-green-50 text-green-700 hover:bg-green-50 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-50 text-red-700 hover:bg-red-50 dark:bg-red-900/30 dark:text-red-400"
                            }
                          >
                            {finance.ist_einnahmen ? "Einnahme" : "Ausgabe"}
                          </Badge>
                        </TableCell>
                        <TableCell
                          data-mobile="actions"
                          // md:-Varianten nötig: TableCell setzt ab md `md:p-4`, das pl-0/pr-2 sonst überstimmt (die Buttons ragten aus der Spalte)
                          className={`py-2 pl-0 pr-2 md:py-4 md:pl-0 md:pr-2 text-right ${isSelected && isLastRow ? 'rounded-br-lg' : ''}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <ActionMenu
                            actions={[
                              {
                                id: `edit-${finance.id}`,
                                icon: Pencil,
                                label: "Bearbeiten",
                                onClick: () => onEdit?.(finance),
                                variant: 'primary',
                                disabled: !canEdit,
                                tooltip: !canEdit ? "Keine Berechtigung zum Bearbeiten" : undefined,
                              },
                              {
                                id: `toggle-status-${finance.id}`,
                                icon: ArrowUpDown,
                                label: finance.ist_einnahmen ? "Als Ausgabe markieren" : "Als Einnahme markieren",
                                onClick: () => handleToggleStatus(finance),
                                variant: 'default',
                                disabled: !canEdit,
                                tooltip: !canEdit ? "Keine Berechtigung" : undefined,
                              },
                              {
                                id: `more-${finance.id}`,
                                icon: MoreVertical,
                                label: "Mehr Optionen",
                                onClick: (e) => {
                                  if (!e) return;
                                  const rowElement = contextMenuRefs.current.get(finance.id)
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
                            // Rechtsbündig in der festen Aktionen-Spalte: die Buttons verbreitern die Spalte nicht
                            className="ml-auto flex w-fit"
                          />
                        </TableCell>
                      </TableRow>
                    </FinanceContextMenu>
                  )
                })
              ) : null}
              {!isFilterLoading && isLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex flex-col items-center gap-3">
                      <div className="relative">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        <div className="absolute inset-0 h-6 w-6 rounded-full border border-primary/20 animate-ping"></div>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Weitere Transaktionen werden geladen...
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!isFilterLoading && !isLoading && !hasMore && sortedData.length > 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex flex-col items-center gap-3">
                      <div className="relative">
                        <CheckCircle2 className="h-6 w-6 text-green-500" />
                        <div className="absolute inset-0 h-6 w-6 rounded-full bg-green-500/10 animate-pulse"></div>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <div className="text-sm font-medium text-foreground">
                          Alle Transaktionen geladen
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {sortedData.length} von {finances.length} Einträgen insgesamt
                        </div>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!isFilterLoading && error && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex flex-col items-center gap-4">
                      <div className="relative">
                        <div className="h-12 w-12 rounded-full bg-red-50 flex items-center justify-center">
                          <Search className="h-6 w-6 text-red-500" />
                        </div>
                        <div className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-red-500 flex items-center justify-center">
                          <span className="text-white text-xs">!</span>
                        </div>
                      </div>
                      <div className="flex flex-col items-center gap-2">
                        <h3 className="text-sm font-medium text-red-600">Fehler beim Laden</h3>
                        <p className="text-xs text-muted-foreground text-center max-w-sm">
                          {error}
                        </p>
                        <Button onClick={loadFinances} variant="outline" size="sm" className="mt-2">
                          <Loader2 className="mr-2 h-3 w-3" />
                          Erneut versuchen
                        </Button>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sind Sie sicher?</AlertDialogTitle>
            <AlertDialogDescription>
              Möchten Sie die Transaktion wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={async () => {
              if (!financeToDelete) return
              setIsDeleting(true)
              if (onDelete) await onDelete(financeToDelete.id)
              setIsDeleting(false)
              setShowDeleteConfirm(false)
            }} className="bg-red-600 hover:bg-red-700">{isDeleting ? "Lösche..." : "Löschen"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showBulkDeleteConfirm} onOpenChange={setShowBulkDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mehrere Transaktionen löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Möchten Sie wirklich {selectedFinances.size} Transaktionen löschen? Diese Aktion kann nicht rückgängig gemacht werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBulkDeleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} disabled={isBulkDeleting} className="bg-red-600 hover:bg-red-700">
              {isBulkDeleting ? "Lösche..." : `${selectedFinances.size} Transaktionen löschen`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Geteilte Hover-Karte: nur gemountet, solange eine abgeschnittene Zelle gehovert oder fokussiert wird */}
      {card}
    </div>
  )
}