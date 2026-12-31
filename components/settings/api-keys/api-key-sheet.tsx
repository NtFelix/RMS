"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CalendarClock, KeyRound, Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationAlertDialog } from "@/components/ui/confirmation-alert-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { PropertyHeader } from "@/components/ui/property-header";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetTitle } from "@/components/ui/sheet";
import { HouseScopeSection, type HouseItem } from "./house-scope-section";
import { PermissionMatrix } from "./permission-matrix";
import {
  EXPIRY_OPTIONS,
  capHouseScope,
  capPermissions,
  describeDiff,
  getAdditions,
  getUnavailable,
  hasAnyPermission,
  hasDiff,
  isActionAllowed,
  normalizeHouseScope,
  normalizePermissions,
  resolveExpiry,
  type ApprovalLimit,
  type ExpiryOption,
  type HouseScope,
  type PermissionLimit,
  type PermissionMap,
} from "./permissions";
import { formatDateDeterministic, formatUserName, type ApiKeyItem } from "./types";

export interface ApiKeyDraft {
  name: string;
  environment: "live" | "test";
  expiresAt: string | null;
  permissions: PermissionMap;
  houses: HouseScope;
}

interface ApiKeySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houses: HouseItem[];
  /** Ausstehender Antrag, der geprüft wird. Ohne Antrag wird ein neuer Schlüssel angelegt. */
  request?: ApiKeyItem | null;
  /** Prüfen: Rechte des Antragstellers, bis zu denen ergänzt werden darf. Ohne Angabe lässt sich nur einschränken. */
  approvalLimit?: ApprovalLimit | null;
  /** Prüfen: Die Rechte des Antragstellers ließen sich nicht laden. */
  approvalLimitFailed?: boolean;
  /** Anlegen: eigene Rechte als Obergrenze. */
  ownPermissions: PermissionLimit;
  /** Anlegen: eigener Haus-Zugriff als Obergrenze. */
  ownHouseIds: HouseScope;
  canApprove: boolean;
  /** Liefert `true`, wenn das Sheet schließen soll. Fehler meldet der Aufrufer. */
  onSubmit: (draft: ApiKeyDraft) => Promise<boolean>;
}

const SECTION_LABEL_CLASS = "text-xs font-bold text-muted-foreground/50 uppercase tracking-widest";
const ROW_CLASS = "space-y-1 sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 sm:space-y-0";

/**
 * Sheet zum Anlegen, Beantragen und Prüfen. Der Formularzustand lebt in `ApiKeyForm`, das erst mit dem Öffnen
 * eingehängt wird. Er startet so immer mit den Werten des gewählten Antrags. (Vorher hing die Befüllung an
 * `onOpenChange(true)`, das Radix bei von außen gesetztem `open` nie aufruft: Anträge erschienen ohne Rechte.)
 */
export function ApiKeySheet({ open, onOpenChange, ...formProps }: ApiKeySheetProps) {
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const close = () => {
    setDirty(false);
    setDiscardOpen(false);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent
        className="flex h-full w-full flex-col gap-0 p-0 sm:w-[640px] sm:max-w-none"
        isDirty={dirty}
        onAttemptClose={() => setDiscardOpen(true)}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          nameRef.current?.focus();
        }}
      >
        <ApiKeyForm
          key={formProps.request?.id ?? "neu"}
          {...formProps}
          nameRef={nameRef}
          onDirty={() => setDirty(true)}
          onClose={close}
        />
        <ConfirmationAlertDialog
          isOpen={discardOpen}
          onOpenChange={setDiscardOpen}
          onConfirm={close}
          title="Eingaben verwerfen?"
          description="Ihre Angaben sind noch nicht gespeichert."
          confirmButtonText="Verwerfen"
          cancelButtonText="Weiter bearbeiten"
          confirmButtonVariant="destructive"
        />
      </SheetContent>
    </Sheet>
  );
}

interface ApiKeyFormProps extends Omit<ApiKeySheetProps, "open" | "onOpenChange"> {
  nameRef: React.RefObject<HTMLInputElement | null>;
  onDirty: () => void;
  onClose: () => void;
}

function getInitialPermissions(request: ApiKeyItem | null | undefined, limit: PermissionLimit): PermissionMap {
  if (request) return capPermissions(normalizePermissions(request.angefragte_berechtigungen), limit);
  // Vorauswahl nur aus Rechten, die der Nutzer selbst hat, sonst lehnt die Datenbank den Antrag ab.
  return Object.fromEntries(
    ["haeuser", "wohnungen"].filter((m) => isActionAllowed(limit, m, "ansehen")).map((m) => [m, { ansehen: true }])
  );
}

