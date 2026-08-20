import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  fetchCurrentUser,
  getSession,
  loginUser,
  logoutUser,
  registerUser,
  resetPassword as resetPasswordUser,
  type AuthSession,
} from './authStorage'

interface AuthState {
  user: AuthSession | null
  isLoading: boolean
  isInitializing: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, name: string, password: string) => Promise<void>
  resetPassword: (email: string, name: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSession | null>(() => getSession())
  const [isLoading, setIsLoading] = useState(false)
  const [isInitializing, setIsInitializing] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchCurrentUser()
      .then((session) => {
        if (!cancelled) setUser(session)
      })
      .finally(() => {
        if (!cancelled) setIsInitializing(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const login = async (email: string, password: string) => {
    setIsLoading(true)
    try {
      const session = await loginUser(email, password)
      setUser(session)
    } finally {
      setIsLoading(false)
    }
  }

  const register = async (email: string, name: string, password: string) => {
    setIsLoading(true)
    try {
      const session = await registerUser({ email, name, password })
      setUser(session)
    } finally {
      setIsLoading(false)
    }
  }

  const resetPassword = async (email: string, name: string, password: string) => {
    setIsLoading(true)
    try {
      const session = await resetPasswordUser({ email, name, password })
      setUser(session)
    } finally {
      setIsLoading(false)
    }
  }

  const logout = async () => {
    await logoutUser()
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{ user, isLoading, isInitializing, login, register, resetPassword, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth должен использоваться внутри AuthProvider')
  return ctx
}
