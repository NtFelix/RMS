import { create } from 'zustand';
import type { Nebenkosten, Mieter, Wasserzaehler, MeterReadingFormData } from "@/lib/types";
import { MeterModalData, OptimizedNebenkosten } from '@/types/optimized-betriebskosten';
import { Tenant } from '@/types/Tenant';
import { Template } from '@/types/template';
import { ConfirmationDialogVariant } from '@/components/ui/confirmation-dialog';
import { TenantBentoItem } from '@/types/tenant-payment';
import { AIDocumentationContext } from '@/types/ai';
import type { KautionListenEintrag, KautionLoeschauswirkung } from '@/types/Kaution';
import type { Anrede } from '@/lib/personen';
import type { AbrechnungVersandModalData, AbrechnungVersandRowState } from '@/types/abrechnung-versand';

interface ConfirmationModalConfig {
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmationDialogVariant;
}

// Wasser_Zaehler Modal Types
interface WasserZaehlerData {
  id?: string;
  custom_id?: string;
  wohnung_id: string;
  wohnungName?: string;
}

interface WasserZaehlerModalData {
  wohnungId: string;
  wohnungName: string;
  existingZaehler?: Wasserzaehler[];
}

// AI Assistant Modal Types
interface AIAssistantModalData {
  documentationContext?: AIDocumentationContext;
}

interface CreateFolderModalData {
  currentPath: string;
  onFolderCreated: (folderName: string) => void;
}

interface CreateFileModalData {
  currentPath: string;
  onFileCreated: (fileName: string) => void;
}


interface FileRenameData {
  fileName: string;
  filePath: string;
  onRename: (newName: string) => Promise<void>;
}

interface FolderDeleteConfirmationData {
  folderName: string;
  folderPath: string;
  fileCount: number;
  onConfirm: () => Promise<void>;
}

interface FileMoveData {
  item: any; // StorageObject | VirtualFolder
  itemType: 'file' | 'folder';
  currentPath: string;
  userId: string;
  onMove: (targetPath: string) => Promise<void>;
}

interface ShareDocumentData {
  fileName: string;
  filePath: string;
}

interface MarkdownEditorData {
  filePath?: string;
  fileName?: string;
  initialContent?: string;
  isNewFile?: boolean;
  onSave?: (content: string) => void;
}

interface CloseModalOptions {
  force?: boolean;
}

/**
 * Kautionsmanagement (GH-6): Der Dialog lädt seine Daten selbst (`getKautionDetailsAction`), der Store
 * transportiert nur den Mieter (ohne Kautionsdaten) und den gewünschten Start-Tab.
 */
/** Übersicht "Kautionen werden mitgelöscht": die Auswirkung und die Entscheidung des Nutzers (`true` = bestätigt). */
export interface LoeschUebersichtConfig {
  auswirkung: KautionLoeschauswirkung;
  onEntscheidung: (bestaetigt: boolean) => void;
}

interface KautionModalData {
  tenant: {
    id: string;
    name: string;
    wohnung_id?: string | null;
  };
  initialTab?: 'uebersicht' | 'raten' | 'kontoauszug' | 'dokumente';
  /** Welche Kaution des Mieters geöffnet wird (mehrere Kautionen je Mieter); ohne Angabe: Standardfall. */
  kautionId?: string;
}

/** Mieter der Kautionsauswahl (mehrere Kautionen je Mieter): nur die drei benötigten Felder. */
interface KautionAuswahlData {
  tenant: KautionModalData['tenant'];
  eintraege: KautionListenEintrag[];
}

interface ApplicantScoreModalData {
  tenant: {
    id: string;
    name: string;
    email?: string;
    bewerbung_score?: number;
    bewerbung_metadaten?: any;
    bewerbung_mail_id?: string;
  };
}

/** Mieter-Daten für die Mail-Vorlagen (Felder der Personen-Stammdaten, GH-30). */
export interface TenantMailTemplatesMieter {
  name: string;
  email?: string | null;
  anrede?: Anrede | null;
  vorname?: string | null;
  nachname?: string | null;
  telefonnummer?: string | null;
}

export interface ModalState {
  // Tenant Modal State
  isTenantModalOpen: boolean;
  tenantInitialData?: any;
  tenantModalWohnungen: any[];
  isTenantModalDirty: boolean;
  openTenantModal: (initialData?: any, wohnungen?: any[]) => void;
  closeTenantModal: (options?: CloseModalOptions) => void;
  setTenantModalDirty: (isDirty: boolean) => void;

  // House Modal State
  isHouseModalOpen: boolean;
  houseInitialData?: any;
  houseModalOnSuccess?: (data: any) => void;
  houseModalCanDelete?: boolean;
  isHouseModalDirty: boolean;
  openHouseModal: (initialData?: any, onSuccess?: (data: any) => void, canDelete?: boolean) => void;
  closeHouseModal: (options?: CloseModalOptions) => void;
  setHouseModalDirty: (isDirty: boolean) => void;

  // Finance Modal State
  isFinanceModalOpen: boolean;
  financeInitialData?: any;
  financeModalWohnungen: any[];
  financeModalOnSuccess?: (data: any) => void;
  isFinanceModalDirty: boolean;
  openFinanceModal: (initialData?: any, wohnungen?: any[], onSuccess?: (data: any) => void) => void;
  closeFinanceModal: (options?: CloseModalOptions) => void;
  setFinanceModalDirty: (isDirty: boolean) => void;

