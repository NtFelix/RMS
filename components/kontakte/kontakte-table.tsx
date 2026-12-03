"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown, Mail, MapPin, Pencil, Phone, Tag, Trash2, User, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ANREDE_OPTIONEN } from "@/lib/personen";
import { cn } from "@/lib/utils";
import type { KontaktZeile } from "@/app/kontakte-actions";

export type KontaktSortKey = "name" | "email" | "telefon" | "ort";
export type KontaktSortDirection = "asc" | "desc";

export const KONTAKT_SORT_OPTIONS: { value: KontaktSortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "email", label: "E-Mail" },
  { value: "telefon", label: "Telefon" },
  { value: "ort", label: "Ort" },
];

const collator = new Intl.Collator("de");

function sortWert(kontakt: KontaktZeile, key: KontaktSortKey): string {
  switch (key) {
    case "name":
      return `${kontakt.nachname ?? ""}\u0000${kontakt.vorname ?? ""}`;
    case "email":
      return kontakt.email ?? "";
    case "telefon":
      return kontakt.telefon ?? "";
    case "ort":
      return kontakt.ort ?? "";
  }
}

/** Sortiert eine Kopie der Liste. Leere Werte stehen in beiden Richtungen am Ende. */
export function sortiereKontakte(
  kontakte: KontaktZeile[],
  key: KontaktSortKey,
  direction: KontaktSortDirection
): KontaktZeile[] {
  const faktor = direction === "asc" ? 1 : -1;
  return [...kontakte].sort((a, b) => {
    const wertA = sortWert(a, key);
    const wertB = sortWert(b, key);
    const leerA = wertA.replace(/\u0000/g, "") === "";
    const leerB = wertB.replace(/\u0000/g, "") === "";
    if (leerA !== leerB) return leerA ? 1 : -1;
    return faktor * collator.compare(wertA, wertB);
  });
}

const ANREDE_LABEL = new Map(ANREDE_OPTIONEN.map((option) => [option.value, option.label]));

function SortIcon({
  active,
  direction,
}: {
  active: boolean;
  direction: KontaktSortDirection;
}) {
  // Inaktive Spalten zeigen den Sortier-Hinweis nur beim Hover, die aktive Sortierung bleibt sichtbar
  if (!active) {
    return (
      <ChevronsUpDown
        className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover/header:opacity-100 group-focus-within/header:opacity-100"
        aria-hidden="true"
      />
    );
  }
  return direction === "asc" ? (
    <ArrowUp className="size-3.5 text-foreground" aria-hidden="true" />
  ) : (
    <ArrowDown className="size-3.5 text-foreground" aria-hidden="true" />
  );
}

function HeaderCell({
  sortKey,
  currentSortKey,
  direction,
  icon: Icon,
  onSort,
  children,
  className,
}: {
  sortKey?: KontaktSortKey;
  currentSortKey: KontaktSortKey;
  direction: KontaktSortDirection;
  icon: React.ElementType;
  onSort: (key: KontaktSortKey) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const sortable = sortKey !== undefined;
  const active = sortable && currentSortKey === sortKey;
  return (
    <TableHead
      className={cn(
        "group/header h-10 whitespace-nowrap text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent",
        className
      )}
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined}
    >
      <div
        onClick={sortable ? () => onSort(sortKey) : undefined}
        onKeyDown={
          sortable
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSort(sortKey);
                }
              }
            : undefined
        }
        role={sortable ? "button" : undefined}
        tabIndex={sortable ? 0 : undefined}
        className={cn(
          "-ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring",
          sortable && "cursor-pointer transition-colors hover:bg-muted"
        )}
      >
        <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
        {children}
        {sortable && <SortIcon active={active} direction={direction} />}
      </div>
    </TableHead>
  );
}

/** Einzeilige Zelle: lange Werte werden gekürzt, der volle Wert steht im Tooltip. */
function TextZelle({ wert, className }: { wert: string | null | undefined; className?: string }) {
  const text = wert?.trim() ?? "";
  if (!text) return <span className="text-muted-foreground">-</span>;
  return (
    <span className={cn("block truncate", className)} title={text}>
      {text}
    </span>
  );
}

interface KontakteTableProps {
  kontakte: KontaktZeile[];
  /** Es gibt Personen, aber die Filter blenden alle aus (anderer Leerzustand-Text). */
  hatPersonen: boolean;
  sortKey: KontaktSortKey;
  sortDirection: KontaktSortDirection;
  onSortChange: (key: KontaktSortKey, direction: KontaktSortDirection) => void;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (kontakt: KontaktZeile) => void;
  onDelete: (kontakt: KontaktZeile) => void;
}

