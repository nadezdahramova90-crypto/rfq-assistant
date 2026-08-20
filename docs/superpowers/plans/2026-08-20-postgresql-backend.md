# PostgreSQL + API Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add PostgreSQL and a Hono API so the team shares users, supplier matrix, and RFQ history on Dokploy, while keeping RFQ matching in the React SPA.

**Architecture:** Three Docker services (`postgres`, `api`, `web`). The SPA calls `/api/*` (nginx proxies to the API). Matching stays in `src/lib/supplierMatcher.ts`. Excel is only an import path into SQL tables.

**Tech Stack:** PostgreSQL 16, Node 22, TypeScript, Hono, `pg`, bcrypt, cookie sessions, existing Vite React frontend, `xlsx` for server-side matrix import.

**Spec:** `docs/superpowers/specs/2026-08-20-postgresql-backend-design.md`

## Global Constraints

- Russian UI copy only; do not add English user-facing strings.
- Frontend never connects to Postgres; only `server/` does.
- Supplier matching stays on the frontend; API returns `RuleMatrix`-shaped JSON.
- Matrix Excel import replaces the active matrix in one transaction (no versioning UI).
- Do not migrate existing `localStorage` users; users re-register.
- Seed empty matrix tables from `src/data/defaultMatrix.json` on first boot.
- Password hashing: bcrypt on server. Session: httpOnly cookie `azpp_session` (Secure in production, SameSite=Lax).
- Secrets only via env (`DATABASE_URL`, `SESSION_SECRET`, `CORS_ORIGIN`, `NODE_ENV`, `PORT`); never commit `.env`.
- Do not implement SMTP, roles, or matrix rollback UI in this plan.
- Keep Outlook mailto wizard behaviour; only change how logs are persisted.

## File map

- Create: `server/package.json`, `server/tsconfig.json`, `server/src/index.ts`
- Create: `server/src/db.ts` — pool + `query`
- Create: `server/src/migrate.ts` — run SQL files from `server/migrations/`
- Create: `server/migrations/001_init.sql` — all tables
- Create: `server/src/seed.ts` — seed from default matrix JSON
- Create: `server/src/auth.ts` — password hash, session cookie helpers
- Create: `server/src/routes/auth.ts`
- Create: `server/src/routes/matrix.ts`
- Create: `server/src/routes/rfqLogs.ts`
- Create: `server/src/matrixRepository.ts` — read/write RuleMatrix shape
- Create: `server/src/matrixImport.ts` — parse Excel buffer with `xlsx`
- Create: `server/Dockerfile`
- Create: `server/scripts/test-auth-hash.mjs` (and similar Node test scripts per task)
- Modify: `docker-compose.yml` — postgres + api + web
- Modify: `nginx.conf` — `location /api/` proxy
- Modify: `src/lib/api.ts` (create) — `fetch` wrappers with `credentials: 'include'`
- Modify: `src/lib/authStorage.ts` → thin re-export or replace with API calls used by `auth.tsx`
- Modify: `src/lib/auth.tsx` — call API; logout hits `/api/auth/logout`
- Modify: `src/lib/store.tsx` — load matrix from API; `addLog` posts to API
- Modify: `src/components/FileUpload.tsx` — matrix upload via API
- Modify: `src/components/LogPanel.tsx` — load logs from API
- Modify: `src/components/AuthPage.tsx` — reset-password via API (same UX: email+name)
- Unchanged: `src/lib/supplierMatcher.ts`, `src/lib/rfqParser.ts`, `src/lib/mailto.ts`

---

### Task 1: Postgres schema + migrate runner

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/src/db.ts`
- Create: `server/src/migrate.ts`
- Create: `server/migrations/001_init.sql`
- Create: `server/scripts/test-migrate-sql.mjs`
- Modify: `docker-compose.yml` (add `postgres` service only in this task; api/web can wait)

**Interfaces:**
- Consumes: `DATABASE_URL` env
- Produces:
  - tables: `users`, `sessions`, `suppliers`, `supplier_rules`, `exceptions`, `rfq_logs`, `matrix_imports`, `schema_migrations`
  - `export async function query<T>(text: string, params?: unknown[]): Promise<pg.QueryResult<T>>`
  - `export async function runMigrations(): Promise<void>`

- [ ] **Step 1: Write failing SQL shape test**

Create `server/scripts/test-migrate-sql.mjs`:

```javascript
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sqlPath = path.join(__dirname, '..', 'migrations', '001_init.sql')

