# Skydeck

Satu layar untuk melihat project Vercel, project Supabase, zone/subdomain Cloudflare, dan masa berlaku domain — dibaca langsung dari API resmi lewat server sendiri. Satu pengguna, tanpa database, tanpa aksi tulis.

## Isi repo

```
apps/web       React + Vite + TanStack Router/Query/Table, Tailwind 4
apps/server    Fastify: memegang token, menormalkan API, menyajikan SPA
packages/shared Tipe data bersama
```

## Prasyarat

- Node.js 20+
- pnpm 12
- PM2 (`npm i -g pm2`)
- Caddy 2 (atau nginx)

## Setup

1. Pasang dependensi:

   ```bash
   pnpm install --frozen-lockfile
   ```

2. Salin env dan isi token platform (hanya di server, jangan pernah ke browser):

   ```bash
   cp .env.example .env
   ```

   | Variabel | Keterangan |
   | --- | --- |
   | `VERCEL_TOKEN` | Vercel → Account Settings → Tokens |
   | `SUPABASE_TOKEN` | Supabase → Account → Access Tokens (`sbp_…`) |
   | `CLOUDFLARE_TOKEN` | Cloudflare → My Profile → API Tokens (izin Zone:Read + DNS:Read) |
   | `VERCEL_TEAM_ID` | opsional, untuk project di dalam team |
   | `AUTH_USERNAME` | satu-satunya akun |
   | `AUTH_PASSWORD_HASH` | hash bcrypt, lihat langkah 3 |
   | `AUTH_SECRET` | minimal 32 karakter, mis. `openssl rand -base64 32` |
   | `DOMAINS_FILE` | default `./domains.json` |

3. Buat hash password dan tempel ke `.env`:

   ```bash
   pnpm --filter @skydeck/server auth:hash "passwordmu"
   ```

   Tidak ada registrasi dan tidak ada tabel user — akun ini "seed"-nya.

4. Daftar domain (opsional, untuk domain yang tidak ada di Cloudflare atau butuh nilai manual):

   ```bash
   cp apps/server/domains.example.json domains.json
   ```

   Formatnya array; `registrar`, `expiresAt`, dan `note` boleh diisi manual dan menang atas hasil otomatis:

   ```json
   [
     { "domain": "toko.id", "registrar": "Rumahweb", "note": "toko utama" },
     { "domain": "lamaku.my.id", "expiresAt": "2027-02-01" }
   ]
   ```

5. Build lalu jalankan:

   ```bash
   pnpm build
   mkdir -p logs
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 startup   # sekali per VPS, ikuti perintah yang dicetak
   ```

   Server mendengarkan `127.0.0.1:3000` dan menyajikan `apps/web/dist` beserta fallback SPA.

## Caddy

`Caddyfile` memakai `{$DOMAIN}`. Set domain lewat environment Caddy (unit Debian membaca `/etc/caddy/environment`):

```bash
echo 'DOMAIN=contoh.domain.id' | sudo tee /etc/caddy/environment
sudo cp Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Atau ganti `{$DOMAIN}` langsung dengan domain Anda di `/etc/caddy/Caddyfile`.

Basic auth tidak dipakai; login aplikasi (`/login`, sesi 7 hari) yang menjaga akses.

### Padanan nginx

```nginx
server {
    server_name contoh.domain.id;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Pengembangan

```bash
pnpm dev        # server :3000 + Vite :5173 (proxy /api)
pnpm test
pnpm typecheck
```

`.env` dibaca dari root repo; server juga mencari `.env` di direktori kerjanya.

## Perilaku penting

- Token hanya ada di `.env` server; browser hanya bicara ke `/api/*` dan tidak pernah menerima token.
- Token platform boleh dikosongkan: section platform itu menampilkan "Token … belum diisi" dan halaman lain tetap jalan.
- Cache API 5 menit; `?force=1` (tombol muat ulang) melewatinya. Cache domain 12 jam dan tidak dilewati `force`.
- Kedaluwarsa domain: RDAP (`rdap.org`) → WHOIS port 43 → nilai manual di `domains.json`.
- Satu platform gagal tidak mengosongkan halaman; section lain tetap tampil.
- Semua route `/api/*` kecuali `/api/health` dan `/api/auth/login` butuh sesi.

## Monitoring server

Dashboard punya section **Server** yang memperbarui data tiap 5 detik selama halaman Dashboard terbuka. Tidak ada cache dan tidak ada riwayat di server: `/api/system` selalu mengembalikan snapshot baru, dan sparkline CPU 5 menit hanya hidup di memori browser — hilang saat halaman dimuat ulang.

Sumber datanya:

- CPU dari delta `os.cpus()` antar-polling; sampel pertama setelah server start tampil `—`.
- RAM dari `os.totalmem()` dan `os.freemem()`. Nilai "terpakai" adalah `total - free`, jadi cache Linux ikut terhitung terpakai.
- Disk dari `statfs` direktori kerja server.
- Proses dari `pm2 jlist` (timeout 3 detik).

PM2 harus ada di `PATH` user yang menjalankan Skydeck. Bila tidak ada, panel menulis "PM2 tidak terdeteksi" dan metrik lain tetap tampil. `/api/system` tetap butuh sesi seperti route `/api/*` lain.
