"use client"

import React, { useState, useMemo, useRef, useCallback, useEffect } from "react"
import { CheckedState } from "@radix-ui/react-checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ChevronsUpDown, ArrowUp, ArrowDown, Mail, User, Calendar, FileText, Paperclip, Star, Eye, EyeOff, FileEdit, Send, Archive, MailOpen, Loader2, CheckCircle2, Inbox, Trash2, MoreVertical } from "lucide-react"
import { MailContextMenu } from "@/components/mail-context-menu"
import { ActionMenu } from "@/components/ui/action-menu"
import { LazyOnFirstOpen } from "@/components/common/lazy-on-first-open"
import { MAILS_TABLE_COLUMNS, MAILS_TABLE_MIN_WIDTH, MAILS_TABLE_SENDER_SHARE } from "@/components/mails-table-columns"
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

interface Mail {
  id: string;
  date: string;
  subject: string;
  sender: string;
  status: 'sent' | 'draft' | 'archiv';
  type: 'inbox' | 'outbox';
  hasAttachment: boolean;
  source: 'Mietevo' | 'Outlook' | 'Gmail' | 'SMTP';
  read: boolean;
  favorite: boolean;
}

type MailSortKey = "date" | "subject" | "sender" | "status" | "type" | "source" | ""
type SortDirection = "asc" | "desc"

