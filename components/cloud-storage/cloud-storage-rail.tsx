"use client"

import { File, FolderOpen, HardDrive } from "lucide-react"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import { RailNavItem, RailSection, RailStat, RailStats, SecondaryRail } from "@/components/dashboard/shell"
import { useOptionalSecondaryRail } from "@/components/dashboard/shell/secondary-rail-context"
import { FileTreeView } from "@/components/cloud-storage/file-tree-view"
import { CATEGORY_OPTIONS, type CategoryFilter, type FilterType } from "@/components/cloud-storage/storage-view-options"
import { formatFileSize, getStorageUsageState } from "@/lib/storage-usage"
import { STORAGE_HINT_CLASS } from "@/components/cloud-storage/storage-rail-classes"

interface CloudStorageRailProps {
  orgId: string
  userId: string
  /** Aufgerufen, wenn im Ordnerbaum ein Ordner gewählt wird (lädt den Ordner ohne Seitenwechsel) */
  onNavigate: (path: string) => void
  activeFilter: FilterType
  onFilterChange: (filter: FilterType) => void
  /** Zähler der Kategorien im aktuellen Ordner; "all" = Dateien und Ordner */
  counts: Record<FilterType, number>
  fileCount: number
  folderCount: number
  totalSize: number
  storageLimit?: number | null
  isLoadingLimit?: boolean
}

function StorageUsageStat({
  totalSize,
  storageLimit,
  isLoading,
}: {
  totalSize: number
  storageLimit?: number | null
  isLoading: boolean
}) {
  const { hasLimit, limitBytes, hasNoStorageAccess, percentage, isOverLimit, isNearLimit } = getStorageUsageState(
    totalSize,
    storageLimit,
  )

  if (isLoading) {
    return (
      <RailStat
        label="Speicher"
        icon={<HardDrive />}
        value={
          // The value line is 20 px high (text-sm); a bare 16 px skeleton would make the row 4 px shorter while loading
          <span className="flex h-5 items-center">
            <Skeleton className="h-4 w-16" />
          </span>
        }
        hint={
          <div className={STORAGE_HINT_CLASS} aria-hidden="true">
            <Skeleton className="h-1.5 w-full rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        }
      />
    )
  }

  if (hasNoStorageAccess) {
    return (
      <RailStat
        label="Speicher"
        icon={<HardDrive />}
        value={<span className="text-destructive">Nicht verfügbar</span>}
        hint={<div className={cn(STORAGE_HINT_CLASS, "text-destructive")}>Speicher nicht im Tarif enthalten</div>}
      />
    )
  }

  const tone = isOverLimit ? "text-destructive" : isNearLimit ? "text-amber-600 dark:text-amber-500" : undefined

  return (
    <RailStat
      label="Speicher"
      icon={<HardDrive className={tone} />}
      value={<span className={tone}>{formatFileSize(totalSize)}</span>}
      hint={
        hasLimit && limitBytes !== null ? (
          <div className={STORAGE_HINT_CLASS}>
            <div
              role="progressbar"
              aria-label="Speicherauslastung"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percentage)}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-300",
                  isOverLimit ? "bg-destructive" : isNearLimit ? "bg-amber-500" : "bg-primary",
                )}
                style={{ width: `${percentage}%` }}
              />
            </div>
            <span className={tone}>
              {isOverLimit
                ? "Speicherlimit erreicht"
                : `${percentage.toFixed(0)} % von ${formatFileSize(limitBytes)} verwendet`}
            </span>
          </div>
        ) : (
          <div className={STORAGE_HINT_CLASS}>Gesamtgröße</div>
        )
      }
    />
  )
}

/**
 * Secondary Rail der Dokumente-Seite: Speicher-Kennzahlen, Kategorien als Schnellfilter mit Zählern und der
 * Ordnerbaum (Gemeinsam: Häuser, Wohnungen, Mieter; Privat). Auf dem Handy ist die Rail ein Drawer, den ein
 * gewählter Ordner wieder schließt.
 */
export function CloudStorageRail({
  orgId,
  userId,
  onNavigate,
  activeFilter,
  onFilterChange,
  counts,
  fileCount,
  folderCount,
  totalSize,
  storageLimit,
  isLoadingLimit = false,
}: CloudStorageRailProps) {
  const setDrawerOpen = useOptionalSecondaryRail()?.setDrawerOpen

  const handleFolderClick = (path: string) => {
    onNavigate(path)
    setDrawerOpen?.(false)
  }

  return (
    <SecondaryRail title="Dokumente">
      <RailSection label="Speicher">
        <RailStats>
          <StorageUsageStat totalSize={totalSize} storageLimit={storageLimit} isLoading={isLoadingLimit} />
          <RailStat label="Dateien im Ordner" icon={<File />} value={fileCount} />
          <RailStat label="Ordner im Ordner" icon={<FolderOpen />} value={folderCount} />
        </RailStats>
      </RailSection>

      <RailSection label="Kategorien">
        <RailNavItem
          label="Alle"
          active={activeFilter === "all"}
          count={counts.all}
          onClick={() => onFilterChange("all")}
        />
        {CATEGORY_OPTIONS.map((option: { value: CategoryFilter; label: string }) => (
          <RailNavItem
            key={option.value}
            label={option.label}
            active={activeFilter === option.value}
            count={counts[option.value]}
            onClick={() => onFilterChange(activeFilter === option.value ? "all" : option.value)}
          />
        ))}
      </RailSection>

      <RailSection label="Ordner">
        <FileTreeView orgId={orgId} userId={userId} onFolderClick={handleFolderClick} className="px-1" />
      </RailSection>
    </SecondaryRail>
  )
}
