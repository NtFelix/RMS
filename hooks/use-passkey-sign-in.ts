"use client"

import { useRef, useState } from "react"
import posthog from "posthog-js"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { POSTHOG_FEATURE_FLAGS } from "@/lib/constants"
import { getPasskeyErrorMessage, getPasskeyErrorType } from "@/lib/passkey-errors"
import { trackPasskeyLoginFailed, trackPasskeyLoginStarted, trackPasskeyLoginSuccess } from "@/lib/posthog-auth-events"
import { syncSupportIdentity } from "@/lib/posthog-support"
import { createClient } from "@/utils/supabase/client"

interface UsePasskeySignInOptions {
  onStart: () => void
  onSuccess: () => void
  onError: (message: string) => void
}

/**
 * Passkey login for the login page and the auth modal, behind the feature flag `auth-passkey`.
 * The flag only controls the UI. Whether passkeys work at all is decided by the Supabase Auth settings.
 *
 * Every call fetches a fresh challenge, so clicking again is the retry for an expired one. There is no automatic
 * retry, because Safari only opens the passkey prompt right after a click.
 */
export function usePasskeySignIn({ onStart, onSuccess, onError }: UsePasskeySignInOptions) {
  const enabled = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.AUTH_PASSKEY) === true
  const [pending, setPending] = useState(false)
  const runningRef = useRef(false)

  const signIn = async () => {
    // The ref also catches a second click before React has re-rendered the disabled button.
    if (runningRef.current) return
    runningRef.current = true
    setPending(true)
    onStart()
    trackPasskeyLoginStarted()

    try {
      const { data, error } = await createClient().auth.signInWithPasskey()
      if (error) throw error

      if (data?.user) {
        // GDPR: Only identify and track if user has consented
        if (posthog.has_opted_in_capturing?.()) {
          posthog.identify(data.user.id, {
            email: data.user.email,
            name: data.user.user_metadata?.name || '',
            last_sign_in: data.user.last_sign_in_at,
            user_type: 'authenticated',
            is_anonymous: false,
          })
        }
        await syncSupportIdentity(posthog, data.user.id)
      }
      trackPasskeyLoginSuccess()
      onSuccess()
    } catch (error) {
      trackPasskeyLoginFailed(getPasskeyErrorType(error))
      onError(getPasskeyErrorMessage(error))
    } finally {
      runningRef.current = false
      setPending(false)
    }
  }

  return { enabled, pending, signIn }
}