  // Wohnung Modal State
  isWohnungModalOpen: boolean;
  wohnungInitialData?: any;
  wohnungModalHaeuser: any[];
  wohnungModalOnSuccess?: (data: any) => void;
  wohnungApartmentCount?: number;
  wohnungApartmentLimit?: number | typeof Infinity;
  wohnungIsActiveSubscription?: boolean;
  isWohnungModalDirty: boolean;
  openWohnungModal: (
    initialData?: any,
    haeuser?: any[],
    onSuccess?: (data: any) => void,
    apartmentCount?: number,
    apartmentLimit?: number,
    isActiveSubscription?: boolean
  ) => void;
  closeWohnungModal: (options?: CloseModalOptions) => void;
  setWohnungModalDirty: (isDirty: boolean) => void;

  // Aufgabe Modal State
  isAufgabeModalOpen: boolean;
  aufgabeInitialData?: any;
  aufgabeModalOnSuccess?: (data: any) => void;
  isAufgabeModalDirty: boolean;
  openAufgabeModal: (initialData?: any, onSuccess?: (data: any) => void) => void;
  closeAufgabeModal: (options?: CloseModalOptions) => void;
  setAufgabeModalDirty: (isDirty: boolean) => void;

  // Tenant Payment Edit Modal State
  isTenantPaymentEditModalOpen: boolean;
  tenantPaymentEditInitialData?: {
    id: string;
    tenant: string;
    apartment: string;
    apartmentId: string;
    mieteRaw: number;
    nebenkostenRaw?: number;
    einzug?: string | null;
  };
  tenantPaymentEditModalOnSuccess?: () => void;
  isTenantPaymentEditModalDirty: boolean;
  openTenantPaymentEditModal: (initialData: {
    id: string;
    tenant: string;
    apartment: string;
    apartmentId: string;
    mieteRaw: number;
    nebenkostenRaw?: number;
    einzug?: string | null;
  }, onSuccess?: () => void) => void;
  closeTenantPaymentEditModal: (options?: CloseModalOptions) => void;
  setTenantPaymentEditModalDirty: (isDirty: boolean) => void;

  // Betriebskosten Modal State
  isBetriebskostenModalOpen: boolean;
  betriebskostenInitialData?: {
    id?: string;
    useTemplate?: 'previous' | 'default';
    haeuser_id?: string;
  } | null;
  betriebskostenModalHaeuser: any[]; // Replace 'any' with Haus[]
  betriebskostenModalOnSuccess?: () => void; // Adjust if it needs to pass data
  isBetriebskostenModalDirty: boolean;
  openBetriebskostenModal: (initialData?: any, haeuser?: any[], onSuccess?: () => void) => void;
  closeBetriebskostenModal: (options?: CloseModalOptions) => void;
  setBetriebskostenModalDirty: (isDirty: boolean) => void;

  // Wasserzähler Modal State
  isWasserzaehlerModalOpen: boolean;
  wasserzaehlerNebenkosten?: Nebenkosten;
  wasserzaehlerMieterList: Mieter[];
  wasserzaehlerExistingReadings?: Wasserzaehler[] | null;
  wasserzaehlerOptimizedData?: MeterModalData[] | null;
  wasserzaehlerOnSave?: (data: MeterReadingFormData) => Promise<{ success: boolean; message?: string }>;
  isWasserzaehlerModalDirty: boolean;
  openWasserzaehlerModal: (nebenkosten?: Nebenkosten, mieterList?: Mieter[], existingReadings?: Wasserzaehler[] | null, onSave?: (data: MeterReadingFormData) => Promise<{ success: boolean; message?: string }>) => void;
  openWasserzaehlerModalOptimized: (nebenkosten?: Nebenkosten, optimizedData?: MeterModalData[] | null, onSave?: (data: MeterReadingFormData) => Promise<{ success: boolean; message?: string }>) => void;
  closeWasserzaehlerModal: (options?: CloseModalOptions) => void;
  setWasserzaehlerModalDirty: (isDirty: boolean) => void;

  // Kaution Modal State
  isKautionModalOpen: boolean;
  kautionInitialData?: KautionModalData;
  isKautionModalDirty: boolean;
  openKautionModal: (
    tenant: KautionModalData['tenant'],
    options?: { tab?: KautionModalData['initialTab']; kautionId?: string }
  ) => void;
  closeKautionModal: (options?: CloseModalOptions) => void;
  setKautionModalDirty: (isDirty: boolean) => void;
  // Auswahl bei mehreren Kautionen eines Mieters (nur Anzeige; die Liste kommt vom Server, siehe hooks/use-kaution-oeffnen.ts)
  kautionAuswahl: KautionAuswahlData | null;
  openKautionAuswahl: (tenant: KautionModalData['tenant'], eintraege: KautionListenEintrag[]) => void;
  closeKautionAuswahl: () => void;
  // Modulrecht `kautionen: ansehen` des Nutzers. Nur UX (Menüeintrag "Kaution" im global gemounteten
  // Mieter-Bearbeiten-Dialog, der keinen Prop-Pfad von der Seite hat); der Kautionsdialog selbst bekommt
  // seine Rechte autoritativ vom Server und die Datenbank prüft erneut.
  canViewKautionen: boolean;
  setCanViewKautionen: (canView: boolean) => void;

  // Löschen mit Kautionsübersicht (Haus/Wohnung/Mieter mit gebuchter Kaution)
  isLoeschUebersichtOpen: boolean;
  loeschUebersichtConfig: LoeschUebersichtConfig | null;
  openLoeschUebersicht: (config: LoeschUebersichtConfig) => void;
  closeLoeschUebersicht: () => void;