interface MailsTableProps {
  mails: Mail[];
  selectedMails?: Set<string>;
  onSelectionChange?: (selected: Set<string>) => void;
  onMailClick?: (mail: Mail) => void;
  onToggleRead?: (mailId: string, isRead: boolean) => void;
  onToggleFavorite?: (mailId: string, isFavorite: boolean) => void;
  onArchive?: (mailId: string) => void;
  onDeletePermanently?: (mailId: string) => void;
  hasMore?: boolean;
  isLoading?: boolean;
  loadMails?: () => void;
  sortKey?: string;
  sortDirection?: 'asc' | 'desc';
  onSortChange?: (key: string, direction: 'asc' | 'desc') => void;
}

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hours}:${minutes}`;
};

// Helper function to get initials from sender email/name
const getInitials = (sender: string) => {
  // If it's an email, try to extract name before @ or use first letter
  const parts = sender.split('@')[0].split('.');
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  // Otherwise use first two characters
  return sender.substring(0, 2).toUpperCase();
};

const SOURCE_BADGE_VARIANTS: Record<Mail['source'], string> = {
  'Mietevo': 'bg-primary/10 text-primary border-primary/20',
  'Outlook': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800',
  'Gmail': 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800',
  'SMTP': 'bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700',
}

function SourceBadge({ source }: { source: Mail['source'] }) {
  return (
    <Badge variant="outline" className={`text-xs ${SOURCE_BADGE_VARIANTS[source]}`}>
      {source}
    </Badge>
  )
}

function StatusIcon({ mail }: { mail: Mail }) {
  if (mail.type === 'inbox') {
    return !mail.read ? (
      <div className="rounded-full bg-blue-100 p-1.5 dark:bg-blue-900/30">
        <MailOpen className="size-4 stroke-2 text-blue-600 dark:text-blue-400" />
      </div>
    ) : (
      <div className="rounded-full bg-gray-100 p-1.5 dark:bg-gray-800">
        <Mail className="size-4 text-gray-500 dark:text-gray-400" />
      </div>
    )
  }

  if (mail.status === 'draft') {
    return (
      <div className="rounded-full bg-yellow-100 p-1.5 dark:bg-yellow-900/30">
        <FileEdit className="size-4 text-yellow-600 dark:text-yellow-400" />
      </div>
    )
  }
  if (mail.status === 'sent') {
    return (
      <div className="rounded-full bg-green-100 p-1.5 dark:bg-green-900/30">
        <Send className="size-4 text-green-600 dark:text-green-400" />
      </div>
    )
  }
  if (mail.status === 'archiv') {
    return (
      <div className="rounded-full bg-gray-100 p-1.5 dark:bg-gray-800">
        <Archive className="size-4 text-gray-600 dark:text-gray-400" />
      </div>
    )
  }

  return (
    <div className="rounded-full bg-gray-100 p-1.5 dark:bg-gray-800">
      <Mail className="size-4" />
    </div>
  )
}

function SortIcon({ currentSortKey, sortKey, sortDirection }: { currentSortKey: string; sortKey: MailSortKey; sortDirection: SortDirection }) {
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

function TableHeaderCell({ sortKey, currentSortKey, sortDirection, children, className = '', icon: Icon, sortable = true, onSort, mobile }: {
  sortKey: MailSortKey
  currentSortKey: string
  sortDirection: SortDirection
  children?: React.ReactNode
  className?: string
  icon: React.ElementType
  sortable?: boolean
  onSort: (key: MailSortKey) => void
  /** Rolle der Spalte in der Kartenansicht (styles/mobile-table-cards.css) */
  mobile?: 'title' | 'hide'
}) {
  return (
    <TableHead
      data-mobile={mobile}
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

export function MailsTable({
  mails,
  selectedMails: externalSelectedMails,
  onSelectionChange,
  onMailClick,
  onToggleRead,
  onToggleFavorite,
  onArchive,
  onDeletePermanently,
  hasMore = false,
  isLoading = false,
  loadMails,
  sortKey: externalSortKey = "date",
  sortDirection: externalSortDirection = "desc",
  onSortChange
}: MailsTableProps) {
  const [internalSelectedMails, setInternalSelectedMails] = useState<Set<string>>(new Set())
  // State for delete confirmation dialog
  const [mailToDelete, setMailToDelete] = useState<string | null>(null)

  // Infinite scroll observer
  const observer = useRef<IntersectionObserver | null>(null)
  const lastMailElementRef = useCallback((node: HTMLTableRowElement) => {
    if (isLoading) return
    if (observer.current) observer.current.disconnect()

    observer.current = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && hasMore && loadMails) {
          loadMails()
        }
      },
      {
        root: null,
        rootMargin: '200px',
        threshold: 0.1
      }
    )

    if (node) observer.current.observe(node)
  }, [isLoading, hasMore, loadMails])

  // Beim Entfernen der Tabelle den Beobachter lösen
  useEffect(() => () => observer.current?.disconnect(), [])

  const selectedMails = externalSelectedMails ?? internalSelectedMails
  const setSelectedMails = onSelectionChange ?? setInternalSelectedMails

  // Handler for delete confirmation
  const handleDeleteConfirm = useCallback(() => {
    if (mailToDelete) {
      onDeletePermanently?.(mailToDelete)
      setMailToDelete(null)
    }
  }, [mailToDelete, onDeletePermanently])

  // No client-side sorting - data comes pre-sorted from server
  const sortedMails = mails;

  const visibleMailIds = useMemo(() => sortedMails.map((mail) => mail.id), [sortedMails])
  const allSelected = visibleMailIds.length > 0 && visibleMailIds.every((id) => selectedMails.has(id))
  const partiallySelected = visibleMailIds.some((id) => selectedMails.has(id)) && !allSelected

  const handleSelectAll = (checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedMails)
    if (isChecked) {
      visibleMailIds.forEach((id) => next.add(id))
    } else {
      visibleMailIds.forEach((id) => next.delete(id))
    }
    setSelectedMails(next)
  }

  const handleSelectMail = (mailId: string, checked: CheckedState) => {
    const isChecked = checked === true
    const next = new Set(selectedMails)
    if (isChecked) {
      next.add(mailId)
    } else {
      next.delete(mailId)
    }
    setSelectedMails(next)
  }

  const handleSort = (key: MailSortKey) => {
    if (!onSortChange) return;

    if (externalSortKey === key) {
      onSortChange(key, externalSortDirection === "asc" ? "desc" : "asc");
    } else {
      onSortChange(key, "asc");
    }
  }

  const headerProps = { currentSortKey: externalSortKey, sortDirection: externalSortDirection, onSort: handleSort }

  return (
    <div className="rounded-lg">
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <div className="min-w-full align-middle">
          {/* table-fixed mit festem Spaltenraster (<colgroup>): bei jeder Breite gleich, nur Absender (Anteil) und Betreff
              (Rest) sind flexibel. Unter der Mindestbreite scrollt der Wrapper, statt die Spalten zu quetschen. */}
          <Table data-mobile-cards className="table-fixed" style={{ minWidth: MAILS_TABLE_MIN_WIDTH }}>
            <colgroup>
              <col style={{ width: MAILS_TABLE_COLUMNS.select }} />
              <col style={{ width: MAILS_TABLE_COLUMNS.status }} />
              <col style={{ width: `${MAILS_TABLE_SENDER_SHARE}%` }} />
              <col />
              <col style={{ width: MAILS_TABLE_COLUMNS.datum }} />
              <col style={{ width: MAILS_TABLE_COLUMNS.quelle }} />
              <col style={{ width: MAILS_TABLE_COLUMNS.aktionen }} />
            </colgroup>
            <TableHeader>
              {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
              <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
                <TableHead data-mobile="select" className="h-10 pl-0 pr-0 -ml-2 hover:bg-transparent dark:hover:bg-transparent">
                  <div className="flex items-center justify-start w-6 h-6 rounded-md">
                    <Checkbox
                      aria-label="Alle E-Mails auswählen"
                      checked={allSelected ? true : partiallySelected ? "indeterminate" : false}
                      onCheckedChange={handleSelectAll}
                    />
                  </div>
                </TableHead>
                <TableHeaderCell {...headerProps} sortKey="status" icon={Mail} sortable={false} mobile="hide">
                  <span className="sr-only">Status</span>
                </TableHeaderCell>
                <TableHeaderCell {...headerProps} sortKey="sender" icon={User} mobile="title">Absender</TableHeaderCell>
                <TableHeaderCell {...headerProps} sortKey="subject" icon={FileText}>Betreff</TableHeaderCell>
                <TableHeaderCell {...headerProps} sortKey="date" icon={Calendar}>Datum</TableHeaderCell>
                <TableHeaderCell {...headerProps} sortKey="source" icon={Inbox} sortable={false}>Quelle</TableHeaderCell>
                <TableHeaderCell {...headerProps} sortKey="" className="text-right md:pr-2" icon={MoreVertical} sortable={false}>Aktionen</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedMails.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-16">
                    <div className="flex flex-col items-center gap-4">
                      <div className="relative">
                        <Inbox className="size-12 text-muted-foreground/40" />
                        <div className="absolute -top-1 -right-1 size-4 rounded-full bg-muted flex items-center justify-center">
                          <Mail className="size-2.5 text-muted-foreground" />
                        </div>
                      </div>
                      <div className="flex flex-col items-center gap-2">
                        <h3 className="text-sm font-medium text-foreground">Keine E-Mails gefunden</h3>
                        <p className="text-xs text-muted-foreground max-w-sm text-center">
                          Es wurden noch keine E-Mails empfangen oder die aktuellen Filter ergeben keine Ergebnisse.
                        </p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                sortedMails.map((mail, index) => {
                  const isLastRow = index === sortedMails.length - 1
                  const isSelected = selectedMails.has(mail.id)

                  return (
                    <MailContextMenu
                      key={mail.id}
                      mail={mail}
                      onToggleRead={onToggleRead}
                      onToggleFavorite={onToggleFavorite}
                      onArchive={onArchive}
                      onDeletePermanently={onDeletePermanently}
                    >
                      <TableRow
                        ref={(node) => {
                          if (isLastRow && node) {
                            lastMailElementRef(node)
                          }
                        }}
                        tabIndex={0}
                        className={`relative h-[65px] max-md:h-auto max-md:gap-x-2! cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${!mail.read ? 'font-medium' : ''
                          } ${isSelected
                            ? 'bg-primary/10 dark:bg-primary/20'
                            : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                          }`}
                        onClick={() => onMailClick?.(mail)}
                        onKeyDown={(event) => {
                          // Nur Tasten der Zeile selbst: Checkbox und Aktionen behalten ihre Tastaturbedienung
                          if (event.target !== event.currentTarget) return
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            onMailClick?.(mail)
                          }
                        }}
                      >
                        <TableCell
                          data-mobile="select"
                          className="py-4"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {/* Flex statt inline-block: sonst sitzt die Checkbox auf der Textgrundlinie, ein paar Pixel über der Zeilenmitte */}
                          <div className="flex items-center">
                            <Checkbox
                              aria-label={`E-Mail ${mail.subject} auswählen`}
                              checked={selectedMails.has(mail.id)}
                              onCheckedChange={(checked) => handleSelectMail(mail.id, checked)}
                            />
                          </div>
                        </TableCell>

                        <TableCell data-mobile="status" className="py-4 px-3 md:px-3 max-md:[&>div]:p-1">
                          <StatusIcon mail={mail} />
                        </TableCell>

                        {/* Alle Textzellen einzeilig mit Ellipsis (truncate mit min-w-0 im Flex-Element): bei table-fixed
                            bestimmen allein die <col>-Breiten das Raster; der volle Text steht im title. */}
                        <TableCell data-mobile="title" className="py-4 px-3 md:px-3 dark:text-[#f3f4f6]">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="size-8 shrink-0 max-md:hidden">
                              <AvatarImage src="" alt="" />
                              <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                                {getInitials(mail.sender)}
                              </AvatarFallback>
                            </Avatar>
                            <span title={mail.sender} className={`min-w-0 truncate ${!mail.read ? 'font-semibold' : ''}`}>
                              {mail.sender}
                            </span>
                          </div>
                        </TableCell>

                        {/* Handy: eigene Zeile unter Absender und Datum, ungelesen in Textfarbe */}
                        <TableCell data-mobile="meta" className={`py-4 px-3 md:px-3 dark:text-[#f3f4f6] max-md:basis-full max-md:[&>div]:flex-1 ${!mail.read ? 'max-md:text-foreground!' : ''}`}>
                          <div className="flex min-w-0 items-center gap-2">
                            <span title={mail.subject} className={`min-w-0 truncate ${!mail.read ? 'font-semibold' : ''}`}>
                              {mail.subject}
                            </span>
                            {mail.hasAttachment && (
                              <span className="shrink-0">
                                <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
                                <span className="sr-only">Mit Anhang</span>
                              </span>
                            )}
                            {mail.favorite && (
                              <span className="shrink-0">
                                <Star className="size-4 text-yellow-400 fill-yellow-400" aria-hidden="true" />
                                <span className="sr-only">Favorit</span>
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell data-mobile="value" className="py-4 px-3 md:px-3 dark:text-[#f3f4f6] text-sm text-muted-foreground whitespace-nowrap max-md:text-xs! max-md:font-normal!">
                          {formatDate(mail.date)}
                        </TableCell>

                        <TableCell data-mobile="status" className="py-4 px-3 md:px-3">
                          <SourceBadge source={mail.source} />
                        </TableCell>

                        <TableCell
                          // md:-Varianten nötig: TableCell setzt ab md `md:p-4`, das pl-0/pr-2 sonst überstimmt
                          // Handy: alle vier Aktionen bleiben sichtbar (kein ⋮-Knopf, daher nicht data-mobile="actions")
                          data-mobile="status"
                          className="py-2 pl-0 pr-2 md:py-4 md:pl-0 md:pr-2 text-right max-md:ml-auto"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <ActionMenu
                            actions={[
                              {
                                id: `read-${mail.id}`,
                                icon: mail.read ? Eye : EyeOff,
                                label: mail.read ? 'Als ungelesen markieren' : 'Als gelesen markieren',
                                onClick: () => onToggleRead?.(mail.id, !mail.read),
                                variant: 'default',
                              },
                              {
                                id: `favorite-${mail.id}`,
                                icon: Star,
                                label: mail.favorite ? 'Favorit entfernen' : 'Als Favorit markieren',
                                onClick: () => onToggleFavorite?.(mail.id, !mail.favorite),
                                variant: mail.favorite ? 'primary' : 'default',
                              },
                              {
                                id: `archive-${mail.id}`,
                                icon: Archive,
                                label: 'Archivieren',
                                onClick: () => onArchive?.(mail.id),
                                variant: 'default',
                              },
                              {
                                id: `delete-${mail.id}`,
                                icon: Trash2,
                                label: 'Löschen',
                                onClick: () => setMailToDelete(mail.id),
                                variant: 'destructive',
                              }
                            ]}
                            maxActions={4}
                            shape="pill"
                            visibility="always"
                            className="inline-flex max-md:gap-0 max-md:border-transparent max-md:bg-transparent max-md:p-0 max-md:shadow-none max-md:[&>button]:size-10 max-md:[&>button>svg]:size-4!"
                          />
                        </TableCell>
                      </TableRow>
                    </MailContextMenu>
                  )
                })
              )}

              {isLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex flex-col items-center gap-3" role="status">
                      <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
                      <div className="text-sm text-muted-foreground">
                        Weitere E-Mails werden geladen...
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              )}

              {!isLoading && !hasMore && sortedMails.length > 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex flex-col items-center gap-3">
                      <CheckCircle2 className="size-6 text-green-500" aria-hidden="true" />
                      <div className="flex flex-col items-center gap-1">
                        <div className="text-sm font-medium text-foreground">
                          Alle E-Mails geladen
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {sortedMails.length} E-Mails insgesamt
                        </div>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Delete confirmation dialog: erst beim ersten Öffnen gemountet, nicht mit jeder Tabelle */}
      <LazyOnFirstOpen open={!!mailToDelete}>
        <AlertDialog open={!!mailToDelete} onOpenChange={(open) => !open && setMailToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>E-Mail löschen?</AlertDialogTitle>
              <AlertDialogDescription>
                Diese Aktion kann nicht rückgängig gemacht werden. Die E-Mail und alle Anhänge werden permanent gelöscht.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Abbrechen</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteConfirm}
                className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              >
                Löschen
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </LazyOnFirstOpen>
    </div>
  )
}
