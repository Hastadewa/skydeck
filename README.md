# Control Tower

Satu layar kendali untuk memantau seluruh infrastruktur pribadi — project **Vercel**, database & analitik **Supabase** (termasuk Founder Analytics **Tumbuh**), **Cloudflare DNS**, **Object Storage** (Cloudflare R2 + Supabase Storage), masa berlaku & kesehatan **Domain**, **Kuota**, serta **Uptime URL / Server**.

- **URL Produksi:** `https://tower.hastadewa.my.id`
- **Akses:** Solo-owner dengan **Login 1-Field Passphrase / Seed Phrase** (tanpa username, tanpa database user)
- **Hosting:** **Cloudflare Workers + Static Assets + Cloudflare R2** (atau opsi self-host Node/PM2 di VPS)

---

## Struktur Monorepo

```text
apps/web         React + Vite + TanStack Router/Query/Table, Tailwind 4
apps/worker      Cloudflare Worker (Hono + Static Assets + R2 state + DNS-over-HTTPS)
apps/server      Fastify (server lokal & opsi self-host VPS + PM2/OS metrics)
packages/shared  Tipe data bersama (@skydeck/shared)
```

---

## Deploy ke Cloudflare Workers + R2 (Utama)

### 1. Deploy Ulang (Harian)

Setiap kali mengubah kode frontend (`apps/web`) atau API Worker (`apps/worker`), jalankan dari root repo:

```powershell
# Windows (PowerShell)
pnpm --filter @skydeck/web build; pnpm --filter @skydeck/worker run deploy
```

```bash
# macOS / Linux
pnpm --filter @skydeck/web build && pnpm --filter @skydeck/worker run deploy
```

Konfigurasi deployment berada di `apps/worker/wrangler.jsonc` (Worker `control-tower`, Static Assets dari `apps/web/dist`, R2 binding `STATE_BUCKET` → bucket `control-tower`, dan custom domain `tower.hastadewa.my.id` dengan SSL otomatis).

### 2. Setup Pertama Kali (Dari Nol)

Jika suatu saat memindahkan ke akun Cloudflare baru:

```powershell
cd apps/worker

# 1. Login OAuth Cloudflare (pakai --browser=false jika tab ganda bikin CSRF error)
npx wrangler login

# 2. Buat bucket R2 untuk menyimpan state JSON Control Tower
npx wrangler r2 bucket create control-tower

# 3. (Opsional) Migrasi file state lokal ke R2 remote
npx wrangler r2 object put control-tower/state/accounts.json --file=../server/accounts.json --remote
npx wrangler r2 object put control-tower/state/platforms.json --file=../server/platforms.json --remote

# 4. Deploy pertama kali (membuat Worker + Custom Domain + SSL)
cd ../..
pnpm --filter @skydeck/web build
cd apps/worker
npx wrangler deploy

# 5. Pasang Worker Secrets (atau pakai `npx wrangler secret bulk secrets.json` lalu hapus filenya)
npx wrangler secret put AUTH_PASSWORD_HASH
npx wrangler secret put AUTH_SECRET
npx wrangler secret put SUPABASE_TOKEN
npx wrangler secret put VERCEL_TOKEN
npx wrangler secret put CLOUDFLARE_TOKEN
npx wrangler secret put R2_ACCOUNT_ID
npx wrangler secret put R2_BUCKET
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
```

### 3. Struktur State di Bucket R2 `control-tower`

Data non-rahasia & daftar tambahan yang dikelola lewat UI disimpan sebagai JSON ringan di bucket R2 `control-tower`:

| Object Key di R2 | Fungsi |
| --- | --- |
| `state/accounts.json` | Daftar akun tambahan Supabase / Vercel (multi-akun) |
| `state/platforms.json` | Daftar platform kustom & tautan project Vercel/Supabase |
| `state/domains.json` | Catatan / tanggal kedaluwarsa manual domain |
| `state/storage.json` | Kredensial bucket S3/R2 kustom tambahan dari UI Storage |
| `state/monitors.json` | Daftar URL target untuk Uptime Monitor |
| `state/overrides.json` | Perubahan pengaturan TTL cache / opsi dari halaman `/settings` |

> **Catatan keamanan:** Token utama (`VERCEL_TOKEN`, `SUPABASE_TOKEN`, `CLOUDFLARE_TOKEN`, `R2_*`, `AUTH_SECRET`, `AUTH_PASSWORD_HASH`) disimpan terenkripsi di **Cloudflare Worker Secrets**, **bukan** di bucket R2 dan **bukan** di repo Git.

---

## Login 1-Field Passphrase & Cara Mengganti Seed Phrase

Control Tower memakai **1 kolom Passphrase / Seed Phrase** yang di-hash menggunakan **Web Crypto `PBKDF2-SHA256`** (`pbkdf2:sha256:100000:<salt>:<hash>`), sehingga verifikasi berjalan < 1 ms di Cloudflare Workers Free Tier sekaligus kompatibel dengan server lokal.

> **Penting:** Jangan pernah menyimpan Seed Phrase asli atau API token di `README.md` atau file yang di-commit ke Git. Simpan Seed Phrase Anda di password manager.

### Cara Membuat / Mengganti Seed Phrase