  // Tenant Payment Overview Modal State
  isTenantPaymentOverviewModalOpen: boolean;
  tenantPaymentOverviewData?: TenantBentoItem[];
  tenantPaymentOverviewLoading: boolean;
  tenantPaymentOverviewError?: string;
  openTenantPaymentOverviewModal: () => void;
  closeTenantPaymentOverviewModal: (options?: CloseModalOptions) => void;
  setTenantPaymentOverviewLoading: (loading: boolean) => void;
  setTenantPaymentOverviewError: (error?: string) => void;
  setTenantPaymentOverviewData: (data?: TenantBentoItem[]) => void;

  // Upload Modal State
  isUploadModalOpen: boolean;
  uploadModalTargetPath?: string;
  uploadModalOnComplete?: () => void;
  uploadModalFiles?: File[];
  openUploadModal: (targetPath: string, onComplete?: () => void, files?: File[]) => void;
  closeUploadModal: () => void;

  // File Rename Modal State
  isFileRenameModalOpen: boolean;
  fileRenameData?: FileRenameData;
  openFileRenameModal: (fileData: FileRenameData) => void;
  closeFileRenameModal: () => void;

  // AI Assistant Modal State
  isAIAssistantModalOpen: boolean;
  aiAssistantModalData?: AIAssistantModalData;
  openAIAssistantModal: (data?: AIAssistantModalData) => void;
  closeAIAssistantModal: () => void;

  // Create Folder Modal State
  isCreateFolderModalOpen: boolean;
  createFolderModalData?: CreateFolderModalData;
  openCreateFolderModal: (currentPath: string, onFolderCreated: (folderName: string) => void) => void;
  closeCreateFolderModal: () => void;

  // Create File Modal State
  isCreateFileModalOpen: boolean;
  createFileModalData?: CreateFileModalData;
  openCreateFileModal: (currentPath: string, onFileCreated: (fileName: string) => void) => void;
  closeCreateFileModal: () => void;

  // Confirmation Modal State
  isConfirmationModalOpen: boolean;
  confirmationModalConfig: ConfirmationModalConfig | null;
  openConfirmationModal: (config: ConfirmationModalConfig) => void;
  closeConfirmationModal: () => void;

  // Folder Delete Confirmation Modal State
  isFolderDeleteConfirmationModalOpen: boolean;
  folderDeleteConfirmationData?: FolderDeleteConfirmationData;
  openFolderDeleteConfirmationModal: (data: FolderDeleteConfirmationData) => void;
  closeFolderDeleteConfirmationModal: () => void;

  // File Move Modal State
  isFileMoveModalOpen: boolean;
  fileMoveData?: FileMoveData;
  openFileMoveModal: (data: FileMoveData) => void;
  closeFileMoveModal: () => void;

  // Share Document Modal State
  isShareDocumentModalOpen: boolean;
  shareDocumentData?: ShareDocumentData;
  openShareDocumentModal: (data: ShareDocumentData) => void;
  closeShareDocumentModal: () => void;

  // Markdown Editor Modal State
  isMarkdownEditorModalOpen: boolean;
  markdownEditorData?: MarkdownEditorData;
  openMarkdownEditorModal: (data: MarkdownEditorData) => void;
  closeMarkdownEditorModal: () => void;

  // Templates Modal State
  isTemplatesModalOpen: boolean;
  templatesModalInitialCategory?: string;
  isTemplateEditorModalOpen: boolean;
  templateEditorData?: {
    template?: Template;
    onSave: (templateData: Partial<Template>) => void;
  };
  isTemplatesModalDirty: boolean;
  isTemplateEditorModalDirty: boolean;
  openTemplatesModal: (initialCategory?: string) => void;
  closeTemplatesModal: (options?: CloseModalOptions) => void;
  openTemplateEditorModal: (template?: Template, onSave?: (templateData: Partial<Template>) => void) => void;
  closeTemplateEditorModal: (options?: CloseModalOptions) => void;
  setTemplatesModalDirty: (isDirty: boolean) => void;
  setTemplateEditorModalDirty: (isDirty: boolean) => void;

  // Tenant Mail Templates Modal State
  isTenantMailTemplatesModalOpen: boolean;
  tenantMailTemplatesModalData?: TenantMailTemplatesMieter;
  openTenantMailTemplatesModal: (mieter: TenantMailTemplatesMieter) => void;
  closeTenantMailTemplatesModal: () => void;

  // Wasser_Zaehler Modal State
  isWasserZaehlerModalOpen: boolean;
  wasserZaehlerModalData?: WasserZaehlerModalData;
  isWasserZaehlerModalDirty: boolean;
  openWasserZaehlerModal: (wohnungId: string, wohnungName: string) => void;
  closeWasserZaehlerModal: (options?: CloseModalOptions) => void;
  setWasserZaehlerModalDirty: (isDirty: boolean) => void;

  // Ablesungen Modal State
  isAblesungenModalOpen: boolean;
  ablesungenModalData?: {
    zaehlerId: string;
    wohnungName: string;
    customId?: string;
    zaehlerTyp?: string;  // Type of meter (wasser, gas, strom, etc.)
    einheit?: string;     // Unit of measurement (m³, kWh, etc.)
  };
  isAblesungenModalDirty: boolean;
  openAblesungenModal: (zaehlerId: string, wohnungName: string, customId?: string, zaehlerTyp?: string, einheit?: string) => void;
  closeAblesungenModal: (options?: CloseModalOptions) => void;
  setAblesungenModalDirty: (isDirty: boolean) => void;

  // Zaehler Modal State (new multi-meter type modal)
  isZaehlerModalOpen: boolean;
  zaehlerModalData?: {
    wohnungId: string;
    wohnungName: string;
  };
  isZaehlerModalDirty: boolean;
  openZaehlerModal: (wohnungId: string, wohnungName: string) => void;
  closeZaehlerModal: (options?: CloseModalOptions) => void;
  setZaehlerModalDirty: (isDirty: boolean) => void;

