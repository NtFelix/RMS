"use client";

import { useState, useEffect, useRef } from "react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { CustomCombobox, ComboboxOption } from "@/components/ui/custom-combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { FinanceFileUpload } from "@/components/finance/finance-file-upload";
import { TagInput } from "@/components/ui/tag-input";
import { useModalStore } from "@/hooks/use-modal-store";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CustomDropdown, CustomDropdownItem, CustomDropdownSeparator } from "@/components/ui/custom-dropdown";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteFinanceAction } from "@/app/finanzen-actions";
import { PropertyHeader } from "@/components/ui/property-header";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { Coins, Calendar, Building2, Tag, TrendingUpDown, FileText, Paperclip, MoreHorizontal, Trash2, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

interface Finanz {
  id: string;
  wohnung_id?: string | null;
  name: string;
  datum?: string | null;
  betrag: number;
  ist_einnahmen: boolean;
  notiz?: string | null;
  dokument_id?: string | null;
  tags?: string[] | null;
  Wohnungen?: {
    name: string;
  };
}

interface FinanceEditModalProps {
  serverAction: (id: string | null, payload: Omit<Finanz, "id" | "Wohnungen">) => Promise<{ success: boolean; error?: any; data?: any }>;
}

function TopBar({
  financeInitialData,
  onDeleteRequest,
}: {
  financeInitialData: any;
  onDeleteRequest: () => void;
}) {
  if (!financeInitialData) return null;

  return (
    <div className="absolute top-0 left-0 right-0 h-14 flex items-center justify-end px-4 z-10 pointer-events-none">
      <CustomDropdown
        trigger={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-lg opacity-50 hover:opacity-100 hover:bg-hover-bg pointer-events-auto cursor-pointer h-8 w-8 active:scale-[0.995]"
          >
            <MoreHorizontal className="h-5 w-5" />
            <span className="sr-only">Aktionen</span>
          </Button>
        }
        align="end"
      >
        <CustomDropdownItem onClick={onDeleteRequest} className="text-red-600 focus:text-red-600">
          <Trash2 className="h-4 w-4 mr-2" />
          <span>Löschen</span>
        </CustomDropdownItem>
      </CustomDropdown>
    </div>
  );
}

interface FinanceFormFieldsProps {
  financeInitialData: Finanz | null;
  formData: {
    wohnung_id: string;
    name: string;
    datum: string;
    betrag: string;
    ist_einnahmen: boolean;
    notiz: string;
    dokument_id: string | null;
    tags: string[];
  };
  isSubmitting: boolean;
  isLoadingWohnungen: boolean;
  apartmentOptions: ComboboxOption[];
  handleChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  handleDateChange: (date: Date | undefined) => void;
  handleComboboxChange: (value: string | null) => void;
  handleSelectChange: (value: string) => void;
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  setFinanceModalDirty: (dirty: boolean) => void;
  setDocumentWasChanged: React.Dispatch<React.SetStateAction<boolean>>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  initResize: (e: React.MouseEvent) => void;
  handleTextareaResizeKeyDown: (e: React.KeyboardEvent) => void;
}

function FinanceFormFields({
  financeInitialData,
  formData,
  isSubmitting,
  isLoadingWohnungen,
  apartmentOptions,
  handleChange,
  handleDateChange,
  handleComboboxChange,
  handleSelectChange,
  setFormData,
  setFinanceModalDirty,
  setDocumentWasChanged,
  textareaRef,
  initResize,
  handleTextareaResizeKeyDown,
}: FinanceFormFieldsProps) {
  return (
    <div className="max-w-[90%] mx-auto pt-10 sm:pt-14 pb-6 px-4 sm:px-8 space-y-4 sm:space-y-8">
      <div className="space-y-2 sm:space-y-3">
        <div className="text-primary/80">
          <Coins className="h-8 w-8 sm:h-10 sm:w-10" />
        </div>
        <div className="space-y-1">
          <SheetTitle className="sr-only">
            {financeInitialData ? "Transaktion bearbeiten" : "Transaktion hinzufügen"}
          </SheetTitle>
          <label htmlFor="name" className="sr-only">Bezeichnung</label>
          <input
            type="text"
            id="name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder={financeInitialData ? "Unbenannte Transaktion" : "Transaktion hinzufügen"}
            disabled={isSubmitting}
            aria-label={financeInitialData ? "Name der Transaktion" : "Name der neuen Transaktion"}
            className="text-2xl sm:text-4xl font-bold tracking-tight w-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 p-0 text-foreground placeholder:opacity-30 placeholder:text-muted-foreground/50 cursor-text"
          />
          <SheetDescription className="text-sm sm:text-base text-muted-foreground/80">
            {financeInitialData
              ? "Bearbeiten Sie die Details dieser Transaktion."
              : "Fügen Sie eine neue Einnahme oder Ausgabe hinzu."}
          </SheetDescription>
        </div>
      </div>

      <div className="space-y-3 sm:space-y-6">
        <div className="sm:space-y-4 sm:pt-3 sm:border-t sm:border-border/40">
          <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-muted-foreground/50 uppercase tracking-widest">
            Details
          </div>

          <div className="sm:grid sm:gap-4 space-y-2 sm:space-y-0">
            <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-1 sm:space-y-0">
              <PropertyHeader
                icon={Coins}
                label="Betrag (€)"
                htmlFor="betrag"
                infoText="Geben Sie den Betrag der Transaktion in Euro ein."
              />
              <NumberInput
                id="betrag"
                name="betrag"
                step="0.01"
                value={formData.betrag}
                onChange={handleChange}
                required
                disabled={isSubmitting}
                className="bg-transparent border-none shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 hover:bg-muted/10 focus:bg-muted/20 px-2 py-1 -mx-2 rounded-lg transition-colors h-auto text-sm focus-visible:scale-100 hover:border-transparent focus:border-transparent"
              />
            </div>

            <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-1 sm:space-y-0">
              <PropertyHeader
                icon={Calendar}
                label="Datum"
                htmlFor="datum"
                infoText="Buchungs- oder Zahlungsdatum. Wird für Monats- und Jahresauswertungen sowie Cashflow-Berechnungen verwendet."
              />
              <DatePicker
                id="datum"
                value={formData.datum}
                onChange={handleDateChange}
                placeholder="TT.MM.JJJJ"
                disabled={isSubmitting}
              />
            </div>

            <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-1 sm:space-y-0">
              <PropertyHeader
                icon={Building2}
                label="Wohnung"
                htmlFor="wohnung_id"
                infoText="Ordnen Sie die Transaktion optional einer Wohnung zu, um die Auswertung pro Objekt zu erleichtern."
              />
              <CustomCombobox
                id="wohnung_id"
                width="w-full"
                options={apartmentOptions}
                value={formData.wohnung_id}
                onChange={handleComboboxChange}
                placeholder={isLoadingWohnungen ? "Lädt..." : "Wohnung auswählen"}
                searchPlaceholder="Wohnung suchen..."
                emptyText="Keine Wohnung gefunden."
                disabled={isLoadingWohnungen || isSubmitting}
              />
            </div>

            <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-1 sm:space-y-0">
              <PropertyHeader
                icon={TrendingUpDown}
                label="Typ"
                htmlFor="ist_einnahmen"
                infoText="Wählen Sie aus, ob es sich um Einnahmen oder Ausgaben handelt."
              />
              <Select
                name="ist_einnahmen"
                value={formData.ist_einnahmen ? "Einnahmen" : "Ausgaben"}
                onValueChange={handleSelectChange}
                disabled={isSubmitting}
              >
                <SelectTrigger id="ist_einnahmen" className="w-full">
                  <SelectValue placeholder="Typ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Einnahmen">Einnahmen</SelectItem>
                  <SelectItem value="Ausgaben">Ausgaben</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-1 sm:space-y-0">
              <PropertyHeader
                icon={Tag}
                label="Tags"
                htmlFor="tags"
                infoText="Optionale Tags zur Kategorisierung, um die spätere Filterung und Auswertung zu erleichtern."
              />
              <TagInput
                value={formData.tags}
                onChange={(tags) => {
                  setFormData({ ...formData, tags });
                  setFinanceModalDirty(true);
                }}
                disabled={isSubmitting}
                placeholder="Tags auswählen (optional)..."
              />
            </div>
          </div>
        </div>

        <div className="sm:space-y-4 sm:pt-3 sm:border-t sm:border-border/40">
          <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-muted-foreground/50 uppercase tracking-widest">
            Zusatzinfos
          </div>

          <div className="sm:grid sm:gap-4 space-y-2 sm:space-y-0 min-w-0">
            <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-1 sm:space-y-0">
              <PropertyHeader
                icon={FileText}
                label="Notiz"
                htmlFor="notiz"
                infoText="Fügen Sie optionale interne Notizen hinzu (z.B. Rechnungsnummern, Leistungsbeschreibungen)."
              />
              <div className="relative">
                <Textarea
                  ref={textareaRef}
                  id="notiz"
                  name="notiz"
                  value={formData.notiz || ""}
                  onChange={handleChange}
                  placeholder="Interne Notizen..."
                  disabled={isSubmitting}
                  className="bg-transparent border-none shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 hover:bg-muted/10 focus:bg-muted/20 px-2 py-1 -mx-2 rounded-lg transition-colors text-sm focus-visible:scale-100 resize-none min-h-[80px] pr-8"
                />
                <div
                  role="separator"
                  tabIndex={0}
                  aria-orientation="horizontal"
                  aria-label="Textfeldgröße anpassen"
                  className="absolute bottom-2 right-2 cursor-ns-resize p-1 rounded-md hover:bg-muted transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
                  onMouseDown={initResize}
                  onKeyDown={handleTextareaResizeKeyDown}
                >
                  <GripVertical className="size-4 text-foreground/70" />
                </div>
              </div>
            </div>

            <div className="space-y-2 min-w-0">
              <PropertyHeader
                icon={Paperclip}
                label="Dokument"
                htmlFor="dokument"
                infoText="Laden Sie Rechnungen oder Belege hoch. Die Datei wird im Rechnungsordner organisiert."
              />
              <div className="w-full pt-1 min-w-0">
                <FinanceFileUpload
                  dokumentId={formData.dokument_id}
                  wohnungId={formData.wohnung_id || null}
                  financeId={financeInitialData?.id || null}
                  onDocumentChange={(dokumentId) => {
                    setFormData({ ...formData, dokument_id: dokumentId });
                    if (!financeInitialData?.id) {
                      setFinanceModalDirty(true);
                    } else {
                      setDocumentWasChanged(true);
                    }
                  }}
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DeleteFinanceDialog({
  open,
  onOpenChange,
  financeName,
  isDeleting,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  financeName: string;
  isDeleting: boolean;
  onDelete: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Transaktion löschen?</AlertDialogTitle>
          <AlertDialogDescription>
            Möchten Sie diese Transaktion &ldquo;{financeName}&rdquo; wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Abbrechen</AlertDialogCancel>
          <AlertDialogAction onClick={(e) => { e.preventDefault(); onDelete(); }} disabled={isDeleting} className="bg-red-600 hover:bg-red-700">
            {isDeleting ? "Löschen..." : "Löschen"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const STORAGE_KEY = "finance-modal-width";
const DEFAULT_WIDTH = 600;
const MIN_WIDTH = 360;

function getStoredWidth(): number {
  if (typeof window === "undefined") return DEFAULT_WIDTH;
  try {
    const savedWidth = localStorage.getItem(STORAGE_KEY);
    if (savedWidth) {
      const parsed = parseInt(savedWidth, 10);
      if (!isNaN(parsed) && parsed >= MIN_WIDTH) return parsed;
    }
  } catch {
    // Ignore restricted localStorage access (e.g. Safari private mode)
  }
  return DEFAULT_WIDTH;
}

function setStoredWidth(width: number): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Ignore restricted localStorage access
  }
}

export function FinanceEditModal(props: FinanceEditModalProps) {
  const { serverAction } = props;

  const {
    isFinanceModalOpen,
    closeFinanceModal,
    financeInitialData,
    financeModalWohnungen,
    financeModalOnSuccess,
    isFinanceModalDirty,
    setFinanceModalDirty,
  } = useModalStore();

  const [formData, setFormData] = useState(() => ({
    wohnung_id: financeInitialData?.wohnung_id || "",
    name: financeInitialData?.name || "",
    datum: financeInitialData?.datum
      ? format(parseISO(financeInitialData.datum), "yyyy-MM-dd")
      : "",
    betrag: financeInitialData?.betrag?.toString() || "",
    ist_einnahmen: financeInitialData?.ist_einnahmen || false,
    notiz: financeInitialData?.notiz || "",
    dokument_id: financeInitialData?.dokument_id || null,
    tags: financeInitialData?.tags || [],
  }));

  const [isLoadingWohnungen, setIsLoadingWohnungen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const isPending = isSubmitting || isDeleting;
  const [documentWasChanged, setDocumentWasChanged] = useState(false);

  const [width, setWidth] = useState<number>(getStoredWidth);
  const [isResizing, setIsResizing] = useState(false);
  const widthRef = useRef(width);

  useEffect(() => {
    widthRef.current = width;
  }, [width]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragInfoRef = useRef({ startY: 0, startHeight: 0 });
  const textareaCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      textareaCleanupRef.current?.();
    };
  }, []);

  const MIN_HEIGHT_PX = 80;
  const MAX_HEIGHT_PX = 150;

  const initResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const textarea = textareaRef.current;
    if (!textarea) return;

    dragInfoRef.current = {
      startY: e.clientY,
      startHeight: textarea.offsetHeight,
    };

    const { startY, startHeight } = dragInfoRef.current;
    const textareaEl = textarea;

    const doDrag = (moveEvent: MouseEvent) => {
      let newHeight = startHeight + moveEvent.clientY - startY;
      newHeight = Math.max(MIN_HEIGHT_PX, newHeight);
      newHeight = Math.min(MAX_HEIGHT_PX, newHeight);
      textareaEl.style.height = `${newHeight}px`;
    };

    const stopDrag = () => {
      document.removeEventListener("mousemove", doDrag);
      document.removeEventListener("mouseup", stopDrag);
      textareaCleanupRef.current = null;
    };

    textareaCleanupRef.current = stopDrag;
    document.addEventListener("mousemove", doDrag);
    document.addEventListener("mouseup", stopDrag);
  };

  const handleTextareaResizeKeyDown = (e: React.KeyboardEvent) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const currentHeight = textarea.offsetHeight;
      textarea.style.height = `${Math.min(MAX_HEIGHT_PX, currentHeight + 10)}px`;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const currentHeight = textarea.offsetHeight;
      textarea.style.height = `${Math.max(MIN_HEIGHT_PX, currentHeight - 10)}px`;
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const handleResetWidth = () => {
        setWidth(DEFAULT_WIDTH);
        setStoredWidth(DEFAULT_WIDTH);
      };
      window.addEventListener("reset-finance-modal-width", handleResetWidth);
      return () => {
        window.removeEventListener("reset-finance-modal-width", handleResetWidth);
      };
    }
  }, []);

  const startResizing = (mouseDownEvent: React.MouseEvent) => {
    mouseDownEvent.preventDefault();
    setIsResizing(true);
  };

  useEffect(() => {
    if (!isResizing) return;

    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";

    const handleMouseMove = (mouseMoveEvent: MouseEvent) => {
      const newWidth = window.innerWidth - mouseMoveEvent.clientX;
      const minWidth = MIN_WIDTH;
      const maxWidth = window.innerWidth * 0.9;
      setWidth(Math.max(minWidth, Math.min(newWidth, maxWidth)));
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      const finalWidth = widthRef.current;
      if (typeof finalWidth === "number" && !isNaN(finalWidth) && finalWidth >= MIN_WIDTH) {
        setStoredWidth(finalWidth);
      }
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  const apartmentOptions: ComboboxOption[] = (financeModalWohnungen || []).map(w => ({ value: w.id, label: w.name }));

  useEffect(() => {
    if (isFinanceModalOpen) {
      setFormData({
        wohnung_id: financeInitialData?.wohnung_id || "",
        name: financeInitialData?.name || "",
        datum: financeInitialData?.datum ? format(parseISO(financeInitialData.datum), "yyyy-MM-dd") : "",
        betrag: financeInitialData?.betrag?.toString() || "",
        ist_einnahmen: financeInitialData?.ist_einnahmen || false,
        notiz: financeInitialData?.notiz || "",
        dokument_id: financeInitialData?.dokument_id || null,
        tags: financeInitialData?.tags || [],
      });
      setFinanceModalDirty(false);
      setDocumentWasChanged(false);
    }
  }, [financeInitialData, isFinanceModalOpen, setFinanceModalDirty]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setFinanceModalDirty(true);
  };

  const handleDateChange = (date: Date | undefined) => {
    const formattedDate = date ? format(date, "yyyy-MM-dd") : "";
    setFormData({ ...formData, datum: formattedDate });
    setFinanceModalDirty(true);
  };

  const handleComboboxChange = (value: string | null) => {
    setFormData({ ...formData, wohnung_id: value || "" });
    setFinanceModalDirty(true);
  };

  const handleSelectChange = (value: string) => {
    setFormData({ ...formData, ist_einnahmen: value === "Einnahmen" });
    setFinanceModalDirty(true);
  };

  const handleClose = (force = false) => {
    if (force) {
      if (documentWasChanged && financeInitialData?.id && financeModalOnSuccess) {
        financeModalOnSuccess({ ...financeInitialData, dokument_id: formData.dokument_id });
      }
      closeFinanceModal({ force: true });
    } else {
      if (!isFinanceModalDirty && documentWasChanged && financeInitialData?.id && financeModalOnSuccess) {
        financeModalOnSuccess({ ...financeInitialData, dokument_id: formData.dokument_id });
      }
      closeFinanceModal();
    }
  };

  const attemptClose = () => {
    handleClose();
  };

  const handleCancelClick = () => {
    handleClose(true);
  };

  const handleDelete = async () => {
    if (!financeInitialData || isPending) return;
    try {
      setIsDeleting(true);
      const result = await deleteFinanceAction(financeInitialData.id);

      if (result.success) {
        toast({
          title: "Erfolg",
          description: `Die Transaktion "${financeInitialData.name}" wurde erfolgreich gelöscht.`,
          variant: "success",
        });
        setFinanceModalDirty(false);
        closeFinanceModal();
        if (financeModalOnSuccess) {
          financeModalOnSuccess({ deleted: true, id: financeInitialData.id });
        }
      } else {
        toast({
          title: "Fehler",
          description: result.error?.message || "Die Transaktion konnte nicht gelöscht werden.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Unerwarteter Fehler beim Löschen der Transaktion:", error);
      toast({
        title: "Systemfehler",
        description: "Ein unerwarteter Fehler ist aufgetreten. Bitte versuchen Sie es später erneut.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;

    if (!formData.name || !formData.betrag) {
      toast({ title: "Fehler", description: "Name und Betrag sind erforderlich.", variant: "destructive" });
      return;
    }

    const parsedBetrag = parseFloat(formData.betrag);
    if (!Number.isFinite(parsedBetrag)) {
      toast({ title: "Fehler", description: "Bitte geben Sie einen gültigen Betrag ein.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);

    const payload = {
      name: formData.name,
      betrag: Math.round(parsedBetrag * 100) / 100,
      ist_einnahmen: formData.ist_einnahmen,
      wohnung_id: formData.wohnung_id || null,
      datum: formData.datum || null,
      notiz: formData.notiz || null,
      dokument_id: formData.dokument_id || null,
      tags: formData.tags.length > 0 ? formData.tags : null,
    };

    try {
      const result = await serverAction(financeInitialData?.id || null, payload);

      if (result.success) {
        toast({
          title: financeInitialData ? "Finanzeintrag aktualisiert" : "Finanzeintrag erstellt",
          description: `Der Finanzeintrag "${payload.name}" wurde erfolgreich ${financeInitialData ? "aktualisiert" : "erstellt"}.`,
          variant: "success",
        });

        setFinanceModalDirty(false);
        if (financeModalOnSuccess) {
          const successData = result.data || { ...payload, id: financeInitialData?.id || result.data?.id || '' };
          financeModalOnSuccess(successData);
        }

        closeFinanceModal();
      } else {
        throw new Error(result.error?.message || "Ein unbekannter Fehler ist aufgetreten.");
      }
    } catch (error) {
      toast({
        title: "Fehler",
        description: error instanceof Error ? error.message : "Ein unbekannter Fehler ist aufgetreten.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isFinanceModalOpen) {
    return null;
  }

  return (
    <Sheet open={isFinanceModalOpen} onOpenChange={(open) => !open && attemptClose()}>
      <SheetContent
        id="finance-form-container"
        className="w-full sm:w-[var(--sheet-width)] sm:max-w-none flex flex-col h-full p-0 gap-0"
        style={{
          "--sheet-width": `${width}px`,
          transition: isResizing ? "none" : undefined
        } as React.CSSProperties}
        isDirty={isFinanceModalDirty}
        onAttemptClose={attemptClose}
      >
        <ResizeHandle
          isResizing={isResizing}
          setWidth={setWidth}
          onMouseDown={startResizing}
          width={width}
          minWidth={MIN_WIDTH}
          onCommit={setStoredWidth}
        />

        <TopBar
          financeInitialData={financeInitialData}
          onDeleteRequest={() => setDeleteDialogOpen(true)}
        />

        <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <ScrollArea className="flex-1">
            <FinanceFormFields
              financeInitialData={financeInitialData}
              formData={formData}
              isSubmitting={isSubmitting}
              isLoadingWohnungen={isLoadingWohnungen}
              apartmentOptions={apartmentOptions}
              handleChange={handleChange}
              handleDateChange={handleDateChange}
              handleComboboxChange={handleComboboxChange}
              handleSelectChange={handleSelectChange}
              setFormData={setFormData}
              setFinanceModalDirty={setFinanceModalDirty}
              setDocumentWasChanged={setDocumentWasChanged}
              textareaRef={textareaRef}
              initResize={initResize}
              handleTextareaResizeKeyDown={handleTextareaResizeKeyDown}
            />
          </ScrollArea>

          <SheetFooter className="px-4 pb-8 pt-2 sm:p-8 sm:pb-14 sm:pt-4">
            <div className="max-w-[90%] mx-auto w-full flex gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={handleCancelClick}
                disabled={isSubmitting}
                className="flex-1 rounded-xl h-11 text-muted-foreground hover:text-foreground hover:scale-[1.005] active:scale-[0.995] hover:shadow-none"
              >
                Abbrechen
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || isLoadingWohnungen}
                className="flex-1 rounded-xl h-11 shadow-sm font-semibold hover:scale-[1.005] active:scale-[0.995] hover:shadow-sm"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" style={{ animationDuration: "600ms" }} viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Wird gespeichert...
                  </span>
                ) : (
                  financeInitialData ? "Änderungen speichern" : "Transaktion anlegen"
                )}
              </Button>
            </div>
          </SheetFooter>
        </form>

        <DeleteFinanceDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          financeName={financeInitialData?.name || formData.name}
          isDeleting={isDeleting}
          onDelete={handleDelete}
        />
      </SheetContent>
    </Sheet>
  );
}