1. Generate hash PBKDF2-SHA256 untuk frasa baru:

   ```powershell
   pnpm --filter @skydeck/server auth:hash "kata1 kata2 kata3 kata4 kata5 kata6"
   ```

2. Tempel output `pbkdf2:sha256:100000:...` ke `AUTH_PASSWORD_HASH=` di file `.env` lokal.
3. Update secret di Cloudflare Workers:

   ```powershell
   cd apps/worker
   npx wrangler secret put AUTH_PASSWORD_HASH
   ```
   *(Tempel hash yang sama saat diminta, lalu tekan Enter.)*

---

## Strategi Hemat Kuota Cloudflare Workers

Arsitektur Control Tower dirancang agar konsumsi kuota Cloudflare Workers Free Tier (100.000 request/hari) dan R2 tetap minimal:

1. **Static Assets Bypass Worker (`run_worker_first: ["/api/*"]`):** Semua file HTML, JS, CSS, font, dan SVG dilayani langsung oleh Cloudflare Edge Assets dengan **0 Worker invocation**.
2. **Zero Polling di Cloudflare Edge:** Hook `useSystem()` otomatis mematikan polling periodik saat mendeteksi `platform === "Cloudflare Edge"`.
3. **Browser `sessionStorage` Cache (`ct.cache.*`):** Hasil query API disimpan di `sessionStorage` browser selama masih berada dalam `staleTime` (5–30 menit). Refresh halaman (`F5`) atau pindah menu tidak memicu request ke backend. Cache otomatis dibersihkan saat **Logout**, dan bisa dilewati kapan saja melalui tombol **Muat ulang** (`?force=1`).
4. **Isolate Memory Cache di Worker:** Pembacaan state R2 di-cache 60 detik di memori isolate Worker (`createR2StateStore`) dan data provider di-cache sesuai TTL (`CACHE_TTL_MS`, `DOMAINS_CACHE_TTL_MS`, dll.).

---

## Pengembangan Lokal

### Prasyarat
- Node.js 20+
- pnpm 12

### Setup `.env`

Salin `.env.example` menjadi `.env` di root repo (file `.env` sudah masuk `.gitignore`):

```powershell
cp .env.example .env
```

| Variabel | Keterangan |
| --- | --- |
| `AUTH_USERNAME` | Nama label sesi (default `admin`) |
| `AUTH_PASSWORD_HASH` | Hash PBKDF2-SHA256 dari `pnpm --filter @skydeck/server auth:hash "..."` (server lokal juga mendukung hash bcrypt lama) |
| `AUTH_SECRET` | Secret penandatangan cookie sesi (min. 32 karakter acak) |
| `AUTH_SESSION_DAYS` | Masa berlaku sesi login dalam hari (default `7`) |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens |
| `VERCEL_TEAM_ID` | Opsional, untuk project di dalam team Vercel |
| `SUPABASE_TOKEN` | Supabase → Account → Access Tokens (`sbp_…`) |
| `CLOUDFLARE_TOKEN` | Cloudflare → My Profile → API Tokens (izin `Zone:Read` + `DNS:Read`) |
| `R2_ACCOUNT_ID` | Cloudflare Account ID untuk inspeksi bucket R2 |
| `R2_BUCKET` | Nama bucket R2 (pisah koma) atau `*` untuk auto-discover seluruh bucket R2 |
| `R2_ACCESS_KEY_ID` | R2 S3 API Access Key ID (read-only cukup untuk monitoring) |
| `R2_SECRET_ACCESS_KEY` | R2 S3 API Secret Access Key |
| `TUMBUH_SUPABASE_REF` | Opsional, project ref Supabase khusus Tumbuh jika tidak otomatis terdeteksi |
| `CACHE_TTL_MS` | Cache API utama dalam ms (default `300000` / 5 menit) |
| `USAGE_CACHE_TTL_MS` | Cache kuota pemakaian dalam ms (default `900000` / 15 menit) |
| `DOMAINS_CACHE_TTL_MS` | Cache RDAP/WHOIS domain dalam ms (default `43200000` / 12 jam) |
| `TUMBUH_CACHE_TTL_MS` | Cache analitik Tumbuh dalam ms (default `300000` / 5 menit) |

### Menjalankan Dev, Test & Build

```powershell
pnpm install
pnpm dev         # Fastify server :3000 + Vite :5173 (proxy /api)
pnpm typecheck   # Typecheck semua workspace (shared, server, web, worker)
pnpm test        # Unit test semua workspace (Vitest)
pnpm build       # Build shared + web + server
```

---

## Alternatif Self-Host di VPS (Opsional)

Jika ingin menjalankan Control Tower di VPS sendiri (termasuk metrik CPU/RAM/Disk & status PM2 live):

```bash
pnpm install --frozen-lockfile
pnpm build
mkdir -p logs
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Server lokal mendengarkan `127.0.0.1:3000` dan menyajikan `apps/web/dist` beserta fallback SPA. Contoh reverse proxy memakai `Caddyfile`:

```bash
echo 'DOMAIN=tower.hastadewa.my.id' | sudo tee /etc/caddy/environment
sudo cp Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Atau padanan nginx:

```nginx
server {
    server_name tower.hastadewa.my.id;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
