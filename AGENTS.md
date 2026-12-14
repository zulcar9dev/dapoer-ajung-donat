<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BACKEND:START -->
## VPS (IDCloudHost) + Prisma backend

This project is deployed on a single IDCloudHost VPS via Docker Compose (`deploy/docker-compose.yml`): a Caddy reverse proxy (automatic HTTPS for `app.dapoerajung.my.id`), the Next.js app image from GHCR, and an internal PostgreSQL service. The image is built by GitHub Actions (`.github/workflows/docker.yml`, `next.config.ts` uses `output: "standalone"`); the VPS only pulls and runs it. Data access uses Prisma ORM (`prisma/schema.prisma`, Prisma Client generated to `node_modules/.prisma`) and happens ONLY on the server (Route Handlers / Server Actions). Never access the database from the browser.

- Auth: Auth.js (NextAuth v5) Credentials provider, Argon2id password hashes, JWT session cookie (`AUTH_SECRET`).
- Authorization: application-layer only (verify store membership on the server). No Row Level Security.
- Business logic lives in PostgreSQL functions (ported from the InsForge migrations into `prisma/migrations`), invoked from the server through Prisma (`$queryRaw`/`$transaction`). Each business write runs as a single PostgreSQL transaction that locks stock rows (`SELECT ... FOR UPDATE`) and relies on `CHECK (quantity >= 0)` plus an append-only stock ledger, so stock never goes negative under concurrent devices. Idempotency uses a unique `client_request_id`.
- InsForge coupling removed: `auth.uid()` is replaced by a server-set `app.user_id` session variable, and `auth.users(id)` foreign keys are replaced by the project's own `public.users(id)` table.
- Migrations: run automatically on container start (image CMD → `prisma migrate deploy`, then the standalone server; locally `npm run start` does the same). Generate client: `npx prisma generate`.
- Secrets: live only in `/opt/dapoer/.env` on the VPS (`chmod 600`, never committed). Compose assembles `DATABASE_URL` from `POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB`; `AUTH_SECRET` is carried over from the previous Railway deployment so sessions stay valid. `NEXT_PUBLIC_*` values are build-time only (GitHub Actions repo Variables).
<!-- BACKEND:END -->
