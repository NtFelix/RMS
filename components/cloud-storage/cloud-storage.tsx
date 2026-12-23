"use client"

import { useEffect, useState, useCallback, useMemo, useRef, useTransition } from "react"
import { posthogLogger } from "@/lib/posthog-logger"
import {
    Upload,
    RefreshCw,
    FolderOpen,
    Plus,
    ArrowUp,
    AlertCircle,
    Download,
    Trash2,
    Grid3X3,
    List
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { useCloudStorageStore, StorageObject, VirtualFolder, BreadcrumbItem, isFolderDeletable } from "@/hooks/use-cloud-storage-store"
import { useCloudStorageNavigationStore } from "@/hooks/use-cloud-storage-navigation"
import { useRouter } from "next/navigation"
import { useShallow } from "zustand/react/shallow"
import { useModalStore } from "@/hooks/use-modal-store"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { cancelAllPendingLoads } from "@/lib/file-loader"
import type { LoadResult } from "@/lib/file-loader"
import { FileGridSkeleton } from "@/components/cloud-storage/storage-loading-states"
import { useNavigation } from "@/lib/navigation-controller"
import { CloudStorageItemCard } from "@/components/cloud-storage/cloud-storage-item-card"
import { CloudStorageAddButton } from "@/components/cloud-storage/cloud-storage-add-button"
import { CloudStorageDropZone } from "@/components/cloud-storage/cloud-storage-drop-zone"
import { CloudStorageRail } from "@/components/cloud-storage/cloud-storage-rail"
import {
    CATEGORY_OPTIONS,
    DEFAULT_SORT_DIRECTION,
    SORT_OPTIONS,
    compareItems,
    fileMatchesFilter,
    folderMatchesFilter,
    isDocumentFile,
    isImageFile,
    recentCutoff,
    type FilterType,
    type SortKey,
    type ViewMode
} from "@/components/cloud-storage/storage-view-options"
import {
    PageTopBar,
    SelectionPill,
    SelectionPillAction,
    ToolbarFilterMenu,
    ToolbarIconButton,
    ToolbarSearch,
    ToolbarSortMenu,
    type SortDirection
} from "@/components/dashboard/shell"
import { DeleteConfirmationDialog } from "@/components/modals/delete-confirmation-dialog"
import { LazyOnFirstOpen } from "@/components/common/lazy-on-first-open"
import { useStorageUsage } from "@/hooks/use-storage-usage"
import { getStorageUsageState, NO_STORAGE_MESSAGE, STORAGE_FULL_MESSAGE } from "@/lib/storage-usage"
import { useUserProfile } from "@/hooks/use-user-profile"
import { orgRoot } from "@/lib/storage-paths"
import { storagePathFromUrl, storageUrlFor, buildFallbackBreadcrumbs } from "@/lib/storage-navigation"

interface CloudStorageProps {
    userId: string
    orgId: string
    initialFiles?: StorageObject[]
    initialFolders?: VirtualFolder[]
    initialPath?: string
    initialBreadcrumbs?: BreadcrumbItem[]
    initialTotalSize?: number
    initialStorageLimit?: number | null
    /** Error text of the server-side first load (refused or unavailable folder), shown instead of an empty folder */
    initialError?: string
}

/**
 * Cloud Storage Component without circular dependencies
 * 
 * Optimized with centralized NavigationController for:
 * - Request deduplication and cancellation
 * - Automatic retry with exponential backoff
 * - Clean state management
 */
export function CloudStorage({
    userId,
    orgId,
    initialFiles = [],
    initialFolders = [],
    initialPath = orgRoot(orgId),
    initialBreadcrumbs = [],
    initialTotalSize = 0,
    initialStorageLimit,
    initialError
}: CloudStorageProps) {
    const router = useRouter()
    const { toast } = useToast()
    // Only the three openers (stable functions): other changes of the modal store do not re-render the page
    const { openUploadModal, openCreateFolderModal, openCreateFileModal } = useModalStore(
        useShallow((state) => ({
            openUploadModal: state.openUploadModal,
            openCreateFolderModal: state.openCreateFolderModal,
            openCreateFileModal: state.openCreateFileModal,
        }))
    )

    // Get current user for storage usage hook
    const { user } = useUserProfile()

    // Pre-computed storage usage of the organisation and the storage limit from the subscription
    const {
        usage: totalFileSize,
        refresh: refreshStorageUsage,
        limit: storageLimit,
        isLoading: isLoadingLimit,
    } = useStorageUsage(user, initialTotalSize)
    const usageLimit = storageLimit ?? initialStorageLimit
    const { isOverLimit: isUploadDisabled, hasNoStorageAccess } = getStorageUsageState(totalFileSize, usageLimit)

    // Centralized navigation management
    const {
        isNavigating,
        error: navigationError,
        navigate,
        cancelAll: cancelAllNavigations,
        stats
    } = useNavigation()

    const MAX_RETRIES = 3

    // React 18 transition for optimistic UI updates
    const [isPending, startTransition] = useTransition()

    // Use the cloud storage store for data management
    const {
        files,
        folders,
        breadcrumbs,
        currentPath,
        setCurrentPath,
        setFiles,
        setFolders,
        setBreadcrumbs,
        setLoading,
        setError,
        downloadFile,
        deleteFile,
        deleteFolder
    } = useCloudStorageStore(
        // Only the fields used here: upload progress, loading flags and the like do not re-render the page
        useShallow((state) => ({
            files: state.files,
            folders: state.folders,
            breadcrumbs: state.breadcrumbs,
            currentPath: state.currentPath,
            setCurrentPath: state.setCurrentPath,
            setFiles: state.setFiles,
            setFolders: state.setFolders,
            setBreadcrumbs: state.setBreadcrumbs,
            setLoading: state.setLoading,
            setError: state.setError,
            downloadFile: state.downloadFile,
            deleteFile: state.deleteFile,
            deleteFolder: state.deleteFolder,
        }))
    )

    // UI state
    const [viewMode, setViewMode] = useState<ViewMode>('grid')
    const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'name', direction: 'asc' })
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set())
    const [activeFilter, setActiveFilter] = useState<FilterType>('all')
    const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false)

    // Track initialization
    const isInitialized = useRef(false)

    // Error of the first (server-side) load: without it a refused folder would look like an empty one. A new
    // server-side load (other folder or other result) is a new instance: the pages key this component by path and
    // error, which starts the state (this error, selection, search) and the store initialisation below from scratch.
    // The error is cleared only by a successful load of the folder, never by the user: "ignoring" it would show the
    // folder that could not be read as an empty, writable one.
    const [initialLoadError, setInitialLoadError] = useState<string | null>(initialError ?? null)

    // A folder that failed to load (refused, missing or technical error) must not offer upload or creating anything
    const displayError = navigationError || initialLoadError
    const blockedByLoadError = useCallback(() => {
        if (!displayError) return false
        toast({ title: "Nicht möglich", description: displayError, variant: "destructive" })
        return true
    }, [displayError, toast])

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            cancelAllNavigations()
            cancelAllPendingLoads()
        }
    }, [cancelAllNavigations])

    /**
     * Initialize component with initial data and set history state
     */
    useEffect(() => {
        if (!isInitialized.current && initialPath) {
            isInitialized.current = true
            
            setCurrentPath(initialPath)

            // Also when empty: the store is global and outlives this instance, a refused or empty folder must not
            // keep the files of the previous one (they would also drive the skeleton count)
            setFiles(initialFiles)
            setFolders(initialFolders)
            if (initialBreadcrumbs.length > 0) setBreadcrumbs(initialBreadcrumbs)

            setError(null)
            setLoading(false)

            // Replace the current history state so back/forward works from the initial page
            const url = storageUrlFor(initialPath)
            window.history.replaceState(
                { path: initialPath, clientNavigation: true, timestamp: Date.now() },
                '',
                url
            )
        }
    }, [initialPath, initialFiles, initialFolders, initialBreadcrumbs, setCurrentPath, setFiles, setFolders, setBreadcrumbs, setError, setLoading])

    /**
     * Handle efficient navigation using the navigation controller
     * 
     * Fetches data first via server actions, then updates the URL using
     * window.history.pushState to avoid Next.js RSC re-fetching.
     * This provides instant client-side navigation with proper URL updates.
     */
    const handleNavigate = useCallback(async (path: string, useClientSide = true, skipHistoryPush = false) => {
        // Use local path tracking for accurate navigation detection
        if (path === currentPath) return

        // Clear selections immediately
        setSelectedItems(new Set())

        if (useClientSide) {
            // Start navigation via controller to fetch data FIRST
            const result = await navigate(path)

            if (result.success && result.data) {
                const data = result.data as LoadResult
                startTransition(() => {
                    setCurrentPath(path)
                    setFiles(data.files)
                    setFolders(data.folders)
                    if (data.breadcrumbs) setBreadcrumbs(data.breadcrumbs)
                    setError(null)
                })
                setInitialLoadError(null)

                // Update URL AFTER successful data load using native History API
                // Skip for popstate (back/forward) navigation since browser already handles URL
                if (!skipHistoryPush) {
                    const url = storageUrlFor(path)
                    window.history.pushState(
                        { path, clientNavigation: true, timestamp: Date.now() },
                        '',
                        url
                    )
                }
            }
        }
    }, [currentPath, navigate, router, setCurrentPath, setFiles, setFolders, setBreadcrumbs, setError, startTransition])

    // Synchronize with external navigation store changes (e.g. sidebar file tree click)
    const navCurrentPath = useCloudStorageNavigationStore(state => state.currentPath)
    useEffect(() => {
        if (navCurrentPath && navCurrentPath !== currentPath) {
            handleNavigate(navCurrentPath, true, true)
        }
    }, [navCurrentPath, currentPath, handleNavigate])

    /**
     * Handle folder navigation
     */
    const handleFolderClick = useCallback((folder: VirtualFolder) => {
        handleNavigate(folder.path, true)
    }, [handleNavigate])

    /**
     * Handle breadcrumb navigation
     */
    const handleBreadcrumbClick = useCallback((breadcrumb: BreadcrumbItem) => {
        handleNavigate(breadcrumb.path, true, false)
    }, [handleNavigate])

    /**
     * Handle navigate up
     */
    const handleNavigateUp = useCallback(() => {
        if (currentPath) {
            const segments = currentPath.split('/').filter(Boolean)
            if (segments.length > 1) {
                const parentPath = segments.slice(0, -1).join('/')
                handleNavigate(parentPath, true, false)
            }
        }
    }, [currentPath, handleNavigate])

    /**
     * Optimized refresh that syncs both store and UI
     */
    const handleRefresh = useCallback(async (showToast = true) => {
        // Uploads, deletes and folder changes all end up here: re-read the stored usage in parallel
        void refreshStorageUsage()

        try {
            const result = await navigate(currentPath, { force: true })

            if (result.success && result.data) {
                const data = result.data as LoadResult
                startTransition(() => {
                    setFiles(data.files)
                    setFolders(data.folders)
                    if (data.breadcrumbs) setBreadcrumbs(data.breadcrumbs)
                })
                setInitialLoadError(null)

                if (showToast) {
                    toast({ description: "Dateien wurden aktualisiert." })
                }
            } else if (showToast) {
                throw new Error(result.error || 'Aktualisierung fehlgeschlagen')
            }
        } catch (error) {
            console.error('Failed to refresh:', error)
            if (showToast) {
                toast({
                    title: "Fehler",
                    description: "Die Aktualisierung ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
                    variant: "destructive",
                })
            }
        }
    }, [currentPath, navigate, setFiles, setFolders, setBreadcrumbs, toast, startTransition, refreshStorageUsage])

    /**
     * Handle browser back/forward navigation
     * Required since we use window.history.pushState for URL updates
     */
    useEffect(() => {
        const handlePopState = (event: PopStateEvent) => {
            // Check if this is one of our client-side navigation states
            if (event.state?.clientNavigation && event.state?.path) {
                // Use skipHistoryPush=true since browser already updated the URL
                handleNavigate(event.state.path, true, true)
            } else {
                // Handle direct URL access or page refresh - parse path from URL
                const pathname = window.location.pathname
                const pathMatch = pathname.match(/^\/dateien(?:\/(.+))?$/)
                if (pathMatch) {
                    const urlPath = pathMatch[1] || ''
                    const storagePath = storagePathFromUrl(orgRoot(orgId), urlPath)
                    if (storagePath !== currentPath) {
                        handleNavigate(storagePath, true, true)
                    }
                }
            }
        }

        window.addEventListener('popstate', handlePopState)
        return () => window.removeEventListener('popstate', handlePopState)
    }, [handleNavigate, orgId, currentPath])

    /**
     * Filter and sort items
     */
    const { filteredFiles, filteredFolders } = useMemo(() => {
        const query = searchQuery.toLowerCase()
        const cutoff = recentCutoff()

        const fFiles = files.filter(file =>
            (!query || file.name.toLowerCase().includes(query)) && fileMatchesFilter(file, activeFilter, cutoff)
        )
        const fFolders = folderMatchesFilter(activeFilter)
            ? folders.filter(folder => !query || folder.name.toLowerCase().includes(query))
            : []

        return { filteredFiles: fFiles, filteredFolders: fFolders }
    }, [files, folders, searchQuery, activeFilter])

    const sortedFiles = useMemo(
        () => [...filteredFiles].sort((a, b) => compareItems(a, b, sort.key, sort.direction)),
        [filteredFiles, sort]
    )
    const sortedFolders = useMemo(
        () => [...filteredFolders].sort((a, b) => compareItems(a, b, sort.key, sort.direction)),
        [filteredFolders, sort]
    )

    // Filter, Kategorie oder Suche blenden Elemente aus: ausgeblendete verlassen die Auswahl, damit Pille,
    // Bestätigungsdialog und Aktionen dieselben (sichtbaren) Elemente meinen
    useEffect(() => {
        const visible = new Set([...sortedFiles.map((file) => file.id), ...sortedFolders.map((folder) => folder.path)])
        setSelectedItems((prev) => {
            const kept = Array.from(prev).filter((key) => visible.has(key))
            return kept.length === prev.size ? prev : new Set(kept)
        })
    }, [sortedFiles, sortedFolders])

    // Zähler der Kategorien im aktuellen Ordner (unabhängig von Suche und gewähltem Filter)
    const categoryCounts = useMemo<Record<FilterType, number>>(() => {
        const cutoff = recentCutoff()
        return {
            all: files.length + folders.length,
            folders: folders.length,
            images: files.filter(file => isImageFile(file.name)).length,
            documents: files.filter(file => isDocumentFile(file.name)).length,
            recent: files.filter(file => fileMatchesFilter(file, 'recent', cutoff)).length
        }
    }, [files, folders])

    const handleSortChange = useCallback((key: string, direction: SortDirection) => {
        setSort(prev => {
            const nextKey = key as SortKey
            // Neuer Schlüssel: dessen übliche Richtung; sonst die im Menü gewählte
            return nextKey === prev.key ? { key: nextKey, direction } : { key: nextKey, direction: DEFAULT_SORT_DIRECTION[nextKey] }
        })
    }, [])

    /**
     * Handle item selection
     */
    const handleItemSelect = useCallback((itemId: string, selected: boolean) => {
        setSelectedItems(prev => {
            const newSelection = new Set(prev)
            if (selected) {
                newSelection.add(itemId)
            } else {
                newSelection.delete(itemId)
            }
            return newSelection
        })
    }, [])

    const clearSelection = useCallback(() => setSelectedItems(new Set()), [])

    /**
     * Handle bulk operations
     */
    const handleBulkDownload = useCallback(async () => {
        const selectedFiles = sortedFiles.filter(file => selectedItems.has(file.id))

        try {
            await Promise.all(selectedFiles.map(file => downloadFile(file)))
            toast({
                title: "Download gestartet",
                description: `${selectedFiles.length} Dateien werden heruntergeladen.`
            })
        } catch (error) {
            toast({
                title: "Download Fehler",
                description: "Einige Dateien konnten nicht heruntergeladen werden.",
                variant: "destructive"
            })
        }

        setSelectedItems(new Set())
    }, [sortedFiles, selectedItems, downloadFile, toast])

    const handleBulkDelete = useCallback(async () => {
        const selectedFiles = sortedFiles.filter(file => selectedItems.has(file.id))

        try {
            await Promise.all(selectedFiles.map(file => deleteFile(file)))
            handleRefresh(false)
            toast({
                description: `${selectedFiles.length} Dateien wurden dauerhaft gelöscht.`
            })
        } catch (error) {
            toast({
                title: "Lösch-Fehler",
                description: "Einige Dateien konnten nicht gelöscht werden.",
                variant: "destructive"
            })
        }

        setSelectedItems(new Set())
    }, [sortedFiles, selectedItems, deleteFile, toast])

    /**
     * Handle file operations
     */
    const handleFileDownload = useCallback(async (file: StorageObject) => {
        try {
            await downloadFile(file)
            toast({
                description: `${file.name} wurde heruntergeladen.`
            })
        } catch (error) {
            toast({
                description: "Die Datei konnte nicht heruntergeladen werden.",
                variant: "destructive"
            })
        }
    }, [downloadFile, toast])

    const handleFileDelete = useCallback(async (file: StorageObject) => {
        try {
            await deleteFile(file)
            handleRefresh(false)
            toast({
                description: `${file.name} wurde dauerhaft gelöscht.`
            })
        } catch (error) {
            toast({
                description: "Die Datei konnte nicht gelöscht werden.",
                variant: "destructive"
            })
        }
    }, [deleteFile, toast])

    const handleFolderDelete = useCallback(async (folder: VirtualFolder) => {
        const { openFolderDeleteConfirmationModal } = useModalStore.getState()

        openFolderDeleteConfirmationModal({
            folderName: folder.displayName || folder.name,
            folderPath: folder.path,
            fileCount: folder.fileCount,
            onConfirm: async () => {
                try {
                    await deleteFolder(folder)
                    handleRefresh(false)
                    toast({
                        description: `Ordner "${folder.displayName || folder.name}" wurde dauerhaft gelöscht.`
                    })
                } catch (error) {
                    // Also after a failure: a partly deleted folder must not keep showing the files that are gone
                    handleRefresh(false)
                    toast({
                        description: error instanceof Error ? error.message : "Der Ordner konnte nicht gelöscht werden.",
                        variant: "destructive"
                    })
                    throw error
                }
            }
        })
    }, [deleteFolder, handleRefresh, toast])

    /**
     * Handle upload
     */
    const handleUpload = useCallback(() => {
        if (blockedByLoadError()) return
        const targetPath = currentPath || initialPath
        if (targetPath) {
            openUploadModal(targetPath, () => {
                handleRefresh(false)
                toast({
                    description: "Dateien wurden erfolgreich hochgeladen."
                })
            })
        }
    }, [blockedByLoadError, currentPath, initialPath, openUploadModal, handleRefresh, toast])

    /**
     * Handle upload with files (for drag & drop)
     */
    const handleUploadWithFiles = useCallback((files: File[]) => {
        if (blockedByLoadError()) return
        const targetPath = currentPath || initialPath
        if (targetPath) {
            openUploadModal(targetPath, () => {
                handleRefresh(false)
                toast({
                    description: "Dateien wurden erfolgreich hochgeladen."
                })
            }, files)
        }
    }, [blockedByLoadError, currentPath, initialPath, openUploadModal, handleRefresh, toast])

    /**
     * Handle create folder
     */
    const handleCreateFolder = useCallback(() => {
        if (blockedByLoadError()) return
        const targetPath = currentPath || initialPath
        if (targetPath) {
            openCreateFolderModal(targetPath, (folderName: string) => {
                const newFolder: VirtualFolder = {
                    name: folderName,
                    path: `${targetPath}/${folderName}`,
                    type: 'storage',
                    isEmpty: true,
                    children: [],
                    fileCount: 0,
                    displayName: folderName
                }

                setFolders([...folders, newFolder])
                handleRefresh(false)

                toast({
                    description: `Ordner "${folderName}" wurde erfolgreich erstellt.`
                })
            })
        }
    }, [blockedByLoadError, currentPath, initialPath, openCreateFolderModal, folders, setFolders, handleRefresh, toast])

    /**
     * Handle create file
     */
    const handleCreateFile = useCallback(() => {
        if (blockedByLoadError()) return
        const targetPath = currentPath || initialPath
        if (targetPath) {
            openCreateFileModal(targetPath, (fileName: string) => {
                handleRefresh(false)

                toast({
                    description: `Datei "${fileName}" wurde erfolgreich erstellt.`
                })
            })
        }
    }, [blockedByLoadError, currentPath, initialPath, openCreateFileModal, handleRefresh, toast])

    // Determine loading and error states
    const showLoading = isNavigating || isPending

    // Brotkrumen: Antwort des Servers, sonst der Pfad der Seite (ohne Namen der Häuser, Wohnungen und Mieter)
    const crumbs = useMemo(
        () => breadcrumbs.length > 0 ? breadcrumbs : initialBreadcrumbs.length > 0 ? initialBreadcrumbs : buildFallbackBreadcrumbs(currentPath || initialPath),
        [breadcrumbs, initialBreadcrumbs, currentPath, initialPath]
    )
    const topBarBreadcrumbs = useMemo(
        () => crumbs.map(crumb => ({ label: crumb.name, href: storageUrlFor(crumb.path) })),
        [crumbs]
    )
    const crumbByHref = useMemo(
        () => new Map(crumbs.map(crumb => [storageUrlFor(crumb.path), crumb] as const)),
        [crumbs]
    )

    // Die Brotkrumen der Top-Bar sind Links (Neuer-Tab, Kontextmenü funktionieren). Ein einfacher Klick lädt den
    // Ordner wie bisher ohne Seitenwechsel; Klicks mit Zusatztaste gehen unverändert an den Link.
    const handleCrumbClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        const anchor = (e.target as HTMLElement).closest('a[href]')
        const crumb = anchor ? crumbByHref.get(anchor.getAttribute('href') ?? '') : undefined
        if (!crumb) return
        e.preventDefault()
        e.stopPropagation()
        if (!isNavigating) handleBreadcrumbClick(crumb)
    }, [crumbByHref, isNavigating, handleBreadcrumbClick])

    const addDisabled = isUploadDisabled || !!displayError
    const addDisabledMessage = displayError ?? (hasNoStorageAccess ? NO_STORAGE_MESSAGE : STORAGE_FULL_MESSAGE)
    const hasItems = sortedFolders.length > 0 || sortedFiles.length > 0

    return (
        <>
        <CloudStorageDropZone
            onFiles={handleUploadWithFiles}
            disabled={addDisabled}
            disabledMessage={addDisabledMessage}
        >
            <CloudStorageRail
                orgId={orgId}
                userId={userId}
                onNavigate={handleNavigate}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                counts={categoryCounts}
                fileCount={files.length}
                folderCount={folders.length}
                totalSize={totalFileSize}
                storageLimit={usageLimit}
                isLoadingLimit={isLoadingLimit}
            />

            {/* display: contents: die Top-Bar bleibt sticky, der Wrapper fängt nur die Klicks auf die Brotkrumen ab */}
            {/* Kein bedienbares Element: fängt nur Klicks der Brotkrumen-Links ab. Per Tastatur bedient man die Links
                selbst (Enter löst dort ebenfalls ein click aus, das hier ankommt). */}
            {/* react-doctor-disable-next-line react-doctor/click-events-have-key-events */}
            <div className="contents" onClickCapture={handleCrumbClickCapture}>
                <PageTopBar
                    breadcrumbs={topBarBreadcrumbs}
                    tools={
                        <>
                            {crumbs.length > 1 && (
                                <ToolbarIconButton
                                    icon={ArrowUp}
                                    label="Ordner nach oben"
                                    onClick={handleNavigateUp}
                                    disabled={isNavigating}
                                />
                            )}
                            <ToolbarFilterMenu
                                groups={[
                                    {
                                        id: 'kategorie',
                                        label: 'Kategorie',
                                        options: CATEGORY_OPTIONS.map(option => ({ ...option, count: categoryCounts[option.value] })),
                                        selected: activeFilter === 'all' ? [] : [activeFilter],
                                        onChange: (selected) => setActiveFilter((selected[0] as FilterType | undefined) ?? 'all')
                                    }
                                ]}
                                onReset={() => setActiveFilter('all')}
                            />
                            <ToolbarSortMenu
                                options={SORT_OPTIONS}
                                sortKey={sort.key}
                                direction={sort.direction}
                                onChange={handleSortChange}
                            />
                            <ToolbarIconButton
                                icon={viewMode === 'grid' ? List : Grid3X3}
                                label={viewMode === 'grid' ? 'Als Liste anzeigen' : 'Als Kacheln anzeigen'}
                                onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
                            />
                            <ToolbarSearch
                                data-testid="search-input"
                                placeholder="Dateien und Ordner suchen…"
                                value={searchQuery}
                                onChange={setSearchQuery}
                            />
                        </>
                    }
                    actions={
                        <CloudStorageAddButton
                            onUpload={handleUpload}
                            onCreateFolder={handleCreateFolder}
                            onCreateFile={handleCreateFile}
                            disabled={addDisabled}
                            disabledMessage={addDisabledMessage}
                        />
                    }
                />
            </div>

            <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
                {/* Unter sm blendet die Top-Bar den Pfad aus: der aktuelle Pfad steht hier */}
                {crumbs.length > 1 && (
                    <p className="truncate text-sm text-muted-foreground sm:hidden">
                        {crumbs.map(crumb => crumb.name).join(' / ')}
                    </p>
                )}

                {/* Loading State - Premium Skeleton Loading */}
                {showLoading && (
                    <div className="animate-in fade-in duration-300">
                        {stats.retryCount > 0 && isNavigating && (
                            <div className="flex items-center justify-center gap-2 text-amber-600 mb-6 bg-amber-50 dark:bg-amber-900/10 py-3 rounded-xl border border-amber-100 dark:border-amber-900/20 animate-pulse">
                                <RefreshCw className="size-4 animate-spin" />
                                <span className="text-sm font-medium">
                                    Verbindungsproblem. Erneuter Versuch ({stats.retryCount}/{MAX_RETRIES})...
                                </span>
                            </div>
                        )}
                        <FileGridSkeleton
                            viewMode={viewMode}
                            count={files.length > 0 ? Math.max(files.length + folders.length, 8) : 12}
                        />
                    </div>
                )}

                {/* Error State */}
                {displayError && !showLoading && (
                    <div className="text-center py-16">
                        <div className="bg-destructive/10 rounded-full p-4 size-16 mx-auto mb-4 flex items-center justify-center">
                            <AlertCircle className="size-8 text-destructive" />
                        </div>
                        <h3 className="text-lg font-semibold mb-2">Fehler beim Laden</h3>
                        <p className="text-muted-foreground mb-4 max-w-md mx-auto">{displayError}</p>
                        <div className="flex items-center justify-center gap-3">
                            <Button onClick={() => handleRefresh(true)}>
                                <RefreshCw className="size-4 mr-2" />
                                Erneut versuchen
                            </Button>
                        </div>
                    </div>
                )}

                {/* Empty State */}
                {!showLoading && !displayError && !hasItems && (
                    <div className="text-center py-16">
                        <div className="bg-muted/50 rounded-full p-6 size-24 mx-auto mb-6 flex items-center justify-center">
                            <FolderOpen className="size-12 text-muted-foreground" />
                        </div>
                        <h3 className="text-xl font-semibold mb-2">
                            {searchQuery || activeFilter !== 'all' ? 'Keine Ergebnisse gefunden' : 'Noch keine Dateien'}
                        </h3>
                        <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                            {searchQuery
                                ? `Keine Dateien oder Ordner entsprechen "${searchQuery}"`
                                : activeFilter !== 'all'
                                    ? 'In diesem Ordner gibt es nichts in dieser Kategorie.'
                                    : 'Laden Sie Ihre ersten Dateien hoch, um zu beginnen.'
                            }
                        </p>
                        {!searchQuery && activeFilter !== 'all' && (
                            <Button variant="outline" onClick={() => setActiveFilter('all')}>
                                Filter zurücksetzen
                            </Button>
                        )}
                        {!searchQuery && activeFilter === 'all' && (
                            <div className="flex items-center justify-center gap-3">
                                <Button onClick={handleUpload} disabled={isUploadDisabled}>
                                    <Upload className="size-4 mr-2" />
                                    Dateien hochladen
                                </Button>
                                <Button variant="outline" onClick={handleCreateFolder} disabled={isUploadDisabled}>
                                    <Plus className="size-4 mr-2" />
                                    Ordner erstellen
                                </Button>
                            </div>
                        )}
                    </div>
                )}

                {/* Content Grid/List */}
                {!showLoading && !displayError && hasItems && (
                    <div className={cn(
                        "gap-4",
                        viewMode === 'grid'
                            ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8"
                            : "flex flex-col gap-2"
                    )}>
                        {/* Render Folders */}
                        {sortedFolders.map((folder) => (
                            <CloudStorageItemCard
                                key={folder.path}
                                item={folder}
                                type="folder"
                                viewMode={viewMode}
                                isSelected={selectedItems.has(folder.path)}
                                onSelect={(selected) => handleItemSelect(folder.path, !!selected)}
                                onOpen={() => handleFolderClick(folder)}
                                onDelete={isFolderDeletable(folder) ? () => handleFolderDelete(folder) : undefined}
                                onMove={() => {
                                    const { openFileMoveModal } = useModalStore.getState()
                                    openFileMoveModal({
                                        item: folder,
                                        itemType: 'folder',
                                        currentPath: currentPath,
                                        userId,
                                        onMove: async (targetPath: string) => {
                                            const { moveFolder } = await import('@/lib/storage-service')
                                            const targetFolderPath = `${targetPath}/${folder.name}`
                                            await moveFolder(folder.path, targetFolderPath)
                                            handleRefresh(false)
                                        }
                                    })
                                }}
                            />
                        ))}

                        {/* Render Files */}
                        {sortedFiles.map((file) => (
                            <CloudStorageItemCard
                                key={file.id}
                                item={file}
                                type="file"
                                viewMode={viewMode}
                                isSelected={selectedItems.has(file.id)}
                                onSelect={(selected) => handleItemSelect(file.id, !!selected)}
                                onDownload={() => handleFileDownload(file)}
                                onDelete={() => handleFileDelete(file)}
                                onMove={() => {
                                    const { openFileMoveModal } = useModalStore.getState()
                                    openFileMoveModal({
                                        item: file,
                                        itemType: 'file',
                                        currentPath: currentPath,
                                        userId,
                                        onMove: async (targetPath: string) => {
                                            const { moveFile } = await import('@/lib/storage-service')
                                            const targetFilePath = `${targetPath}/${file.name}`
                                            await moveFile(`${currentPath}/${file.name}`, targetFilePath)
                                            handleRefresh(false)
                                        }
                                    })
                                }}
                            />
                        ))}
                    </div>
                )}
            </div>

            <SelectionPill count={selectedItems.size} noun={["Element", "Elemente"]} onClear={clearSelection}>
                <SelectionPillAction icon={Download} onClick={handleBulkDownload}>
                    Herunterladen
                </SelectionPillAction>
                <SelectionPillAction
                    icon={Trash2}
                    variant="destructive"
                    onClick={() => setIsBulkDeleteOpen(true)}
                    aria-label={`Löschen (${selectedItems.size})`}
                >
                    Löschen
                </SelectionPillAction>
            </SelectionPill>
        </CloudStorageDropZone>

        {/* Outside of the drop zone: events of a dialog bubble through the React tree, a drop on it must not upload */}
        <LazyOnFirstOpen open={isBulkDeleteOpen}>
            <DeleteConfirmationDialog
                isOpen={isBulkDeleteOpen}
                onOpenChange={setIsBulkDeleteOpen}
                onConfirm={handleBulkDelete}
                itemCount={selectedItems.size}
            />
        </LazyOnFirstOpen>
        </>
    )
}
