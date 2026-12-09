"use client"

// Global windows of the dashboard (edit windows, cloud storage, templates, payments, confirmation). They open and
// close through the modal store. Kept apart from DashboardInnerLayout so that only this leaf follows the store:
// opening a window no longer re-renders the layout, the shell and the page.
import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { useShallow } from "zustand/react/shallow"
import { useModalStore, type ModalState } from "@/hooks/use-modal-store"
import { LazyOnFirstOpen, usePreloadWhenIdle } from "@/components/common/lazy-on-first-open"
import { KautionDialogGate } from "@/components/kaution/kaution-dialog-gate"
import { KautionAuswahlDialog } from "@/components/kaution/kaution-auswahl-dialog"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

import { handleSubmit as tenantServerAction } from "@/app/mieter-actions"
import { handleSubmit as houseServerAction } from "@/app/(dashboard)/haeuser/actions"
import { financeServerAction } from "@/app/finanzen-actions"
import { wohnungServerAction } from "@/app/wohnungen-actions"
import { aufgabeServerAction } from "@/app/todos-actions"

// Lazy load modals
const loadTenantEditModal = () => import('@/components/tenants/tenant-edit-modal').then(mod => mod.TenantEditModal)
const TenantEditModal = dynamic(loadTenantEditModal, { ssr: false })
const loadHouseEditModal = () => import('@/components/houses/house-edit-modal').then(mod => mod.HouseEditModal)
const HouseEditModal = dynamic(loadHouseEditModal, { ssr: false })
const FinanceEditModal = dynamic(() => import('@/components/finance/finance-edit-modal').then(mod => mod.FinanceEditModal), { ssr: false })
const loadWohnungEditModal = () => import('@/components/apartments/wohnung-edit-modal').then(mod => mod.WohnungEditModal)
const WohnungEditModal = dynamic(loadWohnungEditModal, { ssr: false })
const AufgabeEditModal = dynamic(() => import('@/components/tasks/aufgabe-edit-modal').then(mod => mod.AufgabeEditModal), { ssr: false })
const BetriebskostenEditModal = dynamic(() => import('@/components/finance/betriebskosten-edit-modal').then(mod => mod.BetriebskostenEditModal), { ssr: false })
const AblesungenModal = dynamic(() => import('@/components/meters/ablesungen-modal').then(mod => mod.AblesungenModal), { ssr: false })
const ZaehlerModal = dynamic(() => import('@/components/meters/zaehler-modal').then(mod => mod.ZaehlerModal), { ssr: false })
const KautionDialog = dynamic(() => import('@/components/kaution/kaution-dialog').then(mod => mod.KautionDialog), { ssr: false })
const KautionLoeschUebersichtSheet = dynamic(() => import('@/components/kaution/kaution-loesch-uebersicht-sheet').then(mod => mod.KautionLoeschUebersichtSheet), { ssr: false })
const FileUploadModal = dynamic(() => import('@/components/cloud-storage/file-upload-modal').then(mod => mod.FileUploadModal), { ssr: false })
const FileRenameModal = dynamic(() => import('@/components/cloud-storage/file-rename-modal').then(mod => mod.FileRenameModal), { ssr: false })
const CreateFolderModal = dynamic(() => import('@/components/cloud-storage/create-folder-modal').then(mod => mod.CreateFolderModal), { ssr: false })
const CreateFileModal = dynamic(() => import('@/components/cloud-storage/create-file-modal').then(mod => mod.CreateFileModal), { ssr: false })
const FolderDeleteConfirmationModal = dynamic(() => import('@/components/cloud-storage/folder-delete-confirmation-modal').then(mod => mod.FolderDeleteConfirmationModal), { ssr: false })
const FileMoveModal = dynamic(() => import('@/components/cloud-storage/file-move-modal').then(mod => mod.FileMoveModal), { ssr: false })
const ShareDocumentModal = dynamic(() => import('@/components/cloud-storage/share-document-modal').then(mod => mod.ShareDocumentModal), { ssr: false })
const MarkdownEditorModal = dynamic(() => import('@/components/cloud-storage/markdown-editor-modal').then(mod => mod.MarkdownEditorModal), { ssr: false })
const TemplatesModal = dynamic(() => import('@/components/templates/templates-modal').then(mod => mod.TemplatesModal), { ssr: false })
const TenantMailTemplatesModal = dynamic(() => import('@/components/tenants/tenant-mail-templates-modal').then(mod => mod.TenantMailTemplatesModal), { ssr: false })
const OperatingCostsOverviewModal = dynamic(() => import('@/components/finance/operating-costs-overview-modal').then(mod => mod.OperatingCostsOverviewModal), { ssr: false })
const TrashBinModal = dynamic(() => import('@/components/trash-bin/trash-bin-modal').then(mod => mod.TrashBinModal), { ssr: false })
// Default exports
const TenantPaymentEditModal = dynamic(() => import('@/components/tenants/tenant-payment-edit-modal'), { ssr: false })
const TenantPaymentOverviewModal = dynamic(() => import('@/components/tenants/tenant-payment-overview-modal'), { ssr: false })

