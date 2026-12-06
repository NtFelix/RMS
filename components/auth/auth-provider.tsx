"use client"

import type React from "react"

import { createContext, useContext, useEffect, useRef, useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/utils/supabase/client"
import type { User } from "@supabase/supabase-js"
import posthog from "posthog-js"
import { resetSupportIdentity } from "@/lib/posthog-support"
import { useSupportStore } from "@/hooks/use-support-store"

type AuthContextType = {
  user: User | null
  isLoading: boolean
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
})

export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<AuthContextType>({
    user: null,
    isLoading: true,
  })
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  // Zuletzt bekannter Nutzer: SIGNED_IN feuert laut Supabase-Doku auch bei jeder Rückkehr in den Tab
  // (visibilitychange -> _recoverAndRefresh) und bei Events anderer Tabs, nicht nur bei einem neuen Login.
  const currentUserId = useRef<string | null>(null)

  useEffect(() => {
    // Ein Auth-Event, das vor der Antwort von getUser() eintrifft, ist neuer als diese Antwort: sonst würde ein
    // verspätetes getUser() nach Abmelden/Nutzerwechsel wieder den alten Nutzer (und dessen ID im Ref) setzen.
    let getUserSuperseded = false

    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (getUserSuperseded) return
      currentUserId.current = user?.id ?? null
      setAuthState({ user, isLoading: false })
    }

    getUser()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        getUserSuperseded = true
        setAuthState({ user: session.user, isLoading: false })
        // Server-Komponenten nur neu laden, wenn sich der angemeldete Nutzer wirklich geändert hat
        if (currentUserId.current !== session.user.id) {
          currentUserId.current = session.user.id
          router.refresh()
        }
      } else if (event === "SIGNED_OUT") {
        getUserSuperseded = true
        // Drop the previous user's support identity/widget session so the next login starts clean.
        resetSupportIdentity(posthog)
        useSupportStore.getState().reset()
        currentUserId.current = null
        setAuthState({ user: null, isLoading: false })
        router.refresh()
      }
    })

    return () => {
      getUserSuperseded = true
      subscription.unsubscribe()
    }
  }, [supabase, router])

  return <AuthContext.Provider value={authState}>{children}</AuthContext.Provider>
}
