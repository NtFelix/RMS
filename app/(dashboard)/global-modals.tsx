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
const AbrechnungVersandModal = dynamic(() => import('@/components/finance/abrechnung-versand-modal').then(mod => mod.AbrechnungVersandModal), { ssr: false })
const VorauszahlungUebernehmenModal = dynamic(() => import('@/components/finance/vorauszahlung-uebernehmen-modal').then(mod => mod.VorauszahlungUebernehmenModal), { ssr: false })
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

// Windows that mount only while the store marks them open and holds their data (they unmount on close). Each reads
// just its own fields, so opening one does not re-render GlobalModals or the other windows.

function FileRenameWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({ open: s.isFileRenameModalOpen, data: s.fileRenameData, close: s.closeFileRenameModal })),
  )
  if (!open || !data) return null
  return <FileRenameModal isOpen={open} onClose={close} fileName={data.fileName} onRename={data.onRename} />
}

function CreateFolderWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({ open: s.isCreateFolderModalOpen, data: s.createFolderModalData, close: s.closeCreateFolderModal })),
  )
  if (!open || !data) return null
  return (
    <CreateFolderModal
      isOpen={open}
      onClose={close}
      currentPath={data.currentPath}
      onFolderCreated={data.onFolderCreated}
    />
  )
}

function CreateFileWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({ open: s.isCreateFileModalOpen, data: s.createFileModalData, close: s.closeCreateFileModal })),
  )
  if (!open || !data) return null
  return <CreateFileModal isOpen={open} onClose={close} currentPath={data.currentPath} onFileCreated={data.onFileCreated} />
}

function FolderDeleteConfirmationWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({
      open: s.isFolderDeleteConfirmationModalOpen,
      data: s.folderDeleteConfirmationData,
      close: s.closeFolderDeleteConfirmationModal,
    })),
  )
  if (!open || !data) return null
  return (
    <FolderDeleteConfirmationModal
      isOpen={open}
      onClose={close}
      folderName={data.folderName}
      folderPath={data.folderPath}
      fileCount={data.fileCount}
      onConfirm={data.onConfirm}
    />
  )
}

function FileMoveWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({ open: s.isFileMoveModalOpen, data: s.fileMoveData, close: s.closeFileMoveModal })),
  )
  if (!open || !data) return null
  return (
    <FileMoveModal
      isOpen={open}
      onClose={close}
      item={data.item}
      itemType={data.itemType}
      currentPath={data.currentPath}
      userId={data.userId}
      onMove={data.onMove}
    />
  )
}

function ShareDocumentWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({ open: s.isShareDocumentModalOpen, data: s.shareDocumentData, close: s.closeShareDocumentModal })),
  )
  if (!open || !data) return null
  return <ShareDocumentModal isOpen={open} onClose={close} fileName={data.fileName} filePath={data.filePath} />
}

function MarkdownEditorWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({ open: s.isMarkdownEditorModalOpen, data: s.markdownEditorData, close: s.closeMarkdownEditorModal })),
  )
  if (!open || !data) return null
  return (
    <MarkdownEditorModal
      isOpen={open}
      onClose={close}
      filePath={data.filePath}
      fileName={data.fileName}
      initialContent={data.initialContent}
      isNewFile={data.isNewFile}
      onSave={data.onSave}
    />
  )
}

function OperatingCostsOverviewWindow() {
  const { open, data, close } = useModalStore(
    useShallow((s) => ({
      open: s.isOperatingCostsOverviewModalOpen,
      data: s.operatingCostsOverviewData,
      close: s.closeOperatingCostsOverviewModal,
    })),
  )
  if (!open || !data) return null
  return <OperatingCostsOverviewModal isOpen={open} onClose={close} nebenkosten={data} />
}

// Abrechnung-Versand (GH-23): mounted only while open, so the templates load on demand and every Versand starts fresh
function AbrechnungVersandWindow() {
  const open = useModalStore((s) => s.isAbrechnungVersandModalOpen)
  return open ? <AbrechnungVersandModal /> : null
}

