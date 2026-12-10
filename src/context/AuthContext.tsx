import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { del, get, set } from 'idb-keyval'
import { supabase } from '../lib/supabase'
import { clearCache, setOfflineUser } from '../lib/offline'
import type { Profile } from '../lib/types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** true when the profile could not be loaded (no signal, server error); the app shows a retry screen */
  profileError: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState>({
  session: null,
  profile: null,
  loading: true,
  profileError: false,
  refreshProfile: async () => {},
  signOut: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState(false)
  // the user id the current profile belongs to; a profile is never kept across users
  const profileUser = useRef<string | null>(null)

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*, region:regions(id, name)')
      .eq('id', userId)
      .single()
    let p = data as Profile | null
    if (error || !p) {
      // a failed refresh keeps the last good profile for the SAME user
      if (profileUser.current === userId) return
      // no signal at start-up: use this user's last known profile so the app still works offline
      try {
        p = ((await get(`profile:${userId}`)) as Profile | undefined) ?? null
      } catch {
        p = null
      }
      if (!p) {
        // unknown account state: keep the gate closed and offer a retry
        profileUser.current = null
        setProfile(null)
        setProfileError(true)
        return
      }
    } else {
      try {
        await set(`profile:${userId}`, p)
      } catch {
        // storage blocked
      }
    }
    await setOfflineUser(userId)
    if (!p.active) await clearCache(userId)
    profileUser.current = userId
    setProfileError(false)
    setProfile(p)
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) loadProfile(session.user.id).finally(() => setLoading(false))
      else setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (!session) {
        profileUser.current = null
        setProfile(null)
        setProfileError(false)
        setOfflineUser(null)
        return
      }
      if (session.user.id !== profileUser.current) {
        // a different person signed in: show loading until their own profile is known
        setProfile(null)
        setLoading(true)
        loadProfile(session.user.id).finally(() => setLoading(false))
      } else {
        loadProfile(session.user.id)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        profileError,
        refreshProfile: async () => { if (session) await loadProfile(session.user.id) },
        signOut: async () => {
          const id = profileUser.current
          await supabase.auth.signOut()
          // signed-out phones keep no patient data; unsent work stays queued for that user
          if (id) {
            await clearCache(id)
            await del(`profile:${id}`).catch(() => {})
          }
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