  // Applicant Score Modal State
  isApplicantScoreModalOpen: boolean;
  applicantScoreModalData?: ApplicantScoreModalData;
  openApplicantScoreModal: (data: ApplicantScoreModalData) => void;
  closeApplicantScoreModal: () => void;

  // Mail Preview Modal State
  isMailPreviewModalOpen: boolean;
  mailPreviewId?: string;
  openMailPreviewModal: (mailId: string) => void;
  closeMailPreviewModal: () => void;

  // Operating Costs Overview Modal State
  isOperatingCostsOverviewModalOpen: boolean;
  operatingCostsOverviewData?: OptimizedNebenkosten | null;
  openOperatingCostsOverviewModal: (nebenkosten: OptimizedNebenkosten) => void;
  closeOperatingCostsOverviewModal: () => void;

  // Trash Bin Modal State
  isTrashBinModalOpen: boolean;
  openTrashBinModal: () => void;
  closeTrashBinModal: () => void;

  // Abrechnung-Versand Modal State (Nebenkostenabrechnung per Mail, GH-23).
  // Header template, open rows and per tenant choices live here, so they survive re-renders of the list.
  isAbrechnungVersandModalOpen: boolean;
  abrechnungVersandData?: AbrechnungVersandModalData;
  abrechnungVersandRows: Record<string, AbrechnungVersandRowState>;
  /** Set while an increase is active but not yet saved to the tenant's prepayment schedule */
  isAbrechnungVersandModalDirty: boolean;
  openAbrechnungVersandModal: (data: AbrechnungVersandModalData) => void;
  closeAbrechnungVersandModal: (options?: CloseModalOptions) => void;
  updateAbrechnungVersandRow: (tenantId: string, patch: Partial<AbrechnungVersandRowState>) => void;

  // Vorauszahlung-Übernahme Modal: second step of the Versand, reads the rows above
  isVorauszahlungUebernehmenModalOpen: boolean;
  openVorauszahlungUebernehmenModal: () => void;
  closeVorauszahlungUebernehmenModal: () => void;
}

const CONFIRMATION_MODAL_DEFAULTS = {
  title: "Ungespeicherte Änderungen verwerfen?",
  description: "Wenn Sie dieses Formular schließen, gehen Ihre Änderungen verloren. Möchten Sie sie wirklich verwerfen?",
  confirmText: "Verwerfen",
  cancelText: "Abbrechen",
};

const initialTenantModalState = {
  isTenantModalOpen: false,
  tenantInitialData: undefined,
  tenantModalWohnungen: [],
  isTenantModalDirty: false,
};

const initialHouseModalState = {
  isHouseModalOpen: false,
  houseInitialData: undefined,
  houseModalOnSuccess: undefined,
  houseModalCanDelete: true,
  isHouseModalDirty: false,
};

const initialFinanceModalState = {
  isFinanceModalOpen: false,
  financeInitialData: undefined,
  financeModalWohnungen: [],
  financeModalOnSuccess: undefined,
  isFinanceModalDirty: false,
};

const initialWohnungModalState = {
  isWohnungModalOpen: false,
  wohnungInitialData: undefined,
  wohnungModalHaeuser: [],
  wohnungModalOnSuccess: undefined,
  wohnungApartmentCount: undefined,
  wohnungApartmentLimit: undefined,
  wohnungIsActiveSubscription: undefined,
  isWohnungModalDirty: false,
};

const initialAufgabeModalState = {
  isAufgabeModalOpen: false,
  aufgabeInitialData: undefined,
  aufgabeModalOnSuccess: undefined,
  isAufgabeModalDirty: false,
};

const initialTenantPaymentEditModalState = {
  isTenantPaymentEditModalOpen: false,
  tenantPaymentEditInitialData: undefined,
  tenantPaymentEditModalOnSuccess: undefined,
  isTenantPaymentEditModalDirty: false,
};

const initialBetriebskostenModalState = {
  isBetriebskostenModalOpen: false,
  betriebskostenInitialData: undefined,
  betriebskostenModalHaeuser: [],
  betriebskostenModalOnSuccess: undefined,
  isBetriebskostenModalDirty: false,
};

const initialWasserzaehlerModalState = {
  isWasserzaehlerModalOpen: false,
  wasserzaehlerNebenkosten: undefined,
  wasserzaehlerMieterList: [],
  wasserzaehlerExistingReadings: undefined,
  wasserzaehlerOptimizedData: undefined,
  wasserzaehlerOnSave: undefined,
  isWasserzaehlerModalDirty: false,
};

const initialKautionModalState = {
  isKautionModalOpen: false,
  kautionInitialData: undefined,
  isKautionModalDirty: false,
};

const initialKautionAuswahlState = {
  kautionAuswahl: null as KautionAuswahlData | null,
};

const initialAbrechnungVersandModalState = {
  isAbrechnungVersandModalOpen: false,
  abrechnungVersandData: undefined,
  abrechnungVersandRows: {} as Record<string, AbrechnungVersandRowState>,
  isAbrechnungVersandModalDirty: false,
  isVorauszahlungUebernehmenModalOpen: false,
};

/** Unsaved = an active increase that has not been saved to the tenant's prepayment schedule yet */
const hasUnsavedErhoehung = (rows: Record<string, AbrechnungVersandRowState>) =>
  Object.values(rows).some(row => row.erhoehung?.aktiv && !row.uebernommen);

const initialLoeschUebersichtState = {
  isLoeschUebersichtOpen: false,
  loeschUebersichtConfig: null as LoeschUebersichtConfig | null,
};

