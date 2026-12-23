"use client"

import { useState, useCallback, useMemo } from "react"
import { ChevronRight, ChevronDown, Folder, FolderOpen, Home, Building, Users, FileText, AlertCircle, Archive, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useCloudStorageStore, VirtualFolder, BreadcrumbItem } from "@/hooks/use-cloud-storage-store"
import { orgRoot, sharedRoot, sharedPath, privateRoot, privatePath, ARCHIVE_SEGMENT } from "@/lib/storage-paths"
import { buildFallbackBreadcrumbs, STORAGE_ROOT_LABEL, SYSTEM_FOLDER_LABELS, ZONE_LABELS } from "@/lib/storage-navigation"
import { usePropertyHierarchy } from "@/hooks/use-property-hierarchy"
import { useFolderNavigation } from "@/components/common/navigation-interceptor"
import { useDirectoryActiveState } from "@/hooks/use-active-state-manager"
interface FileTreeViewProps {
  orgId: string
  userId: string
  className?: string
  onFolderClick?: (path: string) => void
}

interface TreeNode {
  id: string
  name: string
  path: string
  type: 'root' | 'house' | 'apartment' | 'tenant' | 'category' | 'archive'
  icon: React.ComponentType<{ className?: string }>
  children: TreeNode[]
  fileCount: number
  isEmpty: boolean
}