assert.ok(fs.existsSync(sqlPath), '001_init.sql must exist')
const sql = fs.readFileSync(sqlPath, 'utf8')
for (const table of [
  'users',
  'sessions',
  'suppliers',
  'supplier_rules',
  'exceptions',
  'rfq_logs',
  'matrix_imports',
  'schema_migrations',
]) {
  assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`, 'i'), `missing ${table}`)
}
console.log('ok - 001_init.sql declares all tables')
```

- [ ] **Step 2: Run test — expect FAIL (file missing)**

Run: `node server/scripts/test-migrate-sql.mjs`  
Expected: FAIL — `001_init.sql must exist`

- [ ] **Step 3: Create server package + migration SQL**

`server/package.json`:

```json
{
  "name": "azpp-api",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "migrate": "tsx src/migrate.ts",
    "test:sql": "node scripts/test-migrate-sql.mjs"
  },
  "dependencies": {
    "@hono/node-server": "^1.14.1",
    "bcryptjs": "^3.0.2",
    "hono": "^4.7.5",
    "pg": "^8.14.1",
    "xlsx": "^0.18.5"
  },
  "devDependencies": {
    "@types/bcryptjs": "^2.4.6",
    "@types/node": "^22.13.10",
    "@types/pg": "^8.11.11",
    "tsx": "^4.19.3",
    "typescript": "~5.6.3"
  }
}
```

`server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"]
}
```

`server/migrations/001_init.sql` — create all tables from the spec (`users`, `sessions`, `suppliers`, `supplier_rules`, `exceptions`, `rfq_logs`, `matrix_imports`) plus:

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Use `UUID` PKs with `gen_random_uuid()` (enable `pgcrypto` or use `uuid-ossp`). Prefer:

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

FK: `sessions.user_id → users`, `supplier_rules.supplier_id → suppliers`, `exceptions.supplier_id → suppliers` (nullable), `rfq_logs.user_id → users`, `matrix_imports.uploaded_by → users`. Unique: `users.email`, `suppliers.code`.

`server/src/db.ts`:

```typescript
import pg from 'pg'

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
) {
  return pool.query<T>(text, params)
}

export async function withClient<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    return await fn(client)
  } finally {
    client.release()
  }
}

export { pool }
```

`server/src/migrate.ts`:

```typescript
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export async function runMigrations(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)
  const dir = path.join(__dirname, '..', 'migrations')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    const { rows } = await query<{ id: string }>('SELECT id FROM schema_migrations WHERE id = $1', [file])
    if (rows.length) continue
    const sql = fs.readFileSync(path.join(dir, file), 'utf8')
    await query(sql)
    await query('INSERT INTO schema_migrations (id) VALUES ($1)', [file])
    console.log(`applied ${file}`)
  }
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('migrate.ts')) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}
```

(Adjust the CLI entry guard so `npm run migrate` works on Windows; prefer calling `runMigrations()` only when `process.argv[1]` includes `migrate`.)

Update `docker-compose.yml` to add:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: azpp
      POSTGRES_PASSWORD: azpp
      POSTGRES_DB: azpp
    volumes:
      - azpp_pg:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    restart: unless-stopped

  app:
    # keep existing web service for now
    ...

volumes:
  azpp_pg:
```

- [ ] **Step 4: Re-run SQL test**

Run: `node server/scripts/test-migrate-sql.mjs`  
Expected: `ok - 001_init.sql declares all tables`

- [ ] **Step 5: Install + migrate against local Postgres**

```powershell
cd server
npm install
$env:DATABASE_URL="postgresql://azpp:azpp@localhost:5432/azpp"
npm run migrate
```

Expected: `applied 001_init.sql` (or already applied).

- [ ] **Step 6: Commit**

```powershell
git add server docker-compose.yml
git commit -m "feat(server): add Postgres schema and migrate runner"
```

---

### Task 2: Seed matrix + repository read/write

**Files:**
- Create: `server/src/matrixRepository.ts`
- Create: `server/src/seed.ts`
- Create: `server/scripts/test-matrix-roundtrip.mjs`
- Copy or read: `src/data/defaultMatrix.json` from repo root relative path `../src/data/defaultMatrix.json`

**Interfaces:**
- Produces:
  - `export type RuleMatrixDto = { suppliers: SupplierDto[]; rules: SupplierRuleDto[]; exceptions: ExceptionDto[] }`
  - `export async function getMatrix(): Promise<RuleMatrixDto>`
  - `export async function replaceMatrix(matrix: RuleMatrixDto, client?: pg.PoolClient): Promise<void>`
  - `export async function seedMatrixIfEmpty(): Promise<boolean>` — returns true if seeded

`SupplierRuleDto` must match frontend `SupplierRule` including `supplierCodes: string[]` (repository expands/collapses normalized `supplier_rules` rows).

- [ ] **Step 1: Write failing roundtrip test (Node, against DB if `DATABASE_URL` set)**

`server/scripts/test-matrix-roundtrip.mjs` loads a tiny fixture matrix, calls SQL via `pg` directly OR documents that after implementation you run:

```powershell
$env:DATABASE_URL="postgresql://azpp:azpp@localhost:5432/azpp"
npx tsx -e "import { replaceMatrix, getMatrix } from './src/matrixRepository.ts'; ..."
```

Prefer a dedicated script `server/scripts/test-matrix-roundtrip.mjs` that uses `pg` and asserts:

1. After truncate of matrix tables + insert via repository (exported for test) OR after `seedMatrixIfEmpty`, `getMatrix().suppliers.length >= 1`
2. `rules[0].supplierCodes` is a non-empty array of strings

Until repository exists, script asserts `false` and fails.

- [ ] **Step 2: Implement `matrixRepository.ts` and `seed.ts`**

`replaceMatrix` in a transaction:

1. `DELETE FROM supplier_rules; DELETE FROM exceptions; DELETE FROM suppliers;`
2. Insert suppliers
3. For each rule, insert one `supplier_rules` row per `(priority, supplierCode)` resolving `supplier_id` by code
4. Insert exceptions (resolve optional supplier code)

`getMatrix` groups `supplier_rules` by rule identity fields into `supplierCodes` ordered by `priority`.

`seed.ts` reads `../src/data/defaultMatrix.json` and calls `replaceMatrix` only if `SELECT count(*) FROM suppliers` is 0.

- [ ] **Step 3: Run seed + roundtrip**

```powershell
$env:DATABASE_URL="postgresql://azpp:azpp@localhost:5432/azpp"
npx tsx src/seed.ts
node scripts/test-matrix-roundtrip.mjs
```

Expected: seed logs seeded; test prints `ok`.

- [ ] **Step 4: Commit**

```powershell
git add server/src/matrixRepository.ts server/src/seed.ts server/scripts/test-matrix-roundtrip.mjs
git commit -m "feat(server): seed and read/write RuleMatrix in Postgres"
```

---

### Task 3: Auth routes (register, login, logout, me, reset)

**Files:**
- Create: `server/src/auth.ts`
- Create: `server/src/routes/auth.ts`
- Create: `server/src/index.ts` (minimal Hono app mounting auth)
- Create: `server/scripts/test-auth-hash.mjs`

**Interfaces:**
- Cookie name: `azpp_session` (raw token; store `sha256` hash in `sessions.token_hash`)
- Produces HTTP:
  - `POST /api/auth/register` body `{ email, name, password }` → `{ user: { id, email, name } }` + Set-Cookie
  - `POST /api/auth/login` body `{ email, password }` → same
  - `POST /api/auth/logout` → clear cookie, delete session
  - `GET /api/auth/me` → `{ user }` or 401
  - `POST /api/auth/reset-password` body `{ email, name, password }` — same rules as current `authStorage.resetPassword` (email+name match)

Middleware: `requireUser(c)` reads cookie, loads session not expired, attaches `userId`.

- [ ] **Step 1: Failing hash test**

```javascript
import assert from 'node:assert/strict'
// After implementation, import hash helpers; for now:
assert.equal(typeof globalThis.__azppHash, 'undefined')
```

Better: implement `hashPassword` / `verifyPassword` in `auth.ts` and test with:

```javascript
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
const hash = await bcrypt.hash('secret', 10)
assert.equal(await bcrypt.compare('secret', hash), true)
console.log('ok - bcrypt works')
```

- [ ] **Step 2: Implement auth helpers + routes + Hono app**

`index.ts` sketch:

```typescript
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { runMigrations } from './migrate.js'
import { seedMatrixIfEmpty } from './seed.js'
import { authRoutes } from './routes/auth.js'

const app = new Hono()
app.use(
  '/api/*',
  cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:8080',
    credentials: true,
  }),
)
app.route('/api/auth', authRoutes)
app.get('/api/health', (c) => c.json({ ok: true }))

