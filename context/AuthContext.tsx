import React, { createContext, useContext, useEffect, useState } from 'react'

type AuthState = {
  loading: boolean
  authenticated: boolean
  user: { id: string; email?: string | null } | null
}

const AuthContext = createContext<AuthState>({ loading: true, authenticated: false, user: null })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ loading: true, authenticated: false, user: null })

  useEffect(() => {
    async function fetchSession() {
      try {
        const res = await fetch('/api/supabase/session')
        if (!res.ok) throw new Error('Not authenticated')
        const data = await res.json()
        setState({ loading: false, authenticated: data.authenticated, user: data.user || null })
      } catch {
        setState({ loading: false, authenticated: false, user: null })
      }
    }
    fetchSession()
  }, [])

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}