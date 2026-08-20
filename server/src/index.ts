import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { runMigrations } from './migrate.js'
import { seedMatrixIfEmpty } from './seed.js'
import { authRoutes } from './routes/auth.js'
import { matrixRoutes } from './routes/matrix.js'
import { rfqLogRoutes } from './routes/rfqLogs.js'

const app = new Hono()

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

await runMigrations()
await seedMatrixIfEmpty()

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port })
console.log(`api on ${port}`)
