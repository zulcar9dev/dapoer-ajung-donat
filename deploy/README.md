# Deploy Produksi — VPS IDCloudHost (Docker Compose + Caddy)

Panduan menjalankan aplikasi di VPS setelah **Tahap 2** (VPS ter-hardening,
Docker terpasang, domain `app.dapoerajung.my.id` sudah mengarah ke IP VPS).

```text
Push kode ke GitHub (branch main)
  → GitHub Actions membangun Docker image → GHCR
  → VPS: docker compose pull (hanya menarik image jadi, tanpa build)
       ├─ app    Next.js standalone (CMD: prisma migrate deploy, lalu server)
       ├─ db     PostgreSQL internal (port tidak dibuka ke publik)
       └─ caddy  reverse proxy + HTTPS otomatis untuk app.dapoerajung.my.id
```

VPS 2 GB tidak pernah menjalankan build. Semua build terjadi di GitHub Actions.

## 1. Push repo dan pastikan image terbit

1. Commit semua file Tahap 3 (`Dockerfile`, `.github/workflows/docker.yml`,
   folder `deploy/`, perubahan `next.config.ts`) ke branch `main`, lalu push.
2. Buka tab **Actions** di GitHub, tunggu workflow
   *Build and push Docker image* selesai hijau. Image terbit sebagai:
   `ghcr.io/zulcar9dev/dapoer-ajung-donat:latest` dan `:<sha>`.
3. Buka package GHCR tersebut. Jika statusnya **private**, pilih salah satu:
   - Ubah visibilitas package menjadi **public** (image tidak berisi rahasia
     runtime; yang ter-bake hanya variabel `NEXT_PUBLIC_*`), atau
   - Buat token GitHub klasik dengan scope **`read:packages` saja**, lalu
     login di VPS pada langkah 3. Jangan pernah menaruh token di chat/repo.

Variabel build-time `NEXT_PUBLIC_*` diatur di **Settings → Secrets and
variables → Actions → Variables**: `NEXT_PUBLIC_SITE_URL` (bawaan workflow
sudah `https://app.dapoerajung.my.id`), `NEXT_PUBLIC_DEMO_MODE` (bawaan
`false`). Ubah nilai `NEXT_PUBLIC_*` berarti build ulang, bukan edit `.env`.

## 2. Salin file deploy ke VPS

Dari root repo di laptop (PowerShell):

```powershell
scp -P 22022 deploy/docker-compose.yml deploy/Caddyfile deploy/.env.production.example dapoer@103.52.115.51:/opt/dapoer/
```

Login SSH, lalu siapkan `.env` produksi:

```bash
cd /opt/dapoer
cp .env.production.example .env
nano .env
```

Isi `.env` (file ini hanya ada di VPS, `chmod 600` setelah selesai):

| Isi | Keterangan |
|---|---|
| `POSTGRES_PASSWORD` | Kuat, hanya huruf+angka. Hasilkan dengan `openssl rand -hex 24`. Nilai yang sama otomatis dipakai menyusun `DATABASE_URL`. |
| `AUTH_SECRET` | Salin nilai **lama dari Railway** agar sesi login tetap berlaku. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Nilai yang sama seperti di Railway. |
| `CRON_SECRET` | String acak baru, atau samakan dengan webhook secret. Dipakai crontab rekap. |
| `OPENROUTER_API_KEY` | API key yang sama seperti di Railway. |
| `POSTGRES_IMAGE` | Default `postgres:17-alpine`. Bila versi PostgreSQL Railway ternyata 16, ubah ke `postgres:16-alpine` **sebelum** restore. |

```bash
chmod 600 .env
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
```

Bila package GHCR private, login dulu di VPS (token hanya dibaca shell, tidak disimpan di file repo):

```bash
echo "<TOKEN_READ_PACKAGES>" | docker login ghcr.io -u zulcar9dev --password-stdin
```

## 3. Ambil dump database dari Railway

Di laptop (PowerShell, butuh Docker), dengan URL koneksi publik Railway
(**jangan bagikan URL ini ke mana pun**):

