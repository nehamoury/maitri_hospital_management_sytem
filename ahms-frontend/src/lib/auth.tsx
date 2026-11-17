/* oxlint-disable react/only-export-components -- context + hook live in one file */
import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react'
import axios from 'axios'
import { api, saveAuth, clearAuth, type ApiUser } from './api'

interface AuthContextValue {
  user: ApiUser | null
  verifying: boolean
  login: (email: string, password: string) => Promise<ApiUser>
  logout: () => Promise<void>
  updateUser: (patch: Partial<ApiUser>) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function storedUser(): ApiUser | null {
  const raw = localStorage.getItem('ahms_user')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<ApiUser>
    return { permissions: [], ...parsed } as ApiUser
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(storedUser())
  const [verifying, setVerifying] = useState<boolean>(() => {
    const initial = storedUser()
    return Boolean(initial && initial.role_name !== 'PATIENT')
  })

  // Hydrate role and permissions from /auth/me on startup so UI authorization
  // never trusts potentially stale or tampered localStorage user metadata.
  useEffect(() => {
    const initial = storedUser()
    if (!initial || initial.role_name === 'PATIENT') {
      setVerifying(false)
      return
    }

    let cancelled = false
    const syncSession = async () => {
      try {
        const res = await axios.get<{ data: ApiUser }>('/api/v1/auth/me', { withCredentials: true })
        const serverUser: ApiUser = {
          id: res.data.data.id,
          full_name: res.data.data.full_name,
          email: res.data.data.email,
          mobile: res.data.data.mobile,
          role_name: res.data.data.role_name,
          must_change_password: res.data.data.must_change_password ?? false,
          permissions: res.data.data.permissions ?? [],
        }
        if (!cancelled) {
          localStorage.setItem('ahms_user', JSON.stringify(serverUser))
          setUser(serverUser)
        }
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          try {
            await axios.post('/api/v1/auth/refresh', {}, { withCredentials: true })
            const retry = await axios.get<{ data: ApiUser }>('/api/v1/auth/me', { withCredentials: true })
            const serverUser: ApiUser = {
              id: retry.data.data.id,
              full_name: retry.data.data.full_name,
              email: retry.data.data.email,
              mobile: retry.data.data.mobile,
              role_name: retry.data.data.role_name,
              must_change_password: retry.data.data.must_change_password ?? false,
              permissions: retry.data.data.permissions ?? [],
            }
            if (!cancelled) {
              localStorage.setItem('ahms_user', JSON.stringify(serverUser))
              setUser(serverUser)
            }
          } catch {
            if (!cancelled) {
              clearAuth()
              setUser(null)
            }
          }
        }
      } finally {
        if (!cancelled) {
          setVerifying(false)
        }
      }
    }

    void syncSession()
    return () => {
      cancelled = true
    }
  }, [])

  const login = async (email: string, password: string): Promise<ApiUser> => {
    const res = await api.post<{ data: import('./api').LoginResponse }>(
      '/auth/login',
      { email, password },
    )
    const data = res.data.data
    const loggedInUser: ApiUser = {
      id: data.user.id,
      full_name: data.user.full_name,
      email: data.user.email,
      mobile: data.user.mobile,
      role_name: data.user.role_name,
      must_change_password: data.user.must_change_password ?? false,
      permissions: data.user.permissions ?? [],
    }
    saveAuth({
      access_token: '',
      refresh_token: '',
      expires_in_seconds: data.expires_in_seconds,
      user: loggedInUser,
    })

    // Cookies are set httpOnly by the backend response; JS never stores tokens.
    if (data.user.role_name === 'PATIENT') {
      saveAuth({
        access_token: '',
        refresh_token: '',
        expires_in_seconds: data.expires_in_seconds,
        user: loggedInUser,
      }, true)
    }

    setUser(loggedInUser)
    return loggedInUser
  }

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Best-effort: proceed with local cleanup even if server call fails
    }
    clearAuth()
    setUser(null)
  }, [])

  const updateUser = useCallback((patch: Partial<ApiUser>) => {
    setUser((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      localStorage.setItem('ahms_user', JSON.stringify(next))
      return next
    })
  }, [])

  return (
    <AuthContext.Provider value={{ user, verifying, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