await runMigrations()
await seedMatrixIfEmpty()

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port })
console.log(`api on ${port}`)
```

Session TTL: 30 days. Cookie: `HttpOnly; Path=/; SameSite=Lax; Secure` when `NODE_ENV=production`.

- [ ] **Step 3: Manual smoke (curl / Invoke-WebRequest)**

```powershell
$env:DATABASE_URL="postgresql://azpp:azpp@localhost:5432/azpp"
$env:SESSION_SECRET="dev-secret-change-me"
npm run dev
# other terminal:
Invoke-RestMethod -Method POST -Uri http://localhost:3000/api/auth/register -ContentType 'application/json' -Body '{"email":"a@b.c","name":"Test","password":"secret1"}' -SessionVariable s
Invoke-RestMethod -Uri http://localhost:3000/api/auth/me -WebSession $s
```

Expected: register returns user; me returns same user.

- [ ] **Step 4: Commit**

```powershell
git commit -am "feat(server): add session auth API"
```

---

### Task 4: Matrix + RFQ log API routes

**Files:**
- Create: `server/src/routes/matrix.ts`
- Create: `server/src/routes/rfqLogs.ts`
- Create: `server/src/matrixImport.ts`
- Modify: `server/src/index.ts` — mount routes

**Interfaces:**
- `GET /api/matrix` → `RuleMatrixDto` (auth required)
- `POST /api/matrix/import` — `multipart/form-data` field `file` → parse with `xlsx`, `replaceMatrix`, insert `matrix_imports` success; on parse error rollback matrix, insert `matrix_imports` status=error, return 400 with Russian message
- `GET /api/matrix/imports` → list recent imports
- `POST /api/rfq-logs` body matching `LogEntry` + subject → insert with `user_id`
- `GET /api/rfq-logs?fileName=&userId=&from=&to=` → team list, newest first

Reuse parsing logic: either port `parseMatrixWorkbook` into `server/src/matrixImport.ts` (copy from `src/lib/matrixParser.ts` adapting imports) **or** share a small package. Prefer **copy adapted file into server** for v1 to avoid Vite/Node dual-build complexity; keep comment `// synced from src/lib/matrixParser.ts`.

