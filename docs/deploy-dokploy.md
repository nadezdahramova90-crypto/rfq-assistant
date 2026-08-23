# Развёртывание в Dokploy (PostgreSQL + API + frontend)

Стек из `docker-compose.yml`: три сервиса — **postgres**, **api**, **app**. Публичная точка входа — **app** (nginx отдаёт SPA и проксирует `/api/` на `api:3000`).

## Окружения

| Окружение | Ветка git | Домен | Compose в Dokploy |
| --- | --- | --- | --- |
| **production** | `main` | `purchasing.dokploy.gcexp.ru` | `purchasing` |
| **development** | `dev` | `dev-purchasing.dokploy.gcexp.ru` | `purchasing-dev` |

### Development (автоматический деплой)

```powershell
$env:DOKPLOY_API_KEY = '<ключ из Dokploy → Settings → API>'
.\.superpowers\sdd\dokploy-deploy-dev.ps1
```

Скрипт создаёт окружение `development` в проекте purchasing, подключает GitHub-репозиторий `nadezdahramova90-crypto/rfq-assistant` (ветка `dev`), задаёт домен и запускает деплой.

## Чеклист

1. **Проект** — в Dokploy создайте проект типа *Docker Compose*, укажите репозиторий и ветку (или загрузите `docker-compose.yml`).
2. **Сервис `postgres`** — убедитесь, что том `azpp_pg` примонтирован к `/var/lib/postgresql/data` (имя тома в compose: `azpp_pg`). Без постоянного тома данные БД пропадут при пересоздании контейнера.
3. **Секреты БД** — в production задайте `POSTGRES_PASSWORD` и согласованный `DATABASE_URL` в UI Dokploy (не коммитьте в git). Значения `azpp` в compose — только dev-дефолты для локального запуска.
4. **Сервис `api`** — задайте переменные окружения (см. таблицу ниже). `DATABASE_URL` должен указывать на хост `postgres` (имя сервиса в compose), не на `localhost`.
5. **Сервис `app`** — привяжите домен (например `https://azpp.example.com`). Именно этот сервис публикуется наружу; `api` и `postgres` остаются внутренними.
6. **HTTPS** — включите TLS в Dokploy (Let's Encrypt или свой сертификат). В production API выставляет cookie `azpp_session` с флагом **Secure** (`NODE_ENV=production`), поэтому без HTTPS сессии в браузере не сохранятся.
7. **CORS** — `CORS_ORIGIN` на `api` должен совпадать с URL фронтенда (тот же домен, что на `app`), включая схему `https://`.
8. **Деплой** — запустите сборку и деплой; после старта `api` автоматически применит миграции и сид матрицы (если БД пустая).

## Переменные окружения

### `postgres`

| Переменная | Пример | Назначение |
| --- | --- | --- |
| `POSTGRES_USER` | `azpp` | Имя пользователя БД (в compose — `${POSTGRES_USER:-azpp}`) |
| `POSTGRES_PASSWORD` | *случайный пароль* | Пароль БД — **обязательно смените в production** |
| `POSTGRES_DB` | `azpp` | Имя базы данных |

Postgres **не** публикует порт 5432 на хост — доступ только из сети compose. Локально: `docker compose exec postgres psql -U azpp -d azpp`.

### `api`

| Переменная | Пример | Назначение |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://azpp:…@postgres:5432/azpp` | Подключение к Postgres (хост `postgres` — имя сервиса в compose) |
| `CORS_ORIGIN` | `https://your-domain` | Origin фронтенда для CORS и cookie |
| `NODE_ENV` | `production` | Режим production (включает Secure cookies) |

Дополнительно в compose задано `PORT=3000` — менять обычно не нужно.

### Сессии

Отдельный секрет для сессий **не требуется**: токен генерируется криптографически случайно (256 бит), в БД хранится только SHA-256 хеш. Достаточно HTTPS (`Secure` cookie) и `HttpOnly`.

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
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

Фронтенд: `http://localhost:8080`, API и Postgres только внутри сети compose.

> В Dokploy у сервиса `app` **нет** проброса порта на хост — маршрутизация идёт через Traefik на внутренний `:80`. Dev-дефолты `azpp`/`azpp` подходят для локального запуска; для production задайте свои значения через env.
