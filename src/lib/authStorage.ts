import { AUTH_SESSION_KEY } from './appConfig'
import { apiJson } from './api'

export interface AuthSession {
  userId: string
  email: string
  name: string
  token?: string
}

interface ApiUser {
  id: string
  email: string
  name: string
}

function userToSession(user: ApiUser): AuthSession {
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
  }
}

function cacheSession(session: AuthSession): void {
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session))
}

export function getSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as AuthSession
    if (!session?.userId || !session?.email) return null
    return session
  } catch {
    return null
  }
}

export function clearSession(): void {
  localStorage.removeItem(AUTH_SESSION_KEY)
}

export async function fetchCurrentUser(): Promise<AuthSession | null> {
  try {
    const data = await apiJson<{ user: ApiUser }>('/auth/me')
    const session = userToSession(data.user)
    cacheSession(session)
    return session
  } catch {
    clearSession()
    return null
  }
}

export async function registerUser(input: {
  email: string
  name: string
  password: string
}): Promise<AuthSession> {
  const data = await apiJson<{ user: ApiUser }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  const session = userToSession(data.user)
  cacheSession(session)
  return session
}

export async function loginUser(email: string, password: string): Promise<AuthSession> {
  const data = await apiJson<{ user: ApiUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  const session = userToSession(data.user)
  cacheSession(session)
  return session
}

export async function resetPassword(input: {
  email: string
  name: string
  password: string
}): Promise<AuthSession> {
  const data = await apiJson<{ user: ApiUser }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  const session = userToSession(data.user)
  cacheSession(session)
  return session
}

export async function logoutUser(): Promise<void> {
  try {
    await apiJson('/auth/logout', { method: 'POST' })
  } finally {
    clearSession()
  }
}