- [ ] **Step 1: Implement import + routes**

On import success response:

```json
{ "matrix": { ... }, "summary": { "suppliers": N, "rules": N, "exceptions": N } }
```

- [ ] **Step 2: Smoke import with existing Excel under `data/`**

```powershell
# after login session cookie available
curl.exe -b cookies.txt -F "file=@data/Матрица поставщиков и правила выбора.xlsx" http://localhost:3000/api/matrix/import
```

Expected: 200 + summary counts > 0; `GET /api/matrix` returns suppliers.

- [ ] **Step 3: Commit**

```powershell
git commit -am "feat(server): matrix import and RFQ log endpoints"
```

---

### Task 5: Dockerize API + nginx `/api` proxy

**Files:**
- Create: `server/Dockerfile`
- Modify: `docker-compose.yml` — `api` service, wire `app` depends_on
- Modify: `nginx.conf` — proxy `/api/` to `http://api:3000`

**Interfaces:**
- Compose services: `postgres`, `api`, `app` (web)
- `api` env: `DATABASE_URL=postgresql://azpp:azpp@postgres:5432/azpp`, `SESSION_SECRET`, `CORS_ORIGIN`, `NODE_ENV=production`, `PORT=3000`

`server/Dockerfile`:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY migrations ./migrations
COPY --from=build /app/../src/data/defaultMatrix.json ./defaultMatrix.json
# Prefer: COPY defaultMatrix into image from repo path in compose build context
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

Fix seed path: copy `src/data/defaultMatrix.json` into `server/data/defaultMatrix.json` during build from monorepo context, **or** set compose build context to repo root with `dockerfile: server/Dockerfile`. Prefer **repo-root build context**:

```yaml
api:
  build:
    context: .
    dockerfile: server/Dockerfile
```

Dockerfile copies `server/` and `src/data/defaultMatrix.json`.

`nginx.conf` add:

```nginx
location /api/ {
    proxy_pass http://api:3000/api/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

- [ ] **Step 1: `docker compose up --build`**

Expected: health `http://localhost:8080/api/health` → `{ ok: true }`.

- [ ] **Step 2: Commit**

```powershell
git add server/Dockerfile docker-compose.yml nginx.conf
git commit -m "chore: dockerize API and proxy /api through nginx"
```

---

### Task 6: Frontend API client + auth against server

