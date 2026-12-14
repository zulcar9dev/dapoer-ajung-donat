# syntax=docker/dockerfile:1
#
# Image produksi Dapoer Ajung (Next.js standalone + Prisma).
# Build dilakukan di CI (GitHub Actions), VPS hanya menjalankan image jadi:
#   docker compose pull && docker compose up -d
# Lihat deploy/README.md.

FROM node:22-alpine AS deps
# libc6-compat: binary SWC Next.js di Alpine. openssl: engine Prisma.
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY package.json package-lock.json ./
# schema.prisma harus ada sebelum `npm ci` karena postinstall menjalankan
# `prisma generate`.
COPY prisma ./prisma
RUN npm ci

# Pohon node_modules produksi yang lengkap untuk runner. CLI Prisma
# (`migrate deploy`) membutuhkan dependensi transitif (@prisma/engines,
# @prisma/config -> effect -> fast-check, dst.) yang tidak ter-trace oleh
# Next.js standalone karena tidak dipakai kode aplikasi — menyalin
# sebagian terbukti gagal runtime (MODULE_NOT_FOUND). Satu-satunya cara
# yang tertutup secara dependensi adalah install produksi penuh.
FROM node:22-alpine AS prod-deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev

FROM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Variabel NEXT_PUBLIC_* di-inline ke bundle saat build (tidak bisa diubah
# lewat .env runtime). Nilainya diisi GitHub Actions dari repo Variables.
ARG NEXT_PUBLIC_SITE_URL=https://app.dapoerajung.my.id
ARG NEXT_PUBLIC_DEMO_MODE=false
ARG NEXT_PUBLIC_DEMO_EMAIL=
ARG NEXT_PUBLIC_DEMO_PASSWORD=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_DEMO_MODE=$NEXT_PUBLIC_DEMO_MODE \
    NEXT_PUBLIC_DEMO_EMAIL=$NEXT_PUBLIC_DEMO_EMAIL \
    NEXT_PUBLIC_DEMO_PASSWORD=$NEXT_PUBLIC_DEMO_PASSWORD \
    NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npm run build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs

# Output standalone Next.js (server.js + file hasil tracing).
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# node_modules produksi lengkap (berisi generated Prisma Client, CLI
# `prisma` beserta seluruh dependensi transitifnya, dan binary native
# Argon2). Diletakkan SETELAH standalone agar menimpa/memastikan pohon
# dependensi Prisma tertutup sempurna.
COPY --from=prod-deps --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json

USER nextjs
EXPOSE 3000
# Migrasi diterapkan dulu, baru server standalone dijalankan.
CMD ["sh", "-c", "node ./node_modules/prisma/build/index.js migrate deploy && node server.js"]
