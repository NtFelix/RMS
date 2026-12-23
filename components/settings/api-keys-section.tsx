"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Key, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ConfirmationAlertDialog } from "@/components/ui/confirmation-alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { SettingsCard, SettingsSection } from "@/components/settings/shared";
import { ApiKeyCard } from "./api-keys/api-key-card";
import { ApiKeyRequestCard } from "./api-keys/api-key-request-card";
import { ApiKeySecretDialog, type RevealedSecret } from "./api-keys/api-key-secret-dialog";
import { ApiKeySheet, type ApiKeyDraft } from "./api-keys/api-key-sheet";
import ApiKeyUsageSection from "./api-keys/api-key-usage-section";
import type { HouseItem } from "./api-keys/house-scope-section";
import {
  getAdditions,
  hasAdditions,
  normalizeHouseScope,
  normalizePermissions,
  parseApprovalLimit,
  type ApprovalLimit,
  type HouseScope,
  type PermissionLimit,
  type PermissionMap,
} from "./api-keys/permissions";
import { formatUserName, type ApiKeyItem } from "./api-keys/types";

const API_URL = "/api/einstellungen/api-keys";

export interface ApiKeysSectionProps {
  currentUserId: string | null;
  canRequest: boolean;
  canApprove: boolean;
  /** Eigene Rechte als Obergrenze für neue Schlüssel, `null` = alle. */
  ownPermissions: PermissionLimit;
  houses: HouseItem[];
  /** Eigener Haus-Zugriff als Obergrenze für neue Schlüssel, `null` = alle. */
  ownHouseIds: HouseScope;
}

