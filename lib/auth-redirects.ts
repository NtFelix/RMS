import { ROUTES } from "@/lib/constants"

const EMAIL_CONFIRMATION_FLOW = "email_confirmation"

/** Target of the link in the confirmation email. The marker lets the callback tell it from a social sign-in. */
export function getEmailConfirmationUrl(origin: string): string {
  const url = new URL("/auth/callback", origin)
  url.searchParams.set("origin", origin)
  url.searchParams.set("flow", EMAIL_CONFIRMATION_FLOW)
  return url.toString()
}

export function isEmailConfirmation(callbackParams: URLSearchParams): boolean {
  return callbackParams.get("flow") === EMAIL_CONFIRMATION_FLOW
}

export function getSafeAuthRedirect(param: string | null | undefined, origin: string): string {
  if (!param) return ROUTES.HOME

  try {
    const url = new URL(param, origin)
    if (url.origin !== origin) return ROUTES.HOME
    return url.pathname + url.search + url.hash
  } catch {
    return ROUTES.HOME
  }
}

export function appendSafeAuthRedirect(callbackUrl: URL, redirect: string | null | undefined): void {
  const safeRedirect = getSafeAuthRedirect(redirect, callbackUrl.origin)
  if (safeRedirect !== ROUTES.HOME) {
    callbackUrl.searchParams.set("redirect", safeRedirect)
  }
}