const initialTenantPaymentOverviewModalState = {
  isTenantPaymentOverviewModalOpen: false,
  tenantPaymentOverviewData: undefined,
  tenantPaymentOverviewLoading: false,
  tenantPaymentOverviewError: undefined,
};

const initialUploadModalState = {
  isUploadModalOpen: false,
  uploadModalTargetPath: undefined,
  uploadModalOnComplete: undefined,
  uploadModalFiles: undefined,
};

const initialFileRenameModalState = {
  isFileRenameModalOpen: false,
  fileRenameData: undefined,
};

const initialAIAssistantModalState = {
  isAIAssistantModalOpen: false,
  aiAssistantModalData: undefined,
};

const initialCreateFolderModalState = {
  isCreateFolderModalOpen: false,
  createFolderModalData: undefined,
};

const initialCreateFileModalState = {
  isCreateFileModalOpen: false,
  createFileModalData: undefined,
};

const initialFolderDeleteConfirmationModalState = {
  isFolderDeleteConfirmationModalOpen: false,
  folderDeleteConfirmationData: undefined,
};

const initialFileMoveModalState = {
  isFileMoveModalOpen: false,
  fileMoveData: undefined,
};

const initialShareDocumentModalState = {
  isShareDocumentModalOpen: false,
  shareDocumentData: undefined,
};

const initialMarkdownEditorModalState = {
  isMarkdownEditorModalOpen: false,
  markdownEditorData: undefined,
};

const initialTemplatesModalState = {
  isTemplatesModalOpen: false,
  templatesModalInitialCategory: undefined,
  isTemplateEditorModalOpen: false,
  templateEditorData: undefined,
  isTemplatesModalDirty: false,
  isTemplateEditorModalDirty: false,
};

const initialTenantMailTemplatesModalState = {
  isTenantMailTemplatesModalOpen: false,
  tenantMailTemplatesModalData: undefined,
};

const initialWasserZaehlerModalState = {
  isWasserZaehlerModalOpen: false,
  wasserZaehlerModalData: undefined,
  isWasserZaehlerModalDirty: false,
};

const initialAblesungenModalState = {
  isAblesungenModalOpen: false,
  ablesungenModalData: undefined,
  isAblesungenModalDirty: false,
};

const initialZaehlerModalState = {
  isZaehlerModalOpen: false,
  zaehlerModalData: undefined,
  isZaehlerModalDirty: false,
};

const initialApplicantScoreModalState = {
  isApplicantScoreModalOpen: false,
  applicantScoreModalData: undefined,
};

const initialMailPreviewModalState = {
  isMailPreviewModalOpen: false,
  mailPreviewId: undefined,
};

const initialOperatingCostsOverviewModalState = {
  isOperatingCostsOverviewModalOpen: false,
  operatingCostsOverviewData: null,
};

const createInitialModalState = () => ({
  ...initialTenantModalState,
  ...initialHouseModalState,
  ...initialFinanceModalState,
  ...initialWohnungModalState,
  ...initialAufgabeModalState,
  ...initialTenantPaymentEditModalState,
  ...initialBetriebskostenModalState,
  ...initialWasserzaehlerModalState,
  ...initialKautionModalState,
  ...initialKautionAuswahlState,
  canViewKautionen: false, // bewusst nicht in initialKautionModalState: bleibt beim Schließen des Dialogs erhalten
  ...initialLoeschUebersichtState,
  ...initialAbrechnungVersandModalState,
  ...initialTenantPaymentOverviewModalState,
  ...initialUploadModalState,
  ...initialFileRenameModalState,
  ...initialAIAssistantModalState,
  ...initialCreateFolderModalState,
  ...initialCreateFileModalState,
  ...initialFolderDeleteConfirmationModalState,
  ...initialFileMoveModalState,
  ...initialShareDocumentModalState,
  ...initialMarkdownEditorModalState,
  ...initialTemplatesModalState,
  ...initialTenantMailTemplatesModalState,
  ...initialWasserZaehlerModalState,
  ...initialAblesungenModalState,
  ...initialZaehlerModalState,
  ...initialApplicantScoreModalState,
  ...initialMailPreviewModalState,
  ...initialOperatingCostsOverviewModalState,
  isConfirmationModalOpen: false,
  confirmationModalConfig: null,
  isTrashBinModalOpen: false,
});

type DirtyFlagKey = {
  [K in keyof ModalState]: K extends `${string}ModalDirty` ? K : never;
}[keyof ModalState];

const MODAL_ANIMATION_DURATION = 300; // ms