export function KontakteTable({
  kontakte,
  hatPersonen,
  sortKey,
  sortDirection,
  onSortChange,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: KontakteTableProps) {
  const zeigeAktionen = canEdit || canDelete;
  const spalten = zeigeAktionen ? 7 : 6;

  const handleSort = (key: KontaktSortKey) => {
    onSortChange(key, key === sortKey && sortDirection === "asc" ? "desc" : "asc");
  };

  return (
    <div className="overflow-x-auto -mx-4 sm:mx-0">
      <div className="inline-block min-w-full align-middle">
        <Table className="min-w-full">
          <TableHeader>
            {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
            <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
              <HeaderCell sortKey="name" currentSortKey={sortKey} direction={sortDirection} icon={User} onSort={handleSort} className="w-[250px]">
                Name
              </HeaderCell>
              <HeaderCell currentSortKey={sortKey} direction={sortDirection} icon={UserRound} onSort={handleSort}>
                Anrede
              </HeaderCell>
              <HeaderCell sortKey="email" currentSortKey={sortKey} direction={sortDirection} icon={Mail} onSort={handleSort}>
                E-Mail
              </HeaderCell>
              <HeaderCell sortKey="telefon" currentSortKey={sortKey} direction={sortDirection} icon={Phone} onSort={handleSort}>
                Telefon
              </HeaderCell>
              <HeaderCell sortKey="ort" currentSortKey={sortKey} direction={sortDirection} icon={MapPin} onSort={handleSort}>
                Ort
              </HeaderCell>
              <HeaderCell currentSortKey={sortKey} direction={sortDirection} icon={Tag} onSort={handleSort}>
                Rollen
              </HeaderCell>
              {zeigeAktionen && (
                <HeaderCell currentSortKey={sortKey} direction={sortDirection} icon={Pencil} onSort={handleSort} className="w-[100px] pr-2 text-right">
                  Aktionen
                </HeaderCell>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {kontakte.length === 0 && (
              <TableRow>
                <TableCell colSpan={spalten} className="h-24 text-center text-muted-foreground">
                  {hatPersonen ? "Keine Personen gefunden." : "Noch keine Personen angelegt."}
                </TableCell>
              </TableRow>
            )}
            {kontakte.map((kontakt) => (
              <TableRow
                key={kontakt.id}
                className={cn("h-[65px] hover:bg-gray-50 dark:hover:bg-gray-800/50", canEdit && "cursor-pointer")}
                onClick={canEdit ? () => onEdit(kontakt) : undefined}
                // Die Zeile selbst ist per Tastatur erreichbar; Enter in den Aktions-Buttons löst sie nicht zusätzlich aus
                tabIndex={canEdit ? 0 : undefined}
                onKeyDown={
                  canEdit
                    ? (e) => {
                        if (e.target === e.currentTarget && e.key === "Enter") onEdit(kontakt);
                      }
                    : undefined
                }
              >
                <TableCell className="font-medium">
                  <TextZelle wert={kontakt.anzeigename} className="max-w-[16rem]" />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {ANREDE_LABEL.get(kontakt.anrede) ?? "-"}
                </TableCell>
                <TableCell>
                  <TextZelle wert={kontakt.email} className="max-w-[16rem]" />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <TextZelle wert={kontakt.telefon} className="max-w-[12rem]" />
                </TableCell>
                <TableCell>
                  <TextZelle wert={kontakt.ort} className="max-w-[12rem]" />
                </TableCell>
                <TableCell>
                  {/* Flex im inneren Element: display:flex auf dem <td> bricht die Tabellen-Ausrichtung der Zeile */}
                  <div className="flex items-center gap-1">
                    {kontakt.istMieter && <Badge variant="secondary">Mieter</Badge>}
                    {kontakt.istBewerber && <Badge variant="outline">Bewerber</Badge>}
                    {!kontakt.istMieter && !kontakt.istBewerber && <span className="text-muted-foreground">-</span>}
                  </div>
                </TableCell>
                {zeigeAktionen && (
                  <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                    <div className="flex justify-end gap-1">
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-full"
                          aria-label="Person bearbeiten"
                          onClick={() => onEdit(kontakt)}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-full"
                          aria-label="Person löschen"
                          onClick={() => onDelete(kontakt)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
