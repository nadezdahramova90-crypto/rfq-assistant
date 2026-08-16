import { AUTH_SESSION_KEY, AUTH_USERS_KEY } from './appConfig'

const USERS_KEY = AUTH_USERS_KEY
const SESSION_KEY = AUTH_SESSION_KEY

export interface StoredUser {
  id: string
  email: string
  name: string
  passwordHash: string
  salt: string
  createdAt: string
}

export interface AuthSession {
  userId: string
  email: string
  name: string
  token: string
}

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function randomSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return bytesToHex(hash)
}

function readUsers(): StoredUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as StoredUser[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeUsers(users: StoredUser[]): void {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

export function hasRegisteredUsers(): boolean {
  return readUsers().length > 0
}

export function getSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as AuthSession
    if (!session?.userId || !session?.token) return null
    const user = readUsers().find((u) => u.id === session.userId)
    if (!user) return null
    return session
  } catch {
    return null
  }
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY)
}

export async function registerUser(input: {
  email: string
  name: string
  password: string
}): Promise<AuthSession> {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Введите корректный email')
  }
  if (name.length < 2) {
    throw new Error('Имя должно содержать минимум 2 символа')
  }
  if (input.password.length < 6) {
    throw new Error('Пароль должен быть не короче 6 символов')
  }

  const users = readUsers()
  if (users.some((u) => u.email === email)) {
    throw new Error('Пользователь с таким email уже зарегистрирован')
  }

  const salt = randomSalt()
  const passwordHash = await hashPassword(input.password, salt)
  const user: StoredUser = {
    id: crypto.randomUUID(),
    email,
    name,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  }

  writeUsers([...users, user])
  return createSession(user)
}

export async function loginUser(email: string, password: string): Promise<AuthSession> {
  const normalizedEmail = email.trim().toLowerCase()
  const user = readUsers().find((u) => u.email === normalizedEmail)
  if (!user) {
    throw new Error('Неверный email или пароль')
  }

  const passwordHash = await hashPassword(password, user.salt)
  if (passwordHash !== user.passwordHash) {
    throw new Error('Неверный email или пароль')
  }

  return createSession(user)
}

export async function resetPassword(input: {
  email: string
  name: string
  password: string
}): Promise<AuthSession> {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Введите корректный email')
  }
  if (name.length < 2) {
    throw new Error('Введите имя, указанное при регистрации')
  }
  if (input.password.length < 6) {
    throw new Error('Пароль должен быть не короче 6 символов')
  }

  const users = readUsers()
  const index = users.findIndex((u) => u.email === email)
  if (index === -1) {
    throw new Error('Пользователь с таким email не найден')
  }

  const user = users[index]
  if (user.name.trim().toLowerCase() !== name.toLowerCase()) {
    throw new Error('Email и имя не совпадают с данными регистрации')
  }

  const salt = randomSalt()
  const passwordHash = await hashPassword(input.password, salt)
  const updatedUser: StoredUser = {
    ...user,
    passwordHash,
    salt,
  }

  users[index] = updatedUser
  writeUsers(users)
  return createSession(updatedUser)
}

function createSession(user: StoredUser): AuthSession {
  const session: AuthSession = {
    userId: user.id,
    email: user.email,
    name: user.name,
    token: crypto.randomUUID(),
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}