```powershell
New-Item -ItemType Directory -Force backups-local
docker run --rm -v "${PWD}\backups-local:/backup" postgres:17-alpine pg_dump "<DATABASE_URL_RAILWAY>" -Fc -f /backup/dapoer-railway.dump
scp -P 22022 backups-local/dapoer-railway.dump dapoer@103.52.115.51:/opt/dapoer/backups/
```

## 4. Deploy pertama dan restore data

Di VPS (`/opt/dapoer`) — urutan ini penting: restore dulu, baru aplikasi jalan.

```bash
docker compose pull
docker compose up -d db
docker compose ps            # tunggu db berstatus healthy
docker compose exec -T db pg_restore -U dapoer -d dapoer --clean --if-exists --no-owner --no-privileges < backups/dapoer-railway.dump
docker compose exec db psql -U dapoer -d dapoer -tc "select count(*) from public.users;"
docker compose up -d         # app + caddy
docker compose logs -f app   # Ctrl+C untuk berhenti mengikuti log
```

Baris log yang harus terlihat: daftar migrasi (kemungkinan besar *no-op*
karena dump sudah berisi skema + tabel `_prisma_migrations`) lalu
`✓ Ready`. Buka `https://app.dapoerajung.my.id` di browser dan login dengan
akun lama (password tidak berubah; sesi lama hanya bertahan bila
`AUTH_SECRET` memang sama dengan Railway).

## 5. Webhook Telegram dan cron rekap

Di VPS, tanpa menampilkan token ke layar:

```bash
BOT_TOKEN=$(grep '^TELEGRAM_BOT_TOKEN=' .env | cut -d= -f2-)
WEBHOOK_SECRET=$(grep '^TELEGRAM_WEBHOOK_SECRET=' .env | cut -d= -f2-)
curl -s "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook?url=https://app.dapoerajung.my.id/api/telegram/webhook&secret_token=${WEBHOOK_SECRET}"
echo
curl -s "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo"
```

Jadwalkan rekap pagi (VPS sudah ber-timezone `Asia/Makassar`, jadi jam 8 di
crontab = 08.00 WITA) dan backup database:

```bash
crontab -e
```

```cron
0 8 * * * curl -fsS -X POST -H "Authorization: Bearer <CRON_SECRET_DARI_ENV>" https://app.dapoerajung.my.id/api/cron/telegram-recap >> /opt/dapoer/backups/recap.log 2>&1
15 2 * * * cd /opt/dapoer && docker compose exec -T db pg_dump -U dapoer -d dapoer -Fc > backups/dapoer-$(date +\%F).dump 2>>backups/backup.log
30 3 * * 0 find /opt/dapoer/backups -name 'dapoer-*.dump' -mtime +14 -delete
```

> Backup yang hanya tersimpan di VPS yang sama tidak melindungi dari
> kegagalan disk/server. Salin dump terbaru secara berkala ke laptop atau
> penyimpanan cloud (`scp` dari VPS), dan uji restore sesekali.

## 6. Update aplikasi & rollback

```bash
# 1) push kode ke main → GitHub Actions membangun image :latest (dan :<sha>)
# 2) di VPS:
cd /opt/dapoer
docker compose pull app
docker compose up -d app
docker compose logs -f app
```

Rollback: setelah rilis bermasalah, ganti baris `IMAGE=` di `.env` menjadi
tag sha rilis sebelumnya (`ghcr.io/zulcar9dev/dapoer-ajung-donat:sha-xxxxxxx`
dari tab Actions), lalu `docker compose pull app && docker compose up -d app`.
Database tidak ikut berubah oleh rollback image.

## Troubleshooting singkat

| Gejala | Periksa |
|---|---|
| Domain tidak terbuka | `docker compose ps`, log `caddy` (sertifikat butuh DNS sudah mengarah + port 80/443 terbuka di ufw) |
| App restart terus | `docker compose logs app` (biasanya `DATABASE_URL`/`.env` salah, atau db belum healthy) |
| Login gagal | `AUTH_SECRET` di `.env` harus sama persis dengan Railway bila memakai sesi lama |
| Webhook Telegram tidak merespons | `getWebhookInfo` di atas; pastikan `TELEGRAM_WEBHOOK_SECRET` sama dengan nilai `secret_token` yang dikirim |
