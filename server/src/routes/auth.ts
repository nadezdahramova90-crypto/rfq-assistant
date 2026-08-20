import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { Hono } from 'hono'
import type { Context, Next } from 'hono'
import {
  SESSION_COOKIE,
  createSession,
  createUser,
  deleteSessionByToken,
  findSessionUserId,
  findUserByEmail,
  findUserById,
  normalizeEmail,
  sessionCookieOptions,
  updateUserPassword,
  validateEmail,
  validateName,
  validatePassword,
  verifyPassword,
} from '../auth.js'

type AuthEnv = {
  Variables: {
    userId: string
  }
}

export const authRoutes = new Hono<AuthEnv>()

function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions())
}

function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

export async function requireUser(c: Context, next: Next) {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) {
    return c.json({ error: 'Требуется авторизация' }, 401)
  }
  const userId = await findSessionUserId(token)
  if (!userId) {
    return c.json({ error: 'Требуется авторизация' }, 401)
  }
  c.set('userId', userId)
  await next()
}

authRoutes.post('/register', async (c) => {
  const body = await c.req.json<{ email?: string; name?: string; password?: string }>()
  const emailError = validateEmail(body.email ?? '')
  if (emailError) {
    return c.json({ error: emailError }, 400)
  }
  const { name, error: nameError } = validateName(body.name ?? '')
  if (nameError) {
    return c.json({ error: nameError }, 400)
  }
  const passwordError = validatePassword(body.password ?? '')
  if (passwordError) {
    return c.json({ error: passwordError }, 400)
  }

  const email = normalizeEmail(body.email!)
  const existing = await findUserByEmail(email)
  if (existing) {
    return c.json({ error: 'Пользователь с таким email уже зарегистрирован' }, 400)
  }

  const user = await createUser(email, name, body.password!)
  const token = await createSession(user.id)
  setSessionCookie(c, token)
  return c.json({ user })
})

authRoutes.post('/login', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>()
  const email = normalizeEmail(body.email ?? '')
  if (!email) {
    return c.json({ error: 'Неверный email или пароль' }, 401)
  }

  const user = await findUserByEmail(email)
  if (!user || !user.is_active) {
    return c.json({ error: 'Неверный email или пароль' }, 401)
  }

  const valid = await verifyPassword(body.password ?? '', user.password_hash)
  if (!valid) {
    return c.json({ error: 'Неверный email или пароль' }, 401)
  }

  const token = await createSession(user.id)
  setSessionCookie(c, token)
  return c.json({ user: { id: user.id, email: user.email, name: user.name } })
})

authRoutes.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) {
    await deleteSessionByToken(token)
  }
  clearSessionCookie(c)
  return c.json({ ok: true })
})

authRoutes.get('/me', requireUser, async (c) => {
  const user = await findUserById(c.get('userId'))
  if (!user) {
    return c.json({ error: 'Требуется авторизация' }, 401)
  }
  return c.json({ user })
})

authRoutes.post('/reset-password', async (c) => {
  const body = await c.req.json<{ email?: string; name?: string; password?: string }>()
  const emailError = validateEmail(body.email ?? '')
  if (emailError) {
    return c.json({ error: emailError }, 400)
  }
  const { name, error: nameError } = validateName(
    body.name ?? '',
    'Введите имя, указанное при регистрации',
  )
  if (nameError) {
    return c.json({ error: nameError }, 400)
  }
  const passwordError = validatePassword(body.password ?? '')
  if (passwordError) {
    return c.json({ error: passwordError }, 400)
  }

  const email = normalizeEmail(body.email!)
  const user = await findUserByEmail(email)
  if (!user) {
    return c.json({ error: 'Пользователь с таким email не найден' }, 400)
  }
  if (user.name.trim().toLowerCase() !== name.toLowerCase()) {
    return c.json({ error: 'Email и имя не совпадают с данными регистрации' }, 400)
  }

  await updateUserPassword(user.id, body.password!)
  const token = await createSession(user.id)
  setSessionCookie(c, token)
  return c.json({ user: { id: user.id, email: user.email, name: user.name } })
})
