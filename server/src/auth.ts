import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { query } from './db.js'

const BCRYPT_ROUNDS = 10
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export const SESSION_COOKIE = 'azpp_session'

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function validateEmail(email: string): string | null {
  const normalized = normalizeEmail(email)
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return 'Введите корректный email'
  }
  return null
}

export function validateName(
  name: string,
  shortNameMessage = 'Имя должно содержать минимум 2 символа',
): { name: string; error?: string } {
  const trimmed = name.trim()
  if (trimmed.length < 2) {
    return { name: trimmed, error: shortNameMessage }
  }
  return { name: trimmed }
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) {
    return 'Пароль должен быть не короче 6 символов'
  }
  return null
}

export type UserRow = {
  id: string
  email: string
  name: string
  password_hash: string
  is_active: boolean
}

export type PublicUser = {
  id: string
  email: string
  name: string
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const { rows } = await query<UserRow>(
    'SELECT id, email, name, password_hash, is_active FROM users WHERE email = $1',
    [email],
  )
  return rows[0] ?? null
}

export async function findUserById(id: string): Promise<PublicUser | null> {
  const { rows } = await query<PublicUser>(
    'SELECT id, email, name FROM users WHERE id = $1 AND is_active = true',
    [id],
  )
  return rows[0] ?? null
}

export async function createUser(email: string, name: string, password: string): Promise<PublicUser> {
  const passwordHash = await hashPassword(password)
  const { rows } = await query<PublicUser>(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     RETURNING id, email, name`,
    [email, name, passwordHash],
  )
  return rows[0]
}

export async function updateUserPassword(userId: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password)
  await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
    passwordHash,
    userId,
  ])
}

export async function createSession(userId: string): Promise<string> {
  const token = generateSessionToken()
  const tokenHash = hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  await query('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [
    userId,
    tokenHash,
    expiresAt.toISOString(),
  ])
  return token
}

export async function deleteSessionByToken(token: string): Promise<void> {
  const tokenHash = hashSessionToken(token)
  await query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash])
}

export async function findSessionUserId(token: string): Promise<string | null> {
  const tokenHash = hashSessionToken(token)
  const { rows } = await query<{ user_id: string }>(
    'SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()',
    [tokenHash],
  )
  return rows[0]?.user_id ?? null
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    path: '/',
    sameSite: 'Lax' as const,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60,
  }
}