export const useModalStore = create<ModalState>((set, get) => {
  let confirmationModalTimeoutId: NodeJS.Timeout | null = null;



  const createCloseHandler = (
    isDirtyFlag: DirtyFlagKey,
    initialState: Partial<ModalState>,
    confirmation: Partial<typeof CONFIRMATION_MODAL_DEFAULTS> = {}
  ) => (options?: CloseModalOptions) => {
    const state = get();
    const resetModal = () => set(initialState);

    if (isDirtyFlag && state[isDirtyFlag] && !options?.force) {
      state.openConfirmationModal({
        ...CONFIRMATION_MODAL_DEFAULTS,
        ...confirmation,
        onConfirm: () => {
          resetModal();
          get().closeConfirmationModal();
        },
        onCancel: () => {
          get().closeConfirmationModal();
        }
      });
    } else {
      resetModal();
    }
  };

  return {
    ...createInitialModalState(),
    openTenantModal: (initialData, wohnungen) => set({
      isTenantModalOpen: true,
      tenantInitialData: initialData,
      tenantModalWohnungen: wohnungen || [],
      isTenantModalDirty: false, // Reset dirty state on open
    }),
    closeTenantModal: createCloseHandler('isTenantModalDirty', initialTenantModalState),
    setTenantModalDirty: (isDirty) => set({ isTenantModalDirty: isDirty }),

    // House Modal
    openHouseModal: (initialData, onSuccess, canDelete = true) => set({
      isHouseModalOpen: true,
      houseInitialData: initialData,
      houseModalOnSuccess: onSuccess,
      houseModalCanDelete: canDelete,
      isHouseModalDirty: false
    }),
    closeHouseModal: createCloseHandler('isHouseModalDirty', initialHouseModalState),
    setHouseModalDirty: (isDirty) => set({ isHouseModalDirty: isDirty }),

    // Finance Modal
    openFinanceModal: (initialData, wohnungen, onSuccess) => set({
      isFinanceModalOpen: true,
      financeInitialData: initialData,
      financeModalWohnungen: wohnungen || [],
      financeModalOnSuccess: onSuccess,
      isFinanceModalDirty: false
    }),
    closeFinanceModal: createCloseHandler('isFinanceModalDirty', initialFinanceModalState),
    setFinanceModalDirty: (isDirty) => set({ isFinanceModalDirty: isDirty }),

    // Wohnung Modal
    openWohnungModal: (
      initialData,
      haeuser,
      onSuccess,
      apartmentCount,
      apartmentLimit,
      isActiveSubscription
    ) => set({
      isWohnungModalOpen: true,
      wohnungInitialData: initialData,
      wohnungModalHaeuser: haeuser || [],
      wohnungModalOnSuccess: onSuccess,
      wohnungApartmentCount: apartmentCount,
      wohnungApartmentLimit: apartmentLimit,
      wohnungIsActiveSubscription: isActiveSubscription,
      isWohnungModalDirty: false
    }),
    closeWohnungModal: createCloseHandler('isWohnungModalDirty', initialWohnungModalState),
    setWohnungModalDirty: (isDirty) => set({ isWohnungModalDirty: isDirty }),

    // Aufgabe Modal
    openAufgabeModal: (initialData, onSuccess) => set({
      isAufgabeModalOpen: true,
      aufgabeInitialData: initialData,
      aufgabeModalOnSuccess: onSuccess,
      isAufgabeModalDirty: false
    }),
    closeAufgabeModal: createCloseHandler('isAufgabeModalDirty', initialAufgabeModalState),
    setAufgabeModalDirty: (isDirty) => set({ isAufgabeModalDirty: isDirty }),

    // Tenant Payment Edit Modal
    openTenantPaymentEditModal: (initialData, onSuccess) => set({
      isTenantPaymentEditModalOpen: true,
      tenantPaymentEditInitialData: initialData,
      tenantPaymentEditModalOnSuccess: onSuccess,
      isTenantPaymentEditModalDirty: false
    }),
    closeTenantPaymentEditModal: createCloseHandler('isTenantPaymentEditModalDirty', initialTenantPaymentEditModalState),
    setTenantPaymentEditModalDirty: (isDirty) => set({ isTenantPaymentEditModalDirty: isDirty }),

    // Betriebskosten Modal
    openBetriebskostenModal: (initialData: { id?: string; useTemplate?: 'previous' | 'default'; haeuser_id?: string } | null, haeuser, onSuccess) => set({
      isBetriebskostenModalOpen: true,
      betriebskostenInitialData: initialData,
      betriebskostenModalHaeuser: haeuser || [],
      betriebskostenModalOnSuccess: onSuccess,
      isBetriebskostenModalDirty: false
    }),
    closeBetriebskostenModal: createCloseHandler('isBetriebskostenModalDirty', initialBetriebskostenModalState),
    setBetriebskostenModalDirty: (isDirty) => set({ isBetriebskostenModalDirty: isDirty }),

    // Applicant Score Modal
    openApplicantScoreModal: (data) => set({
      isApplicantScoreModalOpen: true,
      applicantScoreModalData: data,
    }),
    closeApplicantScoreModal: () => set(initialApplicantScoreModalState),

    // Mail Preview Modal
    openMailPreviewModal: (mailId: string) => set({
      isMailPreviewModalOpen: true,
      mailPreviewId: mailId,
    }),
    closeMailPreviewModal: () => set(initialMailPreviewModalState),

    // Operating Costs Overview Modal
    openOperatingCostsOverviewModal: (nebenkosten) => set({
      isOperatingCostsOverviewModalOpen: true,
      operatingCostsOverviewData: nebenkosten,
    }),
    closeOperatingCostsOverviewModal: () => set(initialOperatingCostsOverviewModalState),




    // Wasserzähler Modal
    openWasserzaehlerModal: (nebenkosten, mieterList, existingReadings, onSave) => set({
      isWasserzaehlerModalOpen: true,
      wasserzaehlerNebenkosten: nebenkosten,
      wasserzaehlerMieterList: mieterList || [],
      wasserzaehlerExistingReadings: existingReadings,
      wasserzaehlerOptimizedData: undefined, // Clear optimized data when using legacy method
      wasserzaehlerOnSave: onSave,
      isWasserzaehlerModalDirty: false
    }),
    openWasserzaehlerModalOptimized: (nebenkosten, optimizedData, onSave) => set({
      isWasserzaehlerModalOpen: true,
      wasserzaehlerNebenkosten: nebenkosten,
      wasserzaehlerMieterList: [], // Clear legacy data when using optimized method
      wasserzaehlerExistingReadings: undefined, // Clear legacy data when using optimized method
      wasserzaehlerOptimizedData: optimizedData,
      wasserzaehlerOnSave: onSave,
      isWasserzaehlerModalDirty: false
    }),
    closeWasserzaehlerModal: createCloseHandler('isWasserzaehlerModalDirty', initialWasserzaehlerModalState),
    setWasserzaehlerModalDirty: (isDirty) => set({ isWasserzaehlerModalDirty: isDirty }),

    // Kaution Modal
    openKautionModal: (tenant, options) => set({
      isKautionModalOpen: true,
      kautionInitialData: {
        // Nur die drei benötigten Felder übernehmen (kein ganzes Tenant-Objekt samt Kompat-Kaution im Store).
        tenant: { id: tenant.id, name: tenant.name, wohnung_id: tenant.wohnung_id },
        initialTab: options?.tab,
        kautionId: options?.kautionId,
      },
      isKautionModalDirty: false
    }),
    closeKautionModal: createCloseHandler('isKautionModalDirty', initialKautionModalState),
    setKautionModalDirty: (isDirty) => set({ isKautionModalDirty: isDirty }),
    openKautionAuswahl: (tenant, eintraege) => set({
      kautionAuswahl: {
        tenant: { id: tenant.id, name: tenant.name, wohnung_id: tenant.wohnung_id },
        eintraege,
      },
    }),
    closeKautionAuswahl: () => set(initialKautionAuswahlState),
    setCanViewKautionen: (canView) => set({ canViewKautionen: canView }),

    // Abrechnung-Versand Modal
    openAbrechnungVersandModal: (data) => set({
      ...initialAbrechnungVersandModalState,
      isAbrechnungVersandModalOpen: true,
      abrechnungVersandData: data,
    }),
    closeAbrechnungVersandModal: createCloseHandler('isAbrechnungVersandModalDirty', initialAbrechnungVersandModalState, {
      title: "Erhöhungen nicht gespeichert",
      description: "Sie haben Vorauszahlungserhöhungen gesetzt, aber nicht in die Vorauszahlungen der Mieter übernommen. Trotzdem schließen?",
      confirmText: "Ohne Übernahme schließen",
      cancelText: "Zurück",
    }),
    updateAbrechnungVersandRow: (tenantId, patch) => set((state) => {
      const rows = {
        ...state.abrechnungVersandRows,
        [tenantId]: { ...state.abrechnungVersandRows[tenantId], ...patch },
      };
      return { abrechnungVersandRows: rows, isAbrechnungVersandModalDirty: hasUnsavedErhoehung(rows) };
    }),
    openVorauszahlungUebernehmenModal: () => set({ isVorauszahlungUebernehmenModalOpen: true }),
    closeVorauszahlungUebernehmenModal: () => set({ isVorauszahlungUebernehmenModalOpen: false }),

    // Löschen mit Kautionsübersicht: Der Aufrufer wartet auf `onEntscheidung`; ein zweites Öffnen verwirft die erste Anfrage (= abgebrochen).
    openLoeschUebersicht: (config) => {
      get().loeschUebersichtConfig?.onEntscheidung(false);
      set({ isLoeschUebersichtOpen: true, loeschUebersichtConfig: config });
    },
    closeLoeschUebersicht: () => set(initialLoeschUebersichtState),

    // Tenant Payment Overview Modal
    openTenantPaymentOverviewModal: () => {
      set({
        isTenantPaymentOverviewModalOpen: true,
        tenantPaymentOverviewLoading: true,
        tenantPaymentOverviewError: undefined,
        tenantPaymentOverviewData: undefined
      });
    },
    closeTenantPaymentOverviewModal: (options?: CloseModalOptions) => {
      set(initialTenantPaymentOverviewModalState);
    },
    setTenantPaymentOverviewLoading: (loading: boolean) => set({ tenantPaymentOverviewLoading: loading }),
    setTenantPaymentOverviewError: (error?: string) => set({ tenantPaymentOverviewError: error }),
    setTenantPaymentOverviewData: (data?: TenantBentoItem[]) => set({ tenantPaymentOverviewData: data }),

    // Upload Modal
    openUploadModal: (targetPath: string, onComplete?: () => void, files?: File[]) => set({
      isUploadModalOpen: true,
      uploadModalTargetPath: targetPath,
      uploadModalOnComplete: onComplete,
      uploadModalFiles: files,
    }),
    closeUploadModal: () => set(initialUploadModalState),

    // File Rename Modal
    openFileRenameModal: (fileData: FileRenameData) => set({
      isFileRenameModalOpen: true,
      fileRenameData: fileData,
    }),
    closeFileRenameModal: () => set(initialFileRenameModalState),

    // AI Assistant Modal
    openAIAssistantModal: (data?: AIAssistantModalData) => set({
      isAIAssistantModalOpen: true,
      aiAssistantModalData: data,
    }),
    closeAIAssistantModal: () => set(initialAIAssistantModalState),

    // Create Folder Modal
    openCreateFolderModal: (currentPath: string, onFolderCreated: (folderName: string) => void) => set({
      isCreateFolderModalOpen: true,
      createFolderModalData: {
        currentPath,
        onFolderCreated,
      },
    }),
    closeCreateFolderModal: () => set(initialCreateFolderModalState),

    // Create File Modal
    openCreateFileModal: (currentPath: string, onFileCreated: (fileName: string) => void) => set({
      isCreateFileModalOpen: true,
      createFileModalData: {
        currentPath,
        onFileCreated,
      },
    }),
    closeCreateFileModal: () => set(initialCreateFileModalState),

    // Confirmation Modal
    isConfirmationModalOpen: false,
    confirmationModalConfig: null,
    openConfirmationModal: (config) => {
      if (confirmationModalTimeoutId) {
        clearTimeout(confirmationModalTimeoutId);
        confirmationModalTimeoutId = null;
      }
      set({
        isConfirmationModalOpen: true,
        confirmationModalConfig: config,
      });
    },
    closeConfirmationModal: () => {
      set({ isConfirmationModalOpen: false });
      // Delay nullifying the config to allow for closing animations to complete
      confirmationModalTimeoutId = setTimeout(() => {
        set({ confirmationModalConfig: null });
        confirmationModalTimeoutId = null;
      }, MODAL_ANIMATION_DURATION);
    },

    // Folder Delete Confirmation Modal
    openFolderDeleteConfirmationModal: (data: FolderDeleteConfirmationData) => set({
      isFolderDeleteConfirmationModalOpen: true,
      folderDeleteConfirmationData: data,
    }),
    closeFolderDeleteConfirmationModal: () => set(initialFolderDeleteConfirmationModalState),

    // File Move Modal
    openFileMoveModal: (data: FileMoveData) => set({
      isFileMoveModalOpen: true,
      fileMoveData: data,
    }),
    closeFileMoveModal: () => set(initialFileMoveModalState),

    // Share Document Modal
    openShareDocumentModal: (data: ShareDocumentData) => set({
      isShareDocumentModalOpen: true,
      shareDocumentData: data,
    }),
    closeShareDocumentModal: () => set(initialShareDocumentModalState),

    // Markdown Editor Modal
    openMarkdownEditorModal: (data: MarkdownEditorData) => set({
      isMarkdownEditorModalOpen: true,
      markdownEditorData: data,
    }),
    closeMarkdownEditorModal: () => set(initialMarkdownEditorModalState),

    // Templates Modal
    openTemplatesModal: (initialCategory) => set({
      isTemplatesModalOpen: true,
      templatesModalInitialCategory: initialCategory,
      isTemplatesModalDirty: false,
    }),
    closeTemplatesModal: createCloseHandler('isTemplatesModalDirty', initialTemplatesModalState),
    setTemplatesModalDirty: (isDirty) => set({ isTemplatesModalDirty: isDirty }),

    // Template Editor Modal (nested within Templates Modal)
    openTemplateEditorModal: (template, onSave) => set({
      isTemplateEditorModalOpen: true,
      templateEditorData: {
        template,
        onSave: onSave || (() => { }),
      },
      isTemplateEditorModalDirty: false,
    }),
    closeTemplateEditorModal: createCloseHandler('isTemplateEditorModalDirty', {
      isTemplateEditorModalOpen: false,
      templateEditorData: undefined,
      isTemplateEditorModalDirty: false,
    }),
    setTemplateEditorModalDirty: (isDirty) => set({ isTemplateEditorModalDirty: isDirty }),

    // Tenant Mail Templates Modal
    openTenantMailTemplatesModal: (mieter) => set({
      isTenantMailTemplatesModalOpen: true,
      tenantMailTemplatesModalData: {
        name: mieter.name,
        email: mieter.email ?? null,
        anrede: mieter.anrede ?? null,
        vorname: mieter.vorname ?? null,
        nachname: mieter.nachname ?? null,
        telefonnummer: mieter.telefonnummer ?? null,
      },
    }),
    closeTenantMailTemplatesModal: () => set(initialTenantMailTemplatesModalState),

    // Wasser_Zaehler Modal
    openWasserZaehlerModal: async (wohnungId: string, wohnungName: string) => {
      set({
        isWasserZaehlerModalOpen: true,
        wasserZaehlerModalData: {
          wohnungId,
          wohnungName,
          existingZaehler: undefined,
        },
        isWasserZaehlerModalDirty: false,
      });

      // Fetch existing Wasserzähler for this Wohnung
      try {
        const response = await fetch(`/api/zaehler?wohnung_id=${wohnungId}`);
        if (response.ok) {
          const data = await response.json();
          set((state) => ({
            wasserZaehlerModalData: state.wasserZaehlerModalData ? {
              ...state.wasserZaehlerModalData,
              existingZaehler: data,
            } : undefined,
          }));
        }
      } catch (error) {
        console.error('Error fetching Wasserzähler:', error);
      }
    },
    closeWasserZaehlerModal: createCloseHandler('isWasserZaehlerModalDirty', initialWasserZaehlerModalState),
    setWasserZaehlerModalDirty: (isDirty) => set({ isWasserZaehlerModalDirty: isDirty }),

    // Wasser_Ablesungen Modal
    openAblesungenModal: (zaehlerId: string, wohnungName: string, customId?: string, zaehlerTyp?: string, einheit?: string) => set({
      isAblesungenModalOpen: true,
      ablesungenModalData: {
        zaehlerId,
        wohnungName,
        customId,
        zaehlerTyp,
        einheit,
      },
      isAblesungenModalDirty: false,
    }),
    closeAblesungenModal: createCloseHandler('isAblesungenModalDirty', initialAblesungenModalState),
    setAblesungenModalDirty: (isDirty) => set({ isAblesungenModalDirty: isDirty }),

    // Zaehler Modal (new multi-meter type modal)
    openZaehlerModal: (wohnungId: string, wohnungName: string) => set({
      isZaehlerModalOpen: true,
      zaehlerModalData: {
        wohnungId,
        wohnungName,
      },
      isZaehlerModalDirty: false,
    }),
    closeZaehlerModal: createCloseHandler('isZaehlerModalDirty', initialZaehlerModalState),
    setZaehlerModalDirty: (isDirty) => set({ isZaehlerModalDirty: isDirty }),

    // Trash Bin Modal
    openTrashBinModal: () => set({ isTrashBinModalOpen: true }),
    closeTrashBinModal: () => set({ isTrashBinModalOpen: false }),
  };
});