// The edit windows used most often (houses, apartments, tenants) load once the browser is idle after the first
// paint, so their first open does not wait for the network. All other windows load when they first open.
const PRELOADED_WINDOWS = [loadTenantEditModal, loadHouseEditModal, loadWohnungEditModal] as const

/** Mounts a window that reads its open state from the store only once it has been opened (see LazyOnFirstOpen). */
function WhenOpened({ select, children }: { select: (state: ModalState) => boolean; children: React.ReactNode }) {
  const open = useModalStore(select)
  return <LazyOnFirstOpen open={open}>{children}</LazyOnFirstOpen>
}

export function GlobalModals() {
  usePreloadWhenIdle(PRELOADED_WINDOWS)

  // Only the fields rendered here: other store changes (dirty flags, initial data read by the windows themselves)
  // do not re-render this component
  const {
    // Additions for Wohnung modal props
    wohnungApartmentLimit,
    wohnungIsActiveSubscription,
    wohnungApartmentCount,
    // Confirmation Modal state
    isConfirmationModalOpen,
    confirmationModalConfig,
    closeConfirmationModal,
    // File Rename Modal state
    isFileRenameModalOpen,
    fileRenameData,
    closeFileRenameModal,
    // Create Folder Modal state
    isCreateFolderModalOpen,
    createFolderModalData,
    closeCreateFolderModal,
    // Create File Modal state
    isCreateFileModalOpen,
    createFileModalData,
    closeCreateFileModal,
    // Folder Delete Confirmation Modal state
    isFolderDeleteConfirmationModalOpen,
    folderDeleteConfirmationData,
    closeFolderDeleteConfirmationModal,
    // File Move Modal state
    isFileMoveModalOpen,
    fileMoveData,
    closeFileMoveModal,
    // Share Document Modal state
    isShareDocumentModalOpen,
    shareDocumentData,
    closeShareDocumentModal,
    // Markdown Editor Modal state
    isMarkdownEditorModalOpen,
    markdownEditorData,
    closeMarkdownEditorModal,
    // Templates Modal state
    isTemplatesModalOpen,
    templatesModalInitialCategory,
    closeTemplatesModal,
    // Tenant Mail Templates Modal state
    isTenantMailTemplatesModalOpen,
    tenantMailTemplatesModalData,
    closeTenantMailTemplatesModal,
    // Operating Costs Overview Modal state
    isOperatingCostsOverviewModalOpen,
    operatingCostsOverviewData,
    closeOperatingCostsOverviewModal,

    // Trash Bin Modal State
    isTrashBinModalOpen,

    // Löschen mit Kautionsübersicht
    isLoeschUebersichtOpen,
  } = useModalStore(
    useShallow((s) => ({
      wohnungApartmentLimit: s.wohnungApartmentLimit,
      wohnungIsActiveSubscription: s.wohnungIsActiveSubscription,
      wohnungApartmentCount: s.wohnungApartmentCount,
      isConfirmationModalOpen: s.isConfirmationModalOpen,
      confirmationModalConfig: s.confirmationModalConfig,
      closeConfirmationModal: s.closeConfirmationModal,
      isFileRenameModalOpen: s.isFileRenameModalOpen,
      fileRenameData: s.fileRenameData,
      closeFileRenameModal: s.closeFileRenameModal,
      isCreateFolderModalOpen: s.isCreateFolderModalOpen,
      createFolderModalData: s.createFolderModalData,
      closeCreateFolderModal: s.closeCreateFolderModal,
      isCreateFileModalOpen: s.isCreateFileModalOpen,
      createFileModalData: s.createFileModalData,
      closeCreateFileModal: s.closeCreateFileModal,
      isFolderDeleteConfirmationModalOpen: s.isFolderDeleteConfirmationModalOpen,
      folderDeleteConfirmationData: s.folderDeleteConfirmationData,
      closeFolderDeleteConfirmationModal: s.closeFolderDeleteConfirmationModal,
      isFileMoveModalOpen: s.isFileMoveModalOpen,
      fileMoveData: s.fileMoveData,
      closeFileMoveModal: s.closeFileMoveModal,
      isShareDocumentModalOpen: s.isShareDocumentModalOpen,
      shareDocumentData: s.shareDocumentData,
      closeShareDocumentModal: s.closeShareDocumentModal,
      isMarkdownEditorModalOpen: s.isMarkdownEditorModalOpen,
      markdownEditorData: s.markdownEditorData,
      closeMarkdownEditorModal: s.closeMarkdownEditorModal,
      isTemplatesModalOpen: s.isTemplatesModalOpen,
      templatesModalInitialCategory: s.templatesModalInitialCategory,
      closeTemplatesModal: s.closeTemplatesModal,
      isTenantMailTemplatesModalOpen: s.isTenantMailTemplatesModalOpen,
      tenantMailTemplatesModalData: s.tenantMailTemplatesModalData,
      closeTenantMailTemplatesModal: s.closeTenantMailTemplatesModal,
      isOperatingCostsOverviewModalOpen: s.isOperatingCostsOverviewModalOpen,
      operatingCostsOverviewData: s.operatingCostsOverviewData,
      closeOperatingCostsOverviewModal: s.closeOperatingCostsOverviewModal,
      isTrashBinModalOpen: s.isTrashBinModalOpen,
      isLoeschUebersichtOpen: s.isLoeschUebersichtOpen,
    })),
  )

  // Die Übersicht wird erst beim ersten Öffnen geladen, danach bleibt sie eingehängt, damit die Schließen-Animation der Seitenleiste läuft
  // (sie öffnet und schließt sich selbst über den Store).
  const [loeschUebersichtGeladen, setLoeschUebersichtGeladen] = useState(false)
  useEffect(() => {
    if (isLoeschUebersichtOpen) setLoeschUebersichtGeladen(true)
  }, [isLoeschUebersichtOpen])

  return (
    <>
      {/* Edit windows: each mounts on its first open (TenantEditModal and others read their props from the store) */}
      <WhenOpened select={(s) => s.isTenantModalOpen}>
        <TenantEditModal serverAction={tenantServerAction} />
      </WhenOpened>
      <WhenOpened select={(s) => s.isHouseModalOpen}>
        <HouseEditModal serverAction={houseServerAction} />
      </WhenOpened>
      <WhenOpened select={(s) => s.isFinanceModalOpen}>
        <FinanceEditModal serverAction={financeServerAction} />
      </WhenOpened>
      {/* Also pass specific props if they are not part of the store's initialData object for wohnung */}
      <WhenOpened select={(s) => s.isWohnungModalOpen}>
        <WohnungEditModal
          serverAction={wohnungServerAction}
          currentApartmentLimitFromProps={wohnungApartmentLimit}
          isActiveSubscriptionFromProps={wohnungIsActiveSubscription}
          currentApartmentCountFromProps={wohnungApartmentCount}
        />
      </WhenOpened>
      <WhenOpened select={(s) => s.isAufgabeModalOpen}>
        <AufgabeEditModal serverAction={aufgabeServerAction} />
      </WhenOpened>
      <WhenOpened select={(s) => s.isBetriebskostenModalOpen}>
        <BetriebskostenEditModal />
      </WhenOpened>
      {/* ZaehlerModal - Manages all meter types (water, gas, electricity, heat) */}
      <WhenOpened select={(s) => s.isZaehlerModalOpen}>
        <ZaehlerModal />
      </WhenOpened>
      {/* AblesungenModal - Manages meter readings for all meter types */}
      <WhenOpened select={(s) => s.isAblesungenModalOpen}>
        <AblesungenModal />
      </WhenOpened>
      {/* KautionDialog - Kautionsmanagement (GH-6); lädt seine Daten selbst über die Server Actions in app/kautionen-actions.ts */}
      <KautionDialogGate>
        {/* KautionAuswahlDialog - bei mehreren Kautionen eines Mieters: welche soll geöffnet werden (GH-6) */}
        <KautionAuswahlDialog />
        <KautionDialog />
      </KautionDialogGate>
      {/* Übersicht "Kautionen werden mitgelöscht": erscheint beim Löschen von Haus/Wohnung/Mieter mit gebuchter Kaution (lib/kautionen-loeschen.ts) */}
      {loeschUebersichtGeladen && <KautionLoeschUebersichtSheet />}
      {/* FileUploadModal - Global file upload modal */}
      <WhenOpened select={(s) => s.isUploadModalOpen}>
        <FileUploadModal />
      </WhenOpened>
      {/* FileRenameModal - Global file rename modal */}
      {isFileRenameModalOpen && fileRenameData && (
        <FileRenameModal
          isOpen={isFileRenameModalOpen}
          onClose={closeFileRenameModal}
          fileName={fileRenameData.fileName}
          onRename={fileRenameData.onRename}
        />
      )}
      {/* CreateFolderModal - Global create folder modal */}
      {isCreateFolderModalOpen && createFolderModalData && (
        <CreateFolderModal
          isOpen={isCreateFolderModalOpen}
          onClose={closeCreateFolderModal}
          currentPath={createFolderModalData.currentPath}
          onFolderCreated={createFolderModalData.onFolderCreated}
        />
      )}
      {/* CreateFileModal - Global create file modal */}
      {isCreateFileModalOpen && createFileModalData && (
        <CreateFileModal
          isOpen={isCreateFileModalOpen}
          onClose={closeCreateFileModal}
          currentPath={createFileModalData.currentPath}
          onFileCreated={createFileModalData.onFileCreated}
        />
      )}
      {/* FolderDeleteConfirmationModal - Global folder delete confirmation modal */}
      {isFolderDeleteConfirmationModalOpen && folderDeleteConfirmationData && (
        <FolderDeleteConfirmationModal
          isOpen={isFolderDeleteConfirmationModalOpen}
          onClose={closeFolderDeleteConfirmationModal}
          folderName={folderDeleteConfirmationData.folderName}
          folderPath={folderDeleteConfirmationData.folderPath}
          fileCount={folderDeleteConfirmationData.fileCount}
          onConfirm={folderDeleteConfirmationData.onConfirm}
        />
      )}
      {/* FileMoveModal - Global file/folder move modal */}
      {isFileMoveModalOpen && fileMoveData && (
        <FileMoveModal
          isOpen={isFileMoveModalOpen}
          onClose={closeFileMoveModal}
          item={fileMoveData.item}
          itemType={fileMoveData.itemType}
          currentPath={fileMoveData.currentPath}
          userId={fileMoveData.userId}
          onMove={fileMoveData.onMove}
        />
      )}
      {/* ShareDocumentModal - Global document sharing modal */}
      {isShareDocumentModalOpen && shareDocumentData && (
        <ShareDocumentModal
          isOpen={isShareDocumentModalOpen}
          onClose={closeShareDocumentModal}
          fileName={shareDocumentData.fileName}
          filePath={shareDocumentData.filePath}
        />
      )}
      {/* MarkdownEditorModal - Global markdown editor modal */}
      {isMarkdownEditorModalOpen && markdownEditorData && (
        <MarkdownEditorModal
          isOpen={isMarkdownEditorModalOpen}
          onClose={closeMarkdownEditorModal}
          filePath={markdownEditorData.filePath}
          fileName={markdownEditorData.fileName}
          initialContent={markdownEditorData.initialContent}
          isNewFile={markdownEditorData.isNewFile}
          onSave={markdownEditorData.onSave}
        />
      )}
      {/* TemplatesModal - Global templates management modal */}
      {/* Pulls in the TipTap editor: loads only when the templates are opened */}
      <LazyOnFirstOpen open={isTemplatesModalOpen}>
        <TemplatesModal
          isOpen={isTemplatesModalOpen}
          onClose={closeTemplatesModal}
          initialCategory={templatesModalInitialCategory}
        />
      </LazyOnFirstOpen>
      {/* TenantMailTemplatesModal - Read-only mail templates for tenants */}
      <LazyOnFirstOpen open={isTenantMailTemplatesModalOpen}>
        <TenantMailTemplatesModal
          isOpen={isTenantMailTemplatesModalOpen}
          onClose={closeTenantMailTemplatesModal}
          mieter={tenantMailTemplatesModalData}
        />
      </LazyOnFirstOpen>
      {/* Tenant Payment Edit Modal */}
      <WhenOpened select={(s) => s.isTenantPaymentEditModalOpen}>
        <TenantPaymentEditModal />
      </WhenOpened>
      {/* Tenant Payment Overview Modal */}
      <WhenOpened select={(s) => s.isTenantPaymentOverviewModalOpen}>
        <TenantPaymentOverviewModal />
      </WhenOpened>
      {/* Operating Costs Overview Modal */}
      {isOperatingCostsOverviewModalOpen && operatingCostsOverviewData && (
        <OperatingCostsOverviewModal
          isOpen={isOperatingCostsOverviewModalOpen}
          onClose={closeOperatingCostsOverviewModal}
          nebenkosten={operatingCostsOverviewData}
        />
      )}
      {/* Trash Bin Modal */}
      {isTrashBinModalOpen && <TrashBinModal />}
      {/* Global Confirmation Dialog */}
      {isConfirmationModalOpen && confirmationModalConfig && (
        <ConfirmationDialog
          isOpen={isConfirmationModalOpen}
          onClose={closeConfirmationModal}
          onConfirm={() => {
            if (confirmationModalConfig.onConfirm) {
              confirmationModalConfig.onConfirm();
            }
            // closeConfirmationModal(); // onConfirm in store should handle this
          }}
          title={confirmationModalConfig.title}
          description={confirmationModalConfig.description}
          confirmText={confirmationModalConfig.confirmText}
          cancelText={confirmationModalConfig.cancelText}
          variant={confirmationModalConfig.variant}
        />
      )}
    </>
  )
}