export function FileTreeView({ orgId, userId, className, onFolderClick }: FileTreeViewProps) {
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set(['root', 'private']))
  const [filterQuery, setFilterQuery] = useState('')

  const currentPath = useCloudStorageStore((state) => state.currentPath)
  const folders = useCloudStorageStore((state) => state.folders)
  const setFolders = useCloudStorageStore((state) => state.setFolders)

  const { handleFolderClick, isNavigating } = useFolderNavigation(orgId)
  const { isDirectoryActive, getDirectoryActiveClasses } = useDirectoryActiveState()

  // Fetch real data from API
  const { houses, apartments, tenants, isLoading, error, errorKind, refetch } = usePropertyHierarchy()

  // Tree structure derived from the loaded lists and the folders of the store (no effect, no extra render)
  const treeData = useMemo<TreeNode[]>(() => {
    if (isLoading || error) return []

    // File count from the folders of the cloud storage store
    const getFileCountFromStore = (path: string): number => {
      const folder = folders.find(f => f.path === path)
      return folder?.fileCount || 0
    }

    const buildTreeStructure = (): TreeNode[] => {
      const rootNode: TreeNode = {
        id: 'root',
        name: STORAGE_ROOT_LABEL,
        path: orgRoot(orgId),
        type: 'root',
        icon: Home,
        children: [],
        fileCount: 0,
        isEmpty: false
      }

      // Add category folders
      const privateRootPath = privateRoot(orgId, userId)
      const categories = [
        {
          id: 'haeuser',
          name: ZONE_LABELS.shared,
          path: sharedRoot(orgId),
          type: 'category' as const,
          icon: Building,
          children: [] as TreeNode[],
          fileCount: 0,
          isEmpty: false
        },
        {
          id: 'miscellaneous',
          name: 'Sonstiges',
          path: privatePath(orgId, userId, 'Miscellaneous'),
          type: 'category' as const,
          icon: FileText,
          children: [] as TreeNode[],
          fileCount: getFileCountFromStore(privatePath(orgId, userId, 'Miscellaneous')),
          isEmpty: getFileCountFromStore(privatePath(orgId, userId, 'Miscellaneous')) === 0
        },
        {
          id: 'archive',
          name: 'Archiv',
          path: privatePath(orgId, userId, ARCHIVE_SEGMENT),
          type: 'archive' as const,
          icon: Archive,
          children: [] as TreeNode[],
          fileCount: getFileCountFromStore(privatePath(orgId, userId, ARCHIVE_SEGMENT)),
          isEmpty: getFileCountFromStore(privatePath(orgId, userId, ARCHIVE_SEGMENT)) === 0
        }
      ]

      // Build house structure
      const haeuser = categories.find(c => c.id === 'haeuser')!
      houses.forEach(house => {
        const housePath = sharedPath(orgId, house.id)
        const houseFileCount = getFileCountFromStore(housePath)
        const houseNode: TreeNode = {
          id: `house-${house.id}`,
          name: house.name,
          path: housePath,
          type: 'house',
          icon: Building,
          children: [],
          fileCount: houseFileCount,
          isEmpty: houseFileCount === 0
        }

        // Add house documents category
        const houseDocsPath = sharedPath(orgId, house.id, 'house_documents')
        const houseDocsFileCount = getFileCountFromStore(houseDocsPath)
        const houseDocsNode: TreeNode = {
          id: `house-docs-${house.id}`,
          name: SYSTEM_FOLDER_LABELS.house_documents,
          path: houseDocsPath,
          type: 'category',
          icon: FileText,
          children: [],
          fileCount: houseDocsFileCount,
          isEmpty: houseDocsFileCount === 0
        }
        houseNode.children.push(houseDocsNode)

        // Add apartments for this house
        const houseApartments = apartments.filter(apt => apt.haus_id === house.id)
        houseApartments.forEach(apartment => {
          const apartmentPath = sharedPath(orgId, house.id, apartment.id)
          const apartmentFileCount = getFileCountFromStore(apartmentPath)
          const apartmentNode: TreeNode = {
            id: `apartment-${apartment.id}`,
            name: apartment.name,
            path: apartmentPath,
            type: 'apartment',
            icon: Home,
            children: [],
            fileCount: apartmentFileCount,
            isEmpty: apartmentFileCount === 0
          }

          // Add apartment documents category
          const apartmentDocsPath = sharedPath(orgId, house.id, apartment.id, 'apartment_documents')
          const apartmentDocsFileCount = getFileCountFromStore(apartmentDocsPath)
          const apartmentDocsNode: TreeNode = {
            id: `apartment-docs-${apartment.id}`,
            name: SYSTEM_FOLDER_LABELS.apartment_documents,
            path: apartmentDocsPath,
            type: 'category',
            icon: FileText,
            children: [],
            fileCount: apartmentDocsFileCount,
            isEmpty: apartmentDocsFileCount === 0
          }
          apartmentNode.children.push(apartmentDocsNode)

          // Add tenants for this apartment
          const apartmentTenants = tenants.filter(tenant => tenant.wohnung_id === apartment.id)
          apartmentTenants.forEach(tenant => {
            const tenantPath = sharedPath(orgId, house.id, apartment.id, tenant.id)
            const tenantFileCount = getFileCountFromStore(tenantPath)
            const tenantNode: TreeNode = {
              id: `tenant-${tenant.id}`,
              name: tenant.name,
              path: tenantPath,
              type: 'tenant',
              icon: Users,
              children: [],
              fileCount: tenantFileCount,
              isEmpty: tenantFileCount === 0
            }
            apartmentNode.children.push(tenantNode)
          })

          houseNode.children.push(apartmentNode)
        })

        haeuser.children.push(houseNode)
      })

      // Add custom folders from the cloud storage store
      const customFolders = folders.filter(folder =>
        folder.type === 'storage' &&
        folder.path.startsWith(`${privateRootPath}/`) &&
        folder.path.split('/').length === privateRootPath.split('/').length + 1 // Only direct children of the private area
      )

      const customFolderNodes = customFolders.map(folder => ({
        id: `custom-${folder.name}`,
        name: folder.displayName || folder.name,
        path: folder.path,
        type: 'category' as const,
        icon: Folder,
        children: [] as TreeNode[],
        fileCount: folder.fileCount,
        isEmpty: folder.isEmpty
      }))

      categories.push(...customFolderNodes)

      // Zones: "Gemeinsam" (shared houses) and "Privat" (own private area with Sonstiges and Archiv)
      const privateZone = categories.filter(c => c.id === 'miscellaneous' || c.id === 'archive')
      const privateNode = {
        id: 'private',
        name: ZONE_LABELS.private,
        path: privateRootPath,
        type: 'category' as const,
        icon: Folder,
        children: privateZone,
        fileCount: 0,
        isEmpty: false
      }
      rootNode.children = [
        ...categories.filter(c => c.id === 'haeuser'),
        privateNode,
        ...categories.filter(c => c.id !== 'haeuser' && c.id !== 'miscellaneous' && c.id !== 'archive')
      ]
      return [rootNode]
    }

    return buildTreeStructure()
  }, [orgId, userId, houses, apartments, tenants, isLoading, error, folders])

  // Generate breadcrumbs from current path; names come from the loaded lists, never raw IDs
  const generateBreadcrumbs = (path: string): BreadcrumbItem[] => {
    const names = new Map<string, string>()
    houses.forEach(house => names.set(house.id, house.name))
    apartments.forEach(apartment => names.set(apartment.id, apartment.name))
    tenants.forEach(tenant => names.set(tenant.id, tenant.name))

    return buildFallbackBreadcrumbs(path).map(crumb => {
      const name = names.get(crumb.path.split('/').pop() ?? '')
      return name ? { ...crumb, name } : crumb
    })
  }

  // Handle node click with navigation interceptor
  const handleNodeClick = async (node: TreeNode) => {
    try {
      if (onFolderClick) {
        onFolderClick(node.path)
      } else {
        await handleFolderClick(node.path)
      }
    } catch (error) {
      console.error('Navigation failed in file tree:', error)
      // Error handling is managed by the navigation interceptor
    }
  }

  const handleCollapseAll = useCallback(() => {
    setExpandedNodes(new Set(['root']))
  }, [])

  const handleExpandAll = useCallback(() => {
    const allIds = new Set<string>()
    const collectIds = (nodes: TreeNode[]) => {
      nodes.forEach(n => {
        allIds.add(n.id)
        if (n.children.length > 0) collectIds(n.children)
      })
    }
    collectIds(treeData)
    setExpandedNodes(allIds)
  }, [treeData])

  // Filtered tree data based on query
  const filteredTreeData = useMemo(() => {
    if (!filterQuery.trim()) return treeData

    const query = filterQuery.toLowerCase().trim()
    const filterNodes = (nodes: TreeNode[]): TreeNode[] => {
      return nodes
        .map(node => {
          const matches = node.name.toLowerCase().includes(query)
          const filteredChildren = filterNodes(node.children)
          
          if (matches || filteredChildren.length > 0) {
            return {
              ...node,
              children: filteredChildren
            }
          }
          return null
        })
        .filter((n): n is TreeNode => n !== null)
    }

    return filterNodes(treeData)
  }, [treeData, filterQuery])

  // While searching every match is shown expanded; the manual state applies again once the filter is cleared
  const effectiveExpandedNodes = useMemo(() => {
    if (!filterQuery.trim()) return expandedNodes
    const allIds = new Set<string>()
    const collectIds = (nodes: TreeNode[]) => {
      nodes.forEach(n => {
        allIds.add(n.id)
        if (n.children.length > 0) collectIds(n.children)
      })
    }
    collectIds(filteredTreeData)
    return allIds
  }, [filterQuery, filteredTreeData, expandedNodes])

  // Handle node expansion
  const handleNodeExpand = (nodeId: string) => {
    // Base is what is shown (all matches while searching), so a toggle during the search takes effect
    const newSet = new Set(effectiveExpandedNodes)
    if (newSet.has(nodeId)) {
      newSet.delete(nodeId)
    } else {
      newSet.add(nodeId)
    }
    setExpandedNodes(newSet)
  }

  // Tastatur: Enter/Leertaste öffnet den Ordner, Pfeil rechts/links klappt auf und zu (nur wenn die Zeile selbst den Fokus hat)
  const handleNodeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, node: TreeNode, isExpanded: boolean) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      void handleNodeClick(node)
    } else if (e.key === 'ArrowRight' && node.children.length > 0 && !isExpanded) {
      e.preventDefault()
      handleNodeExpand(node.id)
    } else if (e.key === 'ArrowLeft' && node.children.length > 0 && isExpanded) {
      e.preventDefault()
      handleNodeExpand(node.id)
    }
  }

  // Render tree node
  const renderTreeNode = (node: TreeNode, level: number = 0): React.ReactNode => {
    const hasChildren = node.children.length > 0
    const isExpanded = effectiveExpandedNodes.has(node.id)
    const isSelected = currentPath === node.path
    const isActiveDirectory = isDirectoryActive(node.path)
    const Icon = node.icon

    return (
      <div key={node.id} className="w-full" role="none">
        <div
          role="treeitem"
          tabIndex={0}
          aria-level={level + 1}
          aria-selected={isSelected}
          aria-expanded={hasChildren ? isExpanded : undefined}
          className={cn(
            "group relative flex h-8 cursor-pointer select-none items-center gap-1.5 rounded-md pl-1 pr-2 text-sm transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isSelected
              ? "bg-muted font-medium text-foreground"
              : isActiveDirectory
                ? "bg-muted/40 text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            isNavigating && "pointer-events-none opacity-50"
          )}
          onClick={() => handleNodeClick(node)}
          onKeyDown={(e) => handleNodeKeyDown(e, node, isExpanded)}
          data-folder-path={node.path}
        >
          {hasChildren ? (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              className="z-10 flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10"
              onClick={(e) => {
                e.stopPropagation()
                handleNodeExpand(node.id)
              }}
            >
              <ChevronRight
                className={cn(
                  "size-3 shrink-0 transition-transform duration-200 ease-out",
                  isExpanded && "rotate-90"
                )}
              />
            </button>
          ) : (
            <div className="w-5 shrink-0" />
          )}

          <Icon className="size-4 shrink-0" aria-hidden="true" />

          <span className="min-w-0 flex-1 truncate" title={node.name}>{node.name}</span>

          {node.fileCount > 0 && (
            <span className="ml-1 shrink-0 text-xs tabular-nums text-muted-foreground">
              {node.fileCount}
            </span>
          )}

          {node.isEmpty && (
            <span className="ml-1 shrink-0 text-xs text-muted-foreground">
              leer
            </span>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div role="group" className="ml-3 mt-0.5 mb-1 flex flex-col gap-0.5 border-l border-border-subtle pl-2">
            {node.children.map(child => renderTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    )
  }

  if (isLoading) {
    return (
      // Same layout as the loaded tree (toolbar row of 32 px, then 32 px rows), so the filter and the rows do not
      // jump when the hierarchy arrives (and the skeleton of the page shows the same shape)
      <div className={cn("flex flex-col gap-2", className)} aria-hidden="true">
        <div className="flex items-center gap-1">
          <Skeleton className="h-8 min-w-0 flex-1 rounded-full" />
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <Skeleton className="size-8 shrink-0 rounded-full" />
        </div>
        <div className="flex flex-col gap-0.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn("flex flex-col items-start gap-2 text-sm text-destructive", className)}>
        <div className="flex items-center gap-2">
          <AlertCircle className="size-4" />
          <span>
            {errorKind === 'permission-check'
              ? "Die Berechtigungsprüfung ist vorübergehend fehlgeschlagen. Die Ordnerstruktur konnte nicht geladen werden."
              : "Fehler beim Laden der Ordnerstruktur"}
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={refetch}>
          Erneut versuchen
        </Button>
      </div>
    )
  }

  return (
    <div className={cn("relative flex flex-col gap-2", className)}>
      {/* File Tree Toolbar */}
      <div className="flex items-center gap-1">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="text"
            placeholder="Ordner filtern..."
            aria-label="Ordner filtern"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            className="h-8 w-full rounded-full bg-muted pl-8 pr-7 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          {filterQuery && (
            <button
              type="button"
              aria-label="Filter leeren"
              onClick={() => setFilterQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleExpandAll}
          title="Alle ausklappen"
          aria-label="Alle ausklappen"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FolderOpen className="size-4" />
        </button>
        <button
          type="button"
          onClick={handleCollapseAll}
          title="Alle einklappen"
          aria-label="Alle einklappen"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Folder className="size-4" />
        </button>
      </div>

      {/* File Tree Body */}
      <div role="tree" aria-label="Ordnerstruktur" className="flex flex-col gap-0.5">
        {filteredTreeData.length === 0 ? (
          <div className="py-6 text-center text-xs italic text-muted-foreground">
            Keine Ordner gefunden
          </div>
        ) : (
          filteredTreeData.map(node => renderTreeNode(node))
        )}
      </div>
    </div>
  )
}
