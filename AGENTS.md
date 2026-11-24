<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BACKEND:START -->
## Railway + Prisma backend

This project is deployed on Railway: a Next.js service plus a Railway PostgreSQL service. Data access uses Prisma ORM (`prisma/schema.prisma`, Prisma Client generated to `node_modules/.prisma`) and happens ONLY on the server (Route Handlers / Server Actions). Never access the database from the browser.

- Auth: Auth.js (NextAuth v5) Credentials provider, Argon2id password hashes, JWT session cookie (`AUTH_SECRET`).
- Authorization: application-layer only (verify store membership on the server). No Row Level Security.
- Business logic lives in PostgreSQL functions (ported from the InsForge migrations into `prisma/migrations`), invoked from the server through Prisma (`$queryRaw`/`$transaction`). Each business write runs as a single PostgreSQL transaction that locks stock rows (`SELECT ... FOR UPDATE`) and relies on `CHECK (quantity >= 0)` plus an append-only stock ledger, so stock never goes negative under concurrent devices. Idempotency uses a unique `client_request_id`.
- InsForge coupling removed: `auth.uid()` is replaced by a server-set `app.user_id` session variable, and `auth.users(id)` foreign keys are replaced by the project's own `public.users(id)` table.
- Migrations: run automatically on start (`npm run start` → `prisma migrate deploy`). Generate client: `npx prisma generate`.
- Secrets: `DATABASE_URL` and `AUTH_SECRET` come from Railway Variables; never hardcode or commit them.
<!-- BACKEND:END -->
