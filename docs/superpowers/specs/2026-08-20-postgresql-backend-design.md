# PostgreSQL + API backend — design spec

Date: 2026-08-20  
Project: Автоматизация закупок печатных плат  
Status: approved in brainstorming; awaiting user review of this file

## Problem

The app is a Vite + React SPA with no backend. Users and sessions live in `localStorage`, RFQ history is in-memory only, and the supplier matrix comes from Excel / embedded JSON. Several buyers in one company need a shared matrix, shared history, and proper auth. Deployment will start on Dokploy (Docker), with a path to cloud later.

## Goal

Add PostgreSQL and a small API so that:

- users and sessions are server-side;
- suppliers, rules, and exceptions are shared;
- RFQ logs are persisted for the team;
- Excel remains a way to **import** the matrix, not the primary store;
- supplier matching stays on the frontend (`supplierMatcher`).

## Decisions

- Database: **PostgreSQL 16** on Dokploy (not SQLite, not MongoDB/PocketBase for v1).
- Architecture: three services — `postgres`, `api`, `web`.
- Frontend never talks to Postgres directly; only the API does.
- Matching logic stays in the browser; API serves `RuleMatrix`-shaped data.
- Matrix Excel import **replaces** the active matrix wholesale; no versioning in v1 (only an import audit log).
- Existing browser `localStorage` users are **not** migrated; users re-register.
- Seed on first deploy from current `defaultMatrix.json`.
- Auth: server-side password hashing with **bcrypt**; session via **httpOnly cookie** (Secure + SameSite=Lax). If Dokploy reverse-proxy cookie issues appear, fall back to Bearer token in `Authorization` — same `sessions` table.
- No ORM in v1; `pg` + SQL migration files.
- API stack: Node.js + TypeScript + **Hono** (small surface, easy Docker).

## Non-goals (v1)

- SMTP sending
- Roles (admin vs buyer) — all authenticated users are equal
- Matrix versioning / rollback UI
- Admin UI to edit rules without Excel
- Moving `supplierMatcher` to the server
- Managed cloud Postgres (Yandex/Azure) — same schema later if needed
- Migrating existing `localStorage` accounts

## Architecture

```
[Browser: React SPA]
        |
        | HTTPS /api/*
        v
[api: Node/TS] ----> [postgres + volume]
[web: nginx static + /api proxy]
```

On Dokploy:

1. **postgres** — official image, persistent volume.
2. **api** — Dockerfile, env: `DATABASE_URL`, `SESSION_SECRET`, CORS origin.
3. **web** — existing Vite build + nginx; proxy `/api` → `api`.

Data flow:

- Login/register → API writes `users` / `sessions`.
- App load → `GET /api/matrix` → frontend matches suppliers as today.
- Excel matrix upload → `POST /api/matrix/import` → parse → replace tables → `matrix_imports` row.
- After generate / Outlook → `POST /api/rfq-logs`.

## Data model

### `users`

| Column | Notes |
| --- | --- |
| id | UUID PK |
| email | unique, normalized lower |
| name | display name |
| password_hash | server-side hash |
| is_active | boolean, default true |
| created_at, updated_at | timestamptz |

### `sessions`

| Column | Notes |
| --- | --- |
| id | UUID PK |
| user_id | FK → users |
| token_hash | hash of session token |
| expires_at | timestamptz |
| created_at | timestamptz |

### `suppliers`

| Column | Notes |
| --- | --- |
| id | UUID PK |
| code | unique short code (FCW, …) |
| name, email, cc, contact | as today |
| is_active | boolean |

### `supplier_rules`

One row = one supplier at one priority within a rule (normalized from today's `supplierCodes[]`).

| Column | Notes |
| --- | --- |
| id | UUID PK |
| material | FR4 / AL / * |
| min_layers, max_layers | int |
| complexity | text (same values as today) |
| thickness_min, thickness_max | numeric |
| xout | NO / YES |
| min_area | numeric |
| priority | 1, 2, 3, … |
| supplier_id | FK → suppliers |

API maps these back into `SupplierRule.supplierCodes` for the frontend.

### `exceptions`

| Column | Notes |
| --- | --- |
| id | UUID PK |
| type | exclude_supplier \| warning \| email_insert |
| condition, action, explanation | text |
| supplier_id | nullable FK |

### `rfq_logs`

| Column | Notes |
| --- | --- |
| id | UUID PK |
| user_id | FK → users |
| file_name | RFQ file name |
| order_number | optional |
| params_json | jsonb snapshot of RFQParams |
| selected_suppliers_json | jsonb array of codes |
| email_subject, email_body | text |
| status | sent \| generated \| error |
| error_message | nullable |
| created_at | timestamptz |

### `matrix_imports`

| Column | Notes |
| --- | --- |
| id | UUID PK |
| uploaded_by | FK → users |
| source_file_name | text |
| status | success \| error |
| summary_json | counts / errors |
| created_at | timestamptz |

**Storage principle:** reusable/filterable data in normal tables; RFQ history snapshots may use `jsonb`.

## API

Base path: `/api`. All routes except register/login require a valid session.

### Auth

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | create user + session |
| POST | `/api/auth/login` | session |
| POST | `/api/auth/logout` | invalidate session |
| GET | `/api/auth/me` | current user |

### Matrix

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/matrix` | full RuleMatrix for matcher |
| POST | `/api/matrix/import` | Excel upload → replace active matrix |
| GET | `/api/matrix/imports` | import history |

Import replaces suppliers/rules/exceptions atomically (transaction). Seed from `defaultMatrix.json` on empty DB.

### RFQ logs

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/rfq-logs` | append after generate / Outlook |
| GET | `/api/rfq-logs` | team history; filters: date, file name, user |

## Frontend impact

- `authStorage` → auth API calls.
- Boot: load matrix from `GET /api/matrix` (keep embedded JSON only as deploy seed source, not runtime sole source).
- Matrix Excel upload → `POST /api/matrix/import`.
- `addLog` → `POST /api/rfq-logs`.
- Matching, RFQ parse, mailto wizard unchanged in responsibility.

## Security (minimum)

- Password hashing only on server.
- Session required for matrix import and logs.
- CORS limited to app origin.
- Secrets only in Dokploy env, never in git.
- Prefer httpOnly secure cookies for session token.

## First-deploy bootstrap

1. Run SQL migrations.
2. If matrix tables empty, seed from `defaultMatrix.json`.
3. Users register via UI (no `localStorage` import).

## Error handling

- Auth failures: 401, clear message, no user enumeration beyond existing UX norms.
- Matrix import parse errors: 400, keep previous matrix (transaction rollback), always write a `matrix_imports` row with `status=error`.
- DB unavailable: 503 on API; frontend shows short connection error.
- RFQ log write failure: warn user; do not block clipboard/Outlook success if already done.

## Testing (v1)

- Migration up on empty Postgres.
- Seed produces matcher-compatible matrix.
- Register / login / me / logout.
- Import Excel replaces matrix; GET matrix matches expected shape.
- POST/GET rfq-logs scoped to authenticated users; list visible to team.

## Implementation order (for later plan)

1. Postgres + migrations + seed in compose/Dokploy.
2. API auth + matrix read.
3. Wire frontend auth + matrix load.
4. Matrix import endpoint + frontend upload.
5. RFQ logs persist + LogPanel from API.
6. nginx `/api` proxy and Dokploy deploy checklist.
