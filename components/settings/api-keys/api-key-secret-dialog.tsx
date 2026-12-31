"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

export interface RevealedSecret {
  plaintext: string;
  keyName: string;
  /** Gesetzt, wenn der Schlüssel für eine andere Person bestimmt ist. */
  recipient: string | null;
  /** Gewünschte Rechte, die die Datenbank nicht erteilt hat, weil sie dem Antragsteller fehlen. */
  withheld?: string | null;
}

interface ApiKeySecretDialogProps {
  secret: RevealedSecret | null;
  onClose: () => void;
}

export function ApiKeySecretDialog({ secret, onClose }: ApiKeySecretDialogProps) {
  return (
    <Dialog open={secret !== null} onOpenChange={(open) => !open && onClose()}>
      {/* Der Schlüssel ist danach nicht mehr abrufbar: Klick daneben und Escape schließen den Dialog nicht. */}
      <DialogContent
        size="md"
        hideCloseButton
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {secret && <SecretContent secret={secret} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function SecretContent({ secret, onClose }: { secret: RevealedSecret; onClose: () => void }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret.plaintext);
      setCopied(true);
    } catch {
      toast({
        title: "Kopieren nicht möglich",
        description: "Bitte markieren Sie den Schlüssel und kopieren Sie ihn von Hand.",
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Schlüssel jetzt kopieren</DialogTitle>
        <DialogDescription>
          „{secret.keyName}“ ist aktiv. Der Schlüssel wird nur dieses eine Mal angezeigt.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <Input
          readOnly
          aria-label="API-Schlüssel"
          value={secret.plaintext}
          onFocus={(e) => e.target.select()}
          onCopy={() => setCopied(true)}
          // ph-no-capture: Der Klartext darf nicht in Analyse-Aufzeichnungen landen.
          className="ph-no-capture font-mono text-base md:text-xs"
        />
        {secret.withheld && (
          <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
            <span className="font-medium">Nicht freigegeben:</span> {secret.withheld}. Der Antragsteller hat selbst keinen Zugriff
            darauf.
          </p>
        )}
        {secret.recipient && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Dieser Schlüssel ist für {secret.recipient}. Geben Sie ihn über einen Passwort-Manager weiter, nicht per E-Mail
            oder Chat.
          </p>
        )}
      </div>

      <DialogFooter>
        {copied ? (
          <Button onClick={onClose}>
            <Check />
            Kopiert, schließen
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} className="text-muted-foreground">
              Ohne Kopieren schließen
            </Button>
            <Button onClick={copy}>
              <Copy />
              Kopieren
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  );
}