function VorauszahlungUebernehmenWindow() {
  const open = useModalStore((s) => s.isVorauszahlungUebernehmenModalOpen)
  return open ? <VorauszahlungUebernehmenModal /> : null
}

function ConfirmationWindow() {
  const { open, config, close } = useModalStore(
    useShallow((s) => ({ open: s.isConfirmationModalOpen, config: s.confirmationModalConfig, close: s.closeConfirmationModal })),
  )
  if (!open || !config) return null
  return (
    <ConfirmationDialog
      isOpen={open}
      onClose={close}
      onConfirm={() => {
        if (config.onConfirm) {
          config.onConfirm();
        }
        // closeConfirmationModal(); // onConfirm in store should handle this
      }}
      title={config.title}
      description={config.description}
      confirmText={config.confirmText}
      cancelText={config.cancelText}
      variant={config.variant}
    />
  )
}

function KautionLoeschUebersichtWindow() {
  const isLoeschUebersichtOpen = useModalStore((s) => s.isLoeschUebersichtOpen)
  // Die Übersicht wird erst beim ersten Öffnen geladen, danach bleibt sie eingehängt, damit die Schließen-Animation der Seitenleiste läuft
  // (sie öffnet und schließt sich selbst über den Store).
  const [loeschUebersichtGeladen, setLoeschUebersichtGeladen] = useState(false)
  useEffect(() => {
    if (isLoeschUebersichtOpen) setLoeschUebersichtGeladen(true)
  }, [isLoeschUebersichtOpen])
  return loeschUebersichtGeladen ? <KautionLoeschUebersichtSheet /> : null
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
    // Templates Modal state
    isTemplatesModalOpen,
    templatesModalInitialCategory,
    closeTemplatesModal,
    // Tenant Mail Templates Modal state
    isTenantMailTemplatesModalOpen,
    tenantMailTemplatesModalData,
    closeTenantMailTemplatesModal,
    // Trash Bin Modal State
    isTrashBinModalOpen,
  } = useModalStore(
    useShallow((s) => ({
      wohnungApartmentLimit: s.wohnungApartmentLimit,
      wohnungIsActiveSubscription: s.wohnungIsActiveSubscription,
      wohnungApartmentCount: s.wohnungApartmentCount,
      isTemplatesModalOpen: s.isTemplatesModalOpen,
      templatesModalInitialCategory: s.templatesModalInitialCategory,
      closeTemplatesModal: s.closeTemplatesModal,
      isTenantMailTemplatesModalOpen: s.isTenantMailTemplatesModalOpen,
      tenantMailTemplatesModalData: s.tenantMailTemplatesModalData,
      closeTenantMailTemplatesModal: s.closeTenantMailTemplatesModal,
      isTrashBinModalOpen: s.isTrashBinModalOpen,
    })),
  )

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
      <KautionLoeschUebersichtWindow />
      {/* FileUploadModal - Global file upload modal */}
      <WhenOpened select={(s) => s.isUploadModalOpen}>
        <FileUploadModal />
      </WhenOpened>
      {/* FileRenameModal - Global file rename modal */}
      <FileRenameWindow />
      {/* CreateFolderModal - Global create folder modal */}
      <CreateFolderWindow />
      {/* CreateFileModal - Global create file modal */}
      <CreateFileWindow />
      {/* FolderDeleteConfirmationModal - Global folder delete confirmation modal */}
      <FolderDeleteConfirmationWindow />
      {/* FileMoveModal - Global file/folder move modal */}
      <FileMoveWindow />
      {/* ShareDocumentModal - Global document sharing modal */}
      <ShareDocumentWindow />
      {/* MarkdownEditorModal - Global markdown editor modal */}
      <MarkdownEditorWindow />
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
      <OperatingCostsOverviewWindow />
      {/* Trash Bin Modal */}
      {isTrashBinModalOpen && <TrashBinModal />}
      {/* Abrechnung per Mail versenden, darüber die Übernahme der neuen Vorauszahlungen */}
      <AbrechnungVersandWindow />
      <VorauszahlungUebernehmenWindow />
      {/* Global Confirmation Dialog */}
      <ConfirmationWindow />
    </>
  )
}
