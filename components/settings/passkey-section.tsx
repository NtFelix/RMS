"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Fingerprint, KeyRound, Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SettingsCard, SettingsSection } from "@/components/settings/shared"
import { useToast } from "@/hooks/use-toast"
import { getPasskeyErrorMessage, getPasskeyErrorType, isPasskeyCancelled } from "@/lib/passkey-errors"
import {
  trackPasskeyDeleted,
  trackPasskeyRegisterFailed,
  trackPasskeyRegisterStarted,
  trackPasskeyRegisterSuccess,
} from "@/lib/posthog-auth-events"
import { createClient } from "@/utils/supabase/client"

type Passkey = {
  id: string
  friendly_name?: string
  created_at: string
  last_used_at?: string
}

/** Server limit, see https://supabase.com/docs/guides/auth/passkeys#manage-passkeys */
const MAX_NAME_LENGTH = 120

const FALLBACK_NAME = "Passkey ohne Namen"

const passkeyName = (passkey: Passkey) => passkey.friendly_name || FALLBACK_NAME

const formatDate = (dateString: string) =>
  new Date(dateString).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Berlin",
  })

const PasskeySection = () => {
  const supabase = createClient()
  const { toast } = useToast()
  const [passkeys, setPasskeys] = useState<Passkey[]>([])
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading")
  // One change at a time. The ref also catches a second click before React has re-rendered the disabled buttons.
  const [busy, setBusy] = useState<"register" | "rename" | "delete" | null>(null)
  const busyRef = useRef(false)
  const [renameTarget, setRenameTarget] = useState<Passkey | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<Passkey | null>(null)

  const fetchPasskeys = useCallback(async () => {
    try {
      const { data, error } = await createClient().auth.passkey.list()
      if (error) throw error
      setPasskeys(data ?? [])
      setListState("ready")
    } catch {
      setListState("error")
    }
  }, [])

  useEffect(() => {
    void fetchPasskeys()
  }, [fetchPasskeys])

  const run = async (action: NonNullable<typeof busy>, change: () => Promise<void>, onError?: (error: unknown) => void) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(action)
    try {
      await change()
    } catch (error) {
      onError?.(error)
      toast(
        isPasskeyCancelled(error)
          ? { title: "Abgebrochen", description: getPasskeyErrorMessage(error) }
          : { title: "Fehler", description: getPasskeyErrorMessage(error), variant: "destructive" }
      )
    } finally {
      busyRef.current = false
      setBusy(null)
    }
    // Also after a failure: the passkey may have been changed or deleted in another tab.
    await fetchPasskeys()
  }

  const handleRegister = () => {
    return run(
      "register",
      async () => {
        trackPasskeyRegisterStarted()
        const { error } = await supabase.auth.registerPasskey()
        if (error) throw error
        trackPasskeyRegisterSuccess()
        toast({ title: "Erfolg", description: "Passkey erfolgreich registriert.", variant: "success" })
      },
      (error) => trackPasskeyRegisterFailed(getPasskeyErrorType(error))
    )
  }

  const handleRename = (event: React.FormEvent) => {
    event.preventDefault()
    const friendlyName = renameValue.trim()
    if (!renameTarget || !friendlyName) return
    return run("rename", async () => {
      const { error } = await supabase.auth.passkey.update({ passkeyId: renameTarget.id, friendlyName })
      if (error) throw error
      setRenameTarget(null)
      toast({ title: "Erfolg", description: "Passkey umbenannt.", variant: "success" })
    })
  }

  const handleDelete = (passkey: Passkey) => {
    return run("delete", async () => {
      const { error } = await supabase.auth.passkey.delete({ passkeyId: passkey.id })
      if (error) throw error
      trackPasskeyDeleted()
      toast({ title: "Erfolg", description: "Passkey gelöscht.", variant: "success" })
    })
  }

  return (
    <SettingsSection
      title="Passkeys"
      description="Verwalten Sie Ihre Passkeys für eine schnelle und sichere Anmeldung ohne Passwort."
    >
      <SettingsCard>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Fingerprint className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              {listState === "ready" && (
                <span className="text-sm font-medium text-muted-foreground">
                  {passkeys.length} Passkey{passkeys.length !== 1 ? "s" : ""} registriert
                </span>
              )}
            </div>
            <Button onClick={handleRegister} disabled={busy !== null} size="sm">
              {busy === "register" ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
              )}
              Passkey hinzufügen
            </Button>
          </div>

          {listState === "loading" && (
            <div className="flex justify-center py-8" role="status" aria-label="Passkeys werden geladen">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
            </div>
          )}

          {listState === "error" && (
            <div className="flex flex-col items-center gap-3 py-4" role="alert">
              <p className="text-sm text-muted-foreground text-center">Ihre Passkeys konnten nicht geladen werden.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setListState("loading")
                  void fetchPasskeys()
                }}
              >
                Erneut versuchen
              </Button>
            </div>
          )}

          {listState === "ready" && passkeys.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">
              Sie haben noch keine Passkeys registriert. Fügen Sie einen Passkey hinzu, um sich ohne Passwort anzumelden.
            </p>
          )}

          {listState === "ready" && passkeys.length > 0 && (
            <ul className="space-y-2">
              {passkeys.map((passkey) => (
                <li
                  key={passkey.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-background border border-border"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <KeyRound className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{passkeyName(passkey)}</p>
                      <p className="text-xs text-muted-foreground">
                        Registriert am {formatDate(passkey.created_at)}
                        {passkey.last_used_at && ` · Zuletzt genutzt am ${formatDate(passkey.last_used_at)}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center shrink-0 ml-2 md:gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-11 w-11 p-0 md:h-8 md:w-8"
                      aria-label={`${passkeyName(passkey)} umbenennen`}
                      disabled={busy !== null}
                      onClick={() => {
                        setRenameValue(passkey.friendly_name ?? "")
                        setRenameTarget(passkey)
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-11 w-11 p-0 md:h-8 md:w-8 text-destructive hover:text-destructive"
                      aria-label={`${passkeyName(passkey)} löschen`}
                      disabled={busy !== null}
                      onClick={() => setDeleteTarget(passkey)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SettingsCard>

      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent size="sm">
          <form onSubmit={handleRename} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Passkey umbenennen</DialogTitle>
              <DialogDescription>Geben Sie einen neuen Namen für diesen Passkey ein.</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="passkey-name">Name</Label>
              <Input
                id="passkey-name"
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                maxLength={MAX_NAME_LENGTH}
                placeholder="z. B. Mein Laptop"
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy !== null || !renameValue.trim()}>
                {busy === "rename" && <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />}
                Speichern
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Passkey löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Mit „{deleteTarget && passkeyName(deleteTarget)}“ können Sie sich danach nicht mehr anmelden. Entfernen Sie
              den Passkey zusätzlich auf Ihrem Gerät oder in Ihrem Passwort-Manager, dort bleibt er sonst gespeichert.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  )
}

export default PasskeySection
