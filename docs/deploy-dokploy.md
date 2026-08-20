# Развёртывание в Dokploy (PostgreSQL + API + frontend)

Стек из `docker-compose.yml`: три сервиса — **postgres**, **api**, **app**. Публичная точка входа — **app** (nginx отдаёт SPA и проксирует `/api/` на `api:3000`).

## Чеклист

1. **Проект** — в Dokploy создайте проект типа *Docker Compose*, укажите репозиторий и ветку (или загрузите `docker-compose.yml`).
2. **Сервис `postgres`** — убедитесь, что том `azpp_pg` примонтирован к `/var/lib/postgresql/data` (имя тома в compose: `azpp_pg`). Без постоянного тома данные БД пропадут при пересоздании контейнера.
3. **Сервис `api`** — задайте переменные окружения (см. таблицу ниже). `DATABASE_URL` должен указывать на хост `postgres` (имя сервиса в compose), не на `localhost`.
4. **Сервис `app`** — привяжите домен (например `https://azpp.example.com`). Именно этот сервис публикуется наружу; `api` остаётся внутренним.
5. **HTTPS** — включите TLS в Dokploy (Let's Encrypt или свой сертификат). В production API выставляет cookie `azpp_session` с флагом **Secure** (`NODE_ENV=production`), поэтому без HTTPS сессии в браузере не сохранятся.
6. **CORS** — `CORS_ORIGIN` на `api` должен совпадать с URL фронтенда (тот же домен, что на `app`), включая схему `https://`.
7. **Секреты** — задайте `SESSION_SECRET` длинной случайной строкой в UI Dokploy (не коммитьте в git). При необходимости смените пароль Postgres в `POSTGRES_PASSWORD` / `DATABASE_URL`.
8. **Деплой** — запустите сборку и деплой; после старта `api` автоматически применит миграции и сид матрицы (если БД пустая).

## Переменные окружения (`api`)

| Переменная | Пример | Назначение |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://azpp:…@postgres:5432/azpp` | Подключение к Postgres (хост `postgres` — имя сервиса в compose) |
| `SESSION_SECRET` | длинная случайная строка | Секрет для сессий (задаётся в Dokploy; в compose — `${SESSION_SECRET}`) |
| `CORS_ORIGIN` | `https://your-domain` | Origin фронтенда для CORS и cookie |
| `NODE_ENV` | `production` | Режим production (включает Secure cookies) |

Дополнительно в compose задано `PORT=3000` — менять обычно не нужно.

## Архитектура

```
Браузер → HTTPS → app (nginx:80) → /api/* → api:3000
                              ↘ статика SPA
                    postgres:5432 ← api
```

## Проверка после деплоя

- Откройте сайт по HTTPS, зарегистрируйтесь / войдите — сессия должна сохраняться после перезагрузки страницы.
- В DevTools → Network: запросы к `/api/` возвращают 200, cookie `azpp_session` с флагами `HttpOnly`, `Secure`, `SameSite=Lax`.
- Матрица поставщиков загружается с `GET /api/matrix`.

## Локальная отладка (для сравнения)

```powershell
$env:SESSION_SECRET="dev-secret-change-me"
docker compose up --build
```

Фронтенд: `http://localhost:8080`, API только внутри сети compose.
