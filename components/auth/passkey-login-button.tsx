import { Fingerprint, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface PasskeyLoginButtonProps {
  pending: boolean
  disabled?: boolean
  onClick: () => void
  className?: string
}

export function PasskeyLoginButton({ pending, disabled, onClick, className }: PasskeyLoginButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("w-full font-medium border-border hover:bg-muted/50 transition-colors", className)}
      onClick={onClick}
      disabled={disabled || pending}
      aria-busy={pending}
    >
      {pending ? (
        <Loader2 className="h-5 w-5 mr-2 animate-spin" aria-hidden="true" />
      ) : (
        <Fingerprint className="h-5 w-5 mr-2" aria-hidden="true" />
      )}
      Mit Passkey anmelden
    </Button>
  )
}
