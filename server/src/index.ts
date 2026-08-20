import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { isDatabaseConnectionError } from './dbErrors.js'
import { runMigrations } from './migrate.js'
import { seedMatrixIfEmpty } from './seed.js'
import { withStartupRetry } from './startup.js'
import { authRoutes } from './routes/auth.js'
import { matrixRoutes } from './routes/matrix.js'
import { rfqLogRoutes } from './routes/rfqLogs.js'

const app = new Hono()

app.onError((err, c) => {
  if (isDatabaseConnectionError(err)) {
    return c.json({ error: 'База данных недоступна' }, 503)
  }
  console.error(err)
  return c.json({ error: 'Внутренняя ошибка сервера' }, 500)
})

app.use(
  '/api/*',
  cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:8080',
    credentials: true,
  }),
)

app.route('/api/auth', authRoutes)
app.route('/api/matrix', matrixRoutes)
app.route('/api/rfq-logs', rfqLogRoutes)
app.get('/api/health', (c) => c.json({ ok: true }))

await withStartupRetry('migrations', runMigrations)
await withStartupRetry('seed', seedMatrixIfEmpty)

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port })
console.log(`api on ${port}`)