**Files:**
- Create: `src/lib/api.ts`
- Modify: `src/lib/authStorage.ts` — replace localStorage user DB with API calls; keep `AuthSession` type shape `{ userId, email, name, token? }` (token optional; session is cookie)
- Modify: `src/lib/auth.tsx` — logout async to API; on mount call `GET /api/auth/me` instead of only `getSession()`
- Modify: `src/lib/appConfig.ts` — add `API_BASE = '/api'` (relative, works behind nginx)

**Interfaces:**
- `apiJson<T>(path, init?)` — `credentials: 'include'`, parse JSON, throw `Error` with Russian message from `{ error: string }` body

```typescript
export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Ошибка сервера')
  return data as T
}
```

`registerUser` / `loginUser` / `resetPassword` call API; `getSession` becomes `null` local cache only — `AuthProvider` loads via `/auth/me`.

Remove writing users array to `localStorage`. May keep a short-lived cache of `{ userId, email, name }` under `AUTH_SESSION_KEY` for flash-free paint, cleared on 401.

- [ ] **Step 1: Wire auth; smoke in browser against compose**

Register new user; refresh; still logged in (cookie). Logout clears.

- [ ] **Step 2: Commit**

```powershell
git commit -am "feat(web): use API session auth instead of localStorage users"
```

---

### Task 7: Frontend matrix load, import, RFQ logs

**Files:**
- Modify: `src/lib/store.tsx` — on provider mount (when authenticated), `GET /api/matrix` and set matrix; `addLog` also `POST /api/rfq-logs`; expose `loadLogs`
- Modify: `src/components/FileUpload.tsx` — matrix file → `FormData` to `/api/matrix/import`, then set matrix from response
- Modify: `src/components/LogPanel.tsx` — fetch `GET /api/rfq-logs` on mount / refresh
- Modify: `src/components/EmailSection.tsx` — ensure `addLog` still called (store handles persistence)

**Behaviour:**
- If `GET /api/matrix` fails, show Russian error in `matrixError`; do not silently keep stale private localStorage matrix as source of truth.
- Embedded `DEFAULT_MATRIX` may remain as last-resort empty-state only until first successful fetch (optional); prefer empty + error if API down.
- RFQ log write failure: console/warn in UI string; do not undo Outlook/clipboard success.

- [ ] **Step 1: Implement store fetch + FileUpload import + LogPanel**

- [ ] **Step 2: Manual E2E**

1. Login  
2. Confirm matrix loaded from API  
3. Upload Excel matrix — stats update for all users after refresh  
4. Complete RFQ generate — log appears in LogPanel and after reload  

- [ ] **Step 3: Commit**

```powershell
git commit -am "feat(web): load shared matrix and persist RFQ logs via API"
```

---

### Task 8: Dokploy checklist + README note

**Files:**
- Create or modify: `README.md` (only if one already exists; otherwise create short `docs/deploy-dokploy.md`)

Document env vars:

| Var | Example |
| --- | --- |
| `DATABASE_URL` | `postgresql://azpp:…@postgres:5432/azpp` |
| `SESSION_SECRET` | long random string |
| `CORS_ORIGIN` | `https://your-domain` |
| `NODE_ENV` | `production` |

Dokploy: create project from compose; attach volume to postgres; set domain on `app` service; ensure HTTPS so Secure cookies work.

- [ ] **Step 1: Write deploy doc**

- [ ] **Step 2: Commit**

```powershell
git add docs/deploy-dokploy.md
git commit -m "docs: Dokploy deploy notes for Postgres API stack"
```

---

## Spec coverage checklist

| Spec item | Task |
| --- | --- |
| Postgres tables | 1 |
| Seed from defaultMatrix.json | 2 |
| Auth register/login/logout/me | 3 |
| Reset password (existing UI) | 3 |
| GET matrix | 4 |
| Matrix import + matrix_imports | 4 |
| RFQ logs POST/GET | 4 |
| Docker postgres+api+web, nginx proxy | 5 |
| Frontend auth via API | 6 |
| Frontend matrix + logs | 7 |
| Dokploy env/docs | 8 |
| Matching stays on frontend | unchanged files |
| No localStorage user migration | Task 6 |

## Placeholder / consistency self-review

- Cookie name fixed: `azpp_session`
- API prefix fixed: `/api`
- RuleMatrix DTO field names match `src/lib/types.ts`
- Hono + bcrypt + pg as in spec (Express/Prisma not used)