async function callApi(url: string, method: "GET" | "POST" | "DELETE", body?: unknown) {
  const res = await fetch(url, {
    method,
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || "Die Aktion konnte nicht ausgeführt werden.");
  return json;
}

type Confirmation = { action: "widerrufen" | "loeschen"; key: ApiKeyItem };

export default function ApiKeysSection({
  currentUserId,
  canRequest,
  canApprove,
  ownPermissions,
  houses,
  ownHouseIds,
}: ApiKeysSectionProps) {
  const { toast } = useToast();
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  // Bleibt beim Schließen stehen, damit das Sheet während der Animation nicht den Inhalt wechselt.
  const [sheetRequest, setSheetRequest] = useState<ApiKeyItem | null>(null);
  const [approvalLimit, setApprovalLimit] = useState<ApprovalLimit | null>(null);
  const [secret, setSecret] = useState<RevealedSecret | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const showError = useCallback(
    (title: string, err: unknown) =>
      toast({
        title,
        description: err instanceof Error ? err.message : "Bitte versuchen Sie es erneut.",
        variant: "destructive",
      }),
    [toast]
  );

  const fetchKeys = useCallback(async () => {
    try {
      const data = await callApi(API_URL, "GET");
      setKeys(Array.isArray(data) ? data : []);
    } catch (err) {
      showError("API-Schlüssel konnten nicht geladen werden", err);
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  const openSheet = (request: ApiKeyItem | null, limit: ApprovalLimit | null = null) => {
    setSheetRequest(request);
    setApprovalLimit(limit);
    setSheetOpen(true);
  };

  const reviewRequest = async (key: ApiKeyItem) => {
    setBusyId(key.id);
    try {
      openSheet(key, parseApprovalLimit(await callApi(`${API_URL}/${key.id}/freigabe-grenze`, "GET")));
    } catch {
      // Ohne die Rechte des Antragstellers bleibt der Antrag die Obergrenze. Prüfen und Einschränken gehen weiterhin.
      openSheet(key);
    } finally {
      setBusyId(null);
    }
  };

  const createKey = async (draft: ApiKeyDraft): Promise<boolean> => {
    try {
      const result = await callApi(API_URL, "POST", {
        name: draft.name,
        environment: draft.environment,
        expires_at: draft.expiresAt,
        angefragte_berechtigungen: { module: draft.permissions, haeuser: draft.houses },
        ...(canApprove && { direkt_freigeben: true }),
      });
      if (result?.plaintext) {
        setSecret({ plaintext: result.plaintext, keyName: draft.name, recipient: null });
      } else if (canApprove) {
        toast({
          title: "Schlüssel noch nicht aktiv",
          description: `Der Antrag wurde angelegt, die Freigabe ist fehlgeschlagen${result?.error ? `: ${result.error}` : "."}`,
          variant: "destructive",
        });
      } else {
        toast({ title: "Antrag gesendet", description: `„${draft.name}“ wartet auf Freigabe.`, variant: "success" });
      }
      fetchKeys();
      return true;
    } catch (err) {
      showError(canApprove ? "Schlüssel konnte nicht erstellt werden" : "Antrag konnte nicht gesendet werden", err);
      return false;
    }
  };

  const approveKey = async (key: ApiKeyItem, permissions: PermissionMap, scope: HouseScope): Promise<boolean> => {
    setBusyId(key.id);
    try {
      const result = await callApi(`${API_URL}/${key.id}/genehmigen`, "POST", {
        berechtigungen: { module: permissions, haeuser: scope },
        environment: key.environment,
        ...(hasAdditions(getAdditions(permissions, scope, key.angefragte_berechtigungen)) && { erweitern: true }),
      });
      setSecret({
        plaintext: result.plaintext,
        keyName: key.name,
        recipient:
          key.erstellt_von === currentUserId
            ? null
            : formatUserName(key.ersteller_first_name, key.ersteller_last_name, key.ersteller_email),
      });
      fetchKeys();
      return true;
    } catch (err) {
      showError("Antrag konnte nicht genehmigt werden", err);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const runAction = async (key: ApiKeyItem, path: string, method: "POST" | "DELETE", title: string) => {
    setBusyId(key.id);
    try {
      await callApi(`${API_URL}/${key.id}${path}`, method);
      toast({ title, description: `„${key.name}“`, variant: "success" });
      await fetchKeys();
    } catch (err) {
      showError("Aktion fehlgeschlagen", err);
    } finally {
      setBusyId(null);
    }
  };

  const confirm = () => {
    if (!confirmation) return;
    const { action, key } = confirmation;
    setConfirmation(null);
    if (action === "widerrufen") runAction(key, "/widerrufen", "POST", "Schlüssel widerrufen");
    else runAction(key, "", "DELETE", "Schlüssel gelöscht");
  };

  const pending = keys.filter((k) => k.status === "ausstehend");
  const current = keys.filter((k) => k.status === "aktiv" || k.status === "pausiert");
  const former = keys.filter((k) => k.status === "abgelehnt" || k.status === "widerrufen");

  const renderKey = (k: ApiKeyItem) => (
    <ApiKeyCard
      key={k.id}
      apiKey={k}
      houses={houses}
      showCreator={canApprove}
      canRevoke={canApprove}
      busy={busyId === k.id}
      onPause={(key) => runAction(key, "/pausieren", "POST", "Schlüssel pausiert")}
      onResume={(key) => runAction(key, "/fortsetzen", "POST", "Schlüssel wieder aktiv")}
      onRevoke={(key) => setConfirmation({ action: "widerrufen", key })}
      onDelete={(key) => setConfirmation({ action: "loeschen", key })}
    />
  );

  const createButton = canRequest && (
    <Button onClick={() => openSheet(null)} className="shrink-0">
      <Plus />
      {canApprove ? "Schlüssel erstellen" : "Schlüssel beantragen"}
    </Button>
  );

  return (
    <div className="space-y-6">
      {pending.length > 0 && (
        <SettingsSection
          title={`${canApprove ? "Offene Anträge" : "Ihre Anträge"} (${pending.length})`}
          description={canApprove ? "Genehmigen gibt den Schlüssel genau mit den gezeigten Rechten frei." : undefined}
        >
          <SettingsCard className="divide-y divide-border/40">
            {pending.map((k) => (
              <ApiKeyRequestCard
                key={k.id}
                apiKey={k}
                houses={houses}
                canApprove={canApprove}
                busy={busyId === k.id}
                onApprove={(key) =>
                  approveKey(
                    key,
                    normalizePermissions(key.angefragte_berechtigungen),
                    normalizeHouseScope(key.angefragte_berechtigungen)
                  )
                }
                onReview={reviewRequest}
                onReject={(key) => runAction(key, "/ablehnen", "POST", "Antrag abgelehnt")}
                onWithdraw={(key) => runAction(key, "", "DELETE", "Antrag zurückgezogen")}
              />
            ))}
          </SettingsCard>
        </SettingsSection>
      )}

      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <SettingsSection
            title="API-Schlüssel"
            description="Zugriff für andere Programme auf die Daten dieser Organisation über die Mietevo API."
          >
            {null}
          </SettingsSection>
          {current.length > 0 && createButton}
        </div>

        <SettingsCard className="divide-y divide-border/40">
          {loading ? (
            <div className="space-y-3" aria-busy="true" aria-label="API-Schlüssel werden geladen">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-6 w-64" />
            </div>
          ) : current.length === 0 ? (
            <div className="space-y-3 py-6 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border/50 bg-muted/60 text-muted-foreground">
                <Key className="size-6" />
              </div>
              <div className="mx-auto max-w-md space-y-1">
                <h4 className="text-sm font-semibold">Keine aktiven Schlüssel</h4>
                {!canRequest && (
                  <p className="text-xs text-muted-foreground">
                    Sie dürfen keine Schlüssel beantragen. Wenden Sie sich an einen Administrator Ihrer Organisation.
                  </p>
                )}
              </div>
              {createButton}
            </div>
          ) : (
            current.map(renderKey)
          )}
        </SettingsCard>

        {former.length > 0 && (
          <Collapsible>
            <CollapsibleTrigger className="group flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
              Frühere Schlüssel ({former.length})
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3">
              <SettingsCard className="divide-y divide-border/40">{former.map(renderKey)}</SettingsCard>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>

      <ApiKeyUsageSection />

      <ApiKeySheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        houses={houses}
        request={sheetRequest}
        approvalLimit={approvalLimit}
        ownPermissions={ownPermissions}
        ownHouseIds={ownHouseIds}
        canApprove={canApprove}
        onSubmit={(draft) => (sheetRequest ? approveKey(sheetRequest, draft.permissions, draft.houses) : createKey(draft))}
      />

      <ApiKeySecretDialog secret={secret} onClose={() => setSecret(null)} />

      <ConfirmationAlertDialog
        isOpen={confirmation !== null}
        onOpenChange={(open) => !open && setConfirmation(null)}
        onConfirm={confirm}
        title={confirmation?.action === "widerrufen" ? "Schlüssel endgültig widerrufen?" : "Schlüssel löschen?"}
        description={
          confirmation?.action === "widerrufen"
            ? `Programme mit dem Schlüssel „${confirmation.key.name}“ verlieren sofort den Zugriff. Das lässt sich nicht rückgängig machen.`
            : `„${confirmation?.key.name ?? ""}“ wird aus der Liste entfernt.`
        }
        confirmButtonText={confirmation?.action === "widerrufen" ? "Widerrufen" : "Löschen"}
        confirmButtonVariant="destructive"
      />
    </div>
  );
}
