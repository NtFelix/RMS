import { DEFAULT_ERROR_MESSAGE, getAuthErrorMessage } from "@/lib/auth-error-handler"
import type { AuthErrorType } from "@/lib/posthog-auth-events"

/**
 * Error codes that supabase-js itself assigns when the browser part of the ceremony fails (WebAuthnErrorCode).
 * The server codes from https://supabase.com/docs/guides/auth/passkeys#error-codes live in auth-error-handler.ts.
 */
const CLIENT_CODE_MESSAGES: Record<string, string> = {
    ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: "Auf diesem Gerät oder in diesem Passwort-Manager ist bereits ein Passkey für Ihr Konto gespeichert.",
    ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT: "Ihr Gerät oder Sicherheitsschlüssel unterstützt keine Passkeys.",
    ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT: "Ihr Gerät oder Sicherheitsschlüssel unterstützt keine Passkeys.",
    ERROR_AUTHENTICATOR_NO_SUPPORTED_PUBKEYCREDPARAMS_ALG: "Ihr Gerät oder Sicherheitsschlüssel unterstützt keine Passkeys.",
    ERROR_AUTHENTICATOR_GENERAL_ERROR: "Ihr Gerät konnte den Passkey nicht verarbeiten. Bitte versuchen Sie es erneut.",
    ERROR_INVALID_DOMAIN: "Passkeys sind unter dieser Internetadresse nicht verfügbar.",
    ERROR_INVALID_RP_ID: "Passkeys sind unter dieser Internetadresse nicht verfügbar.",
}

const CANCELLED_MESSAGE = "Der Passkey-Vorgang wurde abgebrochen oder ist abgelaufen."

type ErrorFields = { name?: string; code?: string; message: string }

function readError(error: unknown): ErrorFields {
    if (typeof error !== "object" || error === null) return { message: "" }
    const { name, code, message } = error as Partial<Record<keyof ErrorFields, unknown>>
    return {
        name: typeof name === "string" ? name : undefined,
        code: typeof code === "string" ? code : undefined,
        message: typeof message === "string" ? message : "",
    }
}

/**
 * True if the user closed the prompt or let it time out. Browsers report both as NotAllowedError, each with its own
 * message text, so the check uses the name (supabase-js passes it through), never the message.
 */
export function isPasskeyCancelled(error: unknown): boolean {
    const { name, code } = readError(error)
    return name === "NotAllowedError" || name === "AbortError" || code === "ERROR_CEREMONY_ABORTED"
}

export function getPasskeyErrorType(error: unknown): AuthErrorType {
    return isPasskeyCancelled(error) ? "passkey_cancelled" : "passkey_error"
}

/** German message for every failure of a passkey call. Never returns the raw English text of browser or server. */
export function getPasskeyErrorMessage(error: unknown): string {
    if (isPasskeyCancelled(error)) return CANCELLED_MESSAGE

    const { code, message } = readError(error)
    if (code && Object.hasOwn(CLIENT_CODE_MESSAGES, code)) return CLIENT_CODE_MESSAGES[code]
    // Both have no code of their own: the server reports SSO users as validation_failed, the SDK a missing WebAuthn API as unknown.
    if (message.includes("SSO users cannot register passkeys")) {
        return "Konten mit Single Sign-On (SSO) können keine Passkeys verwenden."
    }
    if (message.includes("does not support WebAuthn")) return "Ihr Browser unterstützt keine Passkeys."

    const translated = getAuthErrorMessage({ code, message })
    return translated === message ? DEFAULT_ERROR_MESSAGE : translated
}