function ApiKeyForm({
  request,
  approvalLimit,
  approvalLimitFailed = false,
  houses,
  ownPermissions,
  ownHouseIds,
  canApprove,
  onSubmit,
  nameRef,
  onDirty,
  onClose,
}: ApiKeyFormProps) {
  // Beim Prüfen begrenzen die Rechte des Antragstellers die Auswahl. Sind sie nicht bekannt oder darf der Nutzer nicht
  // ergänzen, ist es der Antrag selbst. Anträge ohne Rechteangabe geben keine Grenze vor.
  const [permissionLimit] = useState<PermissionLimit>(() => {
    if (!request) return ownPermissions;
    if (approvalLimit) return approvalLimit.permissions;
    return request.angefragte_berechtigungen ? normalizePermissions(request.angefragte_berechtigungen) : null;
  });
  const [houseLimit] = useState<HouseScope>(() => {
    if (!request) return ownHouseIds;
    return approvalLimit ? approvalLimit.houses : normalizeHouseScope(request.angefragte_berechtigungen);
  });

  const [name, setName] = useState(request?.name ?? "");
  const [environment, setEnvironment] = useState<"live" | "test">(request?.environment ?? "live");
  const [expiry, setExpiry] = useState<ExpiryOption>("365");
  const [customDate, setCustomDate] = useState<Date | undefined>(undefined);
  const [permissions, setPermissions] = useState<PermissionMap>(() => getInitialPermissions(request, permissionLimit));
  const [houseScope, setHouseScope] = useState<HouseScope>(() =>
    request ? capHouseScope(normalizeHouseScope(request.angefragte_berechtigungen), houseLimit) : houseLimit
  );
  const [submitting, setSubmitting] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const unavailable = request && approvalLimit ? getUnavailable(request.angefragte_berechtigungen, approvalLimit) : null;
  const additions = request ? getAdditions(permissions, houseScope, request.angefragte_berechtigungen) : null;
  const expiresAt = resolveExpiry(expiry, customDate);
  const errors = {
    name: !name.trim() ? "Bitte geben Sie einen Namen ein." : null,
    expiry:
      request || expiresAt === null
        ? null
        : expiresAt === undefined
          ? "Bitte wählen Sie ein Datum."
          : expiresAt.getTime() <= Date.now()
            ? "Das Datum muss in der Zukunft liegen."
            : null,
    permissions: !hasAnyPermission(permissions) ? "Wählen Sie mindestens ein Recht aus." : null,
    houses: houseScope?.length === 0 ? "Wählen Sie mindestens ein Haus aus." : null,
  };

  const change = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    onDirty();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (Object.values(errors).some(Boolean)) {
      const form = e.currentTarget;
      flushSync(() => setShowErrors(true));
      // Die Schaltfläche ist immer sichtbar, die Meldung dazu womöglich nicht.
      if (errors.name) nameRef.current?.focus();
      else form.querySelector('[role="alert"]')?.scrollIntoView({ block: "center" });
      return;
    }
    setSubmitting(true);
    const done = await onSubmit({
      name: name.trim(),
      environment,
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      permissions,
      houses: houseScope,
    });
    setSubmitting(false);
    if (done) onClose();
  };

  const title = request ? "Antrag prüfen" : canApprove ? "API-Schlüssel erstellen" : "API-Schlüssel beantragen";
  const submitLabel = request ? "Genehmigen" : canApprove ? "Schlüssel erstellen" : "Antrag senden";

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
      {/* Auf dem Handy beginnt der Scrollbereich unter dem Schließen-Knopf, sonst läge dieser über den Rechten.
          `block!`: Das `display: table` von Radix wüchse mit der Rechte-Tabelle über den Bildschirm hinaus. */}
      <ScrollArea className="mt-14 flex-1 sm:mt-0 [&>[data-radix-scroll-area-viewport]>div]:block!">
        <div className="mx-auto space-y-6 px-4 pb-6 sm:max-w-[90%] sm:px-8 sm:pt-14">
          <div className="space-y-3">
            <KeyRound className="h-8 w-8 text-primary/80 sm:h-10 sm:w-10" />
            <div className="space-y-1">
              <SheetTitle className="sr-only">{title}</SheetTitle>
              {request ? (
                <p className="text-2xl font-bold tracking-tight sm:text-4xl">{request.name}</p>
              ) : (
                <input
                  ref={nameRef}
                  value={name}
                  onChange={(e) => change(setName)(e.target.value)}
                  placeholder="Name, z. B. Buchhaltung"
                  aria-label="Name des Schlüssels"
                  aria-invalid={showErrors && !!errors.name}
                  maxLength={100}
                  disabled={submitting}
                  className="w-full border-none bg-transparent p-0 text-2xl font-bold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/50 focus:outline-none focus:ring-0 sm:text-4xl"
                />
              )}
              <SheetDescription className="text-sm text-muted-foreground/80 sm:text-base">
                {request
                  ? `Beantragt von ${formatUserName(request.ersteller_first_name, request.ersteller_last_name, request.ersteller_email)}. ${
                      approvalLimit
                        ? "Sie können Rechte entziehen oder ergänzen, höchstens bis zu den Rechten des Antragstellers."
                        : approvalLimitFailed
                          ? "Die Rechte des Antragstellers konnten nicht geladen werden. Sie können daher nur Rechte entziehen. Zum Ergänzen öffnen Sie den Antrag erneut."
                          : "Sie können Rechte entziehen, aber keine ergänzen."
                    }`
                  : canApprove
                    ? "Der Schlüssel ist sofort aktiv und wird einmalig angezeigt."
                    : "Ihr Antrag geht an die Administratoren Ihrer Organisation."}
              </SheetDescription>
              {showErrors && <FieldError message={errors.name} />}
            </div>
          </div>

          <section className="space-y-3 border-t border-border/40 pt-4">
            <h3 className={SECTION_LABEL_CLASS}>Rechte</h3>
            {unavailable && hasDiff(unavailable) && (
              <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
                <span className="font-medium">Beantragt, aber nicht möglich:</span> {describeDiff(unavailable, houses)}. Der
                Antragsteller hat selbst keinen Zugriff darauf.
              </p>
            )}
            <PermissionMatrix
              permissions={permissions}
              onChange={change(setPermissions)}
              limit={permissionLimit}
              added={additions?.permissions}
              disabled={submitting}
            />
            {showErrors && <FieldError message={errors.permissions} />}
          </section>

          <section className="space-y-3 border-t border-border/40 pt-4">
            <h3 className={SECTION_LABEL_CLASS}>Häuser</h3>
            <HouseScopeSection
              scope={houseScope}
              onChange={change(setHouseScope)}
              houses={houses}
              limit={houseLimit}
              disabled={submitting}
            />
            {showErrors && <FieldError message={errors.houses} />}
          </section>

          <section className="space-y-4 border-t border-border/40 pt-4">
            <h3 className={SECTION_LABEL_CLASS}>Details</h3>
            {request ? (
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <span className="flex items-center gap-2">
                  <CalendarClock className="size-4 text-muted-foreground" />
                  {request.expires_at ? `Gültig bis ${formatDateDeterministic(request.expires_at)}` : "Unbegrenzt gültig"}
                </span>
                <span className="flex items-center gap-2">
                  <Tag className="size-4 text-muted-foreground" />
                  {request.environment === "test" ? "Test" : "Live"}
                </span>
              </div>
            ) : (
              <>
                <div className={ROW_CLASS}>
                  <PropertyHeader
                    icon={CalendarClock}
                    label="Gültigkeit"
                    htmlFor="api-key-expiry"
                    infoText="Nach Ablauf werden Anfragen mit diesem Schlüssel abgewiesen. Eine begrenzte Laufzeit verringert den Schaden, falls ein Schlüssel abhandenkommt."
                  />
                  <div className="flex items-center gap-3">
                    <Select value={expiry} onValueChange={(v) => change(setExpiry)(v as ExpiryOption)} disabled={submitting}>
                      <SelectTrigger id="api-key-expiry" className="w-44 shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPIRY_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {expiry === "custom" ? (
                      <DatePicker value={customDate} onChange={change(setCustomDate)} placeholder="TT.MM.JJJJ" closeOnSelect />
                    ) : (
                      expiresAt && (
                        <span className="text-sm text-muted-foreground">bis {formatDateDeterministic(expiresAt.toISOString())}</span>
                      )
                    )}
                  </div>
                </div>
                {showErrors && <FieldError message={errors.expiry} />}
                <div className={ROW_CLASS}>
                  <PropertyHeader
                    icon={Tag}
                    label="Kennung"
                    htmlFor="api-key-environment"
                    infoText="Steht im Präfix des Schlüssels (mie_live_ oder mie_test_), damit Sie Schlüssel auseinanderhalten können."
                  />
                  <Select
                    value={environment}
                    onValueChange={(v) => change(setEnvironment)(v as "live" | "test")}
                    disabled={submitting}
                  >
                    <SelectTrigger id="api-key-environment" className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="live">Live</SelectItem>
                      <SelectItem value="test">Test</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {environment === "test" && (
                  <p className="text-sm text-amber-700 dark:text-amber-400">
                    „Test“ ist nur eine Kennzeichnung. Auch dieser Schlüssel greift auf Ihre echten Daten zu.
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </ScrollArea>

      <SheetFooter className="border-t border-border/40 px-4 py-4 sm:px-8 sm:py-6">
        <div className="mx-auto w-full space-y-3 sm:max-w-[90%]">
          {/* Steht neben der Schaltfläche, damit niemand unbemerkt mehr freigibt als beantragt. */}
          {additions && hasDiff(additions) && (
            <p role="status" className="max-h-20 overflow-y-auto text-sm text-amber-700 dark:text-amber-400">
              <span className="font-medium">Zusätzlich zum Antrag:</span> {describeDiff(additions, houses)}
            </p>
          )}
          <div className="flex gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={submitting}
              className="h-11 flex-1 text-muted-foreground hover:shadow-none"
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={submitting} className="h-11 flex-1 font-semibold">
              {submitting && <Loader2 className="animate-spin" />}
              {submitLabel}
            </Button>
          </div>
        </div>
      </SheetFooter>
    </form>
  );
}

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
