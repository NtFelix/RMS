"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { EinmalcodeFeld, MIN_CODE_LAENGE } from "@/components/ui/einmalcode-feld"
import { KONTO_LOESCHFRIST_TAGE } from "@/lib/constants"
import { AlertCircle, Trash2 } from "lucide-react"

type DeleteAccountOtpModalProps = {
    isOpen: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: (otp: string) => Promise<void>
    isDeleting: boolean
    codeAbgelehnt: boolean
}

export function DeleteAccountOtpModal({
    isOpen,
    onOpenChange,
    onConfirm,
    isDeleting,
    codeAbgelehnt
}: DeleteAccountOtpModalProps) {
    const [otp, setOtp] = useState("")

    const handleConfirm = async () => {
        await onConfirm(otp)
        setOtp("")
    }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !isDeleting && onOpenChange(open)}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <div className="mx-auto w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
                        <Trash2 className="h-6 w-6 text-destructive" />
                    </div>
                    <DialogTitle className="text-center text-xl">Kontolöschung bestätigen</DialogTitle>
                    <DialogDescription className="text-center text-muted-foreground">
                        Zur Bestätigung wurde ein Sicherheitscode an Ihre E-Mail-Adresse gesendet.
                        Bitte geben Sie diesen Code ein, um die Löschung zu starten.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-6 flex flex-col items-center justify-center space-y-6">
                    <div className="w-full">
                        <EinmalcodeFeld code={otp} codeAbgelehnt={codeAbgelehnt} isPending={isDeleting} onCodeChange={setOtp} onConfirm={handleConfirm} />
                    </div>

                    <div className="w-full flex items-start gap-3 p-4 rounded-xl bg-destructive/5 border border-destructive/10 text-destructive text-sm leading-relaxed">
                        <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                        <p>
                            <strong>Achtung:</strong> Ihr Zugang wird sofort gesperrt und Ihr Abo beendet. Nach {KONTO_LOESCHFRIST_TAGE} Tagen werden Ihre Daten endgültig gelöscht.
                        </p>
                    </div>
                </div>

                <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0 sm:justify-between pt-2">
                    <Button
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                        disabled={isDeleting}
                        className="w-full sm:w-auto hover:bg-muted"
                    >
                        Abbrechen
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={handleConfirm}
                        disabled={otp.length < MIN_CODE_LAENGE || isDeleting}
                        className="w-full sm:w-auto shadow-lg shadow-destructive/20 font-semibold"
                    >
                        {isDeleting ? (
                            <span className="flex items-center gap-2">
                                <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                Löschen...
                            </span>
                        ) : (
                            "Code bestätigen & Konto löschen"
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
