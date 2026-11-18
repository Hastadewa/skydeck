# Server Monitoring — Design

Tanggal: 2026-11-18
Status: disetujui untuk direncanakan
Bagian dari: Skydeck v2 (Dashboard)

## Intent

Dashboard Skydeck saat ini hanya menjawab "bagaimana project dan domain saya?".
Pertanyaan berikutnya yang paling sering muncul saat mengelola VPS adalah
"bagaimana server yang menjalankan semua ini?". Fitur ini menambahkan satu
section **Server** di Dashboard: CPU, RAM, disk, load, uptime, dan status
proses PM2 — supaya satu layar cukup untuk melihat platform sekaligus mesinnya.

## Goals

- Menampilkan snapshot server yang **jujur** dan cukup untuk mendeteksi masalah:
  CPU %, RAM terpakai/total, disk terpakai/total, load 1/5/15 menit, uptime,
  hostname, dan platform.
- Menampilkan daftar proses PM2: nama, status, jumlah restart, memori, CPU,
  dan umur proses.
- Data live: diperbarui tiap 5 detik selama Dashboard terbuka.
- Tren CPU ~5 menit terakhir sebagai sparkline, dikumpulkan di browser.
- Tetap berguna saat PM2 tidak ada atau disk tidak terbaca: bagian itu
  menampilkan keterangan, metrik lain tetap tampil.
- Tanpa dependency baru, tanpa database, tanpa riwayat di server.

## Non-goals

- Riwayat metrik di server, grafik harian, alerting, notifikasi.
- Aksi tulis: start/stop/restart PM2, kill proses, bersihkan disk.
- Monitoring multi-server / agent.
- Metrik per-core, suhu, network I/O, GPU.
- Halaman `/server` terpisah. Section ini hanya di Dashboard.

## Anti-goals

- Menampilkan `0%` atau `0 B` saat data tidak tersedia. Nilai yang tidak
  diketahui harus `—`.
- Membuat Dashboard gagal total karena PM2 tidak terpasang.
- Mengarang riwayat dari data yang tidak pernah diambil.
- Menambah cache di `/api/system` yang membuat angka terlihat "beku".

## Constraints

- `/api/system` berada di balik login yang sama dengan `/api/*` lain.
- Tidak ada cache HTTP maupun cache server; `cache-control: no-store`.
- Hanya memakai modul bawaan Node: `node:os`, `node:fs/promises` (`statfs`),
  dan `node:child_process` (`execFile`).
- Token platform tidak berubah; fitur ini tidak memanggil API eksternal.
- Timeout pembacaan PM2: 3000 ms agar tidak menahan request.
- UI berbahasa Indonesia, light/dark, memakai komponen dan token warna yang ada.
- Polling hanya berjalan saat section Dashboard ter-mount; pindah halaman
  menghentikannya.
- Maksimal 60 sampel CPU di browser (60 × 5 dtk = 5 menit), hilang saat reload.

## Approaches

### A. Riwayat di database + grafik panjang

Simpan sampel ke SQLite/Postgres, tampilkan grafik 24 jam. Paling kuat untuk
analisis, tetapi melanggar prinsip Skydeck saat ini: satu user, tanpa database,
tanpa riwayat. Menambah tabel, migrasi, dan pembersihan data. Ditolak.

### B. Live snapshot + sparkline di browser (dipilih)

Server hanya menjawab "kondisi sekarang". Browser menyimpan 60 sampel terakhir
di memori untuk sparkline. Tidak ada skema data baru, tidak ada penulisan,
tidak ada klaim tren yang tidak bisa dibuktikan. Kelemahannya: setelah reload
sparkline kosong dan baru terisi lagi — ini diterima dan ditulis di UI
("5 menit terakhir", bukan "riwayat").

### C. Agent monitoring (Netdata/Prometheus)

Pasang agent dan embed grafiknya. Jauh lebih lengkap, tetapi menambah service,
port, dependency, dan permukaan serangan baru di VPS yang sama. Berlebihan
untuk satu pengguna dan satu halaman. Ditolak.

**Pilihan: B.** Alasan: memenuhi kebutuhan "lihat kondisi server sekarang"
dengan perubahan terkecil, konsisten dengan arsitektur tanpa database, dan
setiap angka bisa dipertanggungjawabkan asalnya.

## API

`GET /api/system` — butuh sesi. Tanpa query parameter; `force` tidak relevan
karena tidak ada cache.

```ts
interface SystemMetrics {
  sampledAt: string;              // ISO, waktu snapshot
  hostname: string;
  platform: string;               // process.platform
  uptimeSeconds: number;
  cpu: {
    usagePercent: number | null;  // null pada sampel pertama
    cores: number;
    load: [number, number, number] | null; // null di Windows
  };
  memory: { totalBytes: number; usedBytes: number };
  disk: { path: string; totalBytes: number; usedBytes: number } | null;
  pm2: {
    available: boolean;           // false = pm2 tidak ada / gagal dibaca
    services: ServiceRow[];
    error: string | null;         // pesan siap tampil saat available=false
  };
}

interface ServiceRow {
  name: string;
  status: string;                 // status mentah PM2: online, stopped, errored, ...
  restarts: number;
  memoryBytes: number;
  cpu: number;                    // persen dari monit.cpu
  uptimeMs: number | null;        // null kalau pm_uptime tidak masuk akal
}
```

Envelope tetap `ApiResponse<SystemMetrics>` (`{ ok, data, fetchedAt }`).

### Cara angka dihitung

- **CPU**: delta waktu CPU gabungan dari `os.cpus()` sejak pembacaan
  sebelumnya. Sampel pertama `null`; sampel berikutnya adalah rata-rata sejak
  polling terakhir (5 detik). Nilai dibulatkan 0–100.
- **Load**: `os.loadavg()` apa adanya; `null` di Windows karena nilainya selalu 0
  dan menyesatkan.
- **RAM**: `os.totalmem()` dan `os.freemem()`, `used = total - free`. Ini
  definisi "free", bukan "available"; cache Linux ikut terhitung terpakai.
  Keterbatasan ini dicatat di README.
- **Disk**: `statfs(process.cwd())`; `total = bsize × blocks`,
  `used = total - bsize × bavail`. Gagal → `null`.
- **Uptime**: `os.uptime()`.
- **PM2**: `pm2 jlist`, ambil array JSON dari output (toleran terhadap baris
  pembuka), lalu map `name`, `pm2_env.status`, `pm2_env.restart_time`,
  `monit.memory`, `monit.cpu`, `pm2_env.pm_uptime`. Proses tanpa nama dilewati.
  PM2 tidak ada (ENOENT), timeout, atau output rusak → `available: false`
  dengan pesan Indonesia; endpoint tetap 200.

## UI

Section **Server** di Dashboard, setelah kartu KPI dan panel "Perlu perhatian",
sebelum grafik platform. Section selalu dirender, termasuk saat semua platform
gagal — monitoring server tidak boleh ikut hilang.

- Header: "Server", hostname, "diperbarui …".
- Empat kartu: CPU (dengan sparkline), RAM, Disk, Uptime.
  - Nilai utama besar; detail kecil di bawah.
  - Bar pemakaian untuk CPU/RAM/Disk: hijau `<70%`, kuning `<90%`, merah `≥90%`.
  - Tidak ada data → `—` dan bar tidak dirender.
- Sparkline CPU: 60 sampel, tinggi ringkas, tanpa sumbu. Sebelum 2 sampel,
  tampil "Mengumpulkan tren…".
- Tabel **Proses PM2**: Nama (mono), Status (dot berwarna), Restart, Memori,
  CPU, Umur. `available: false` → baris keterangan "PM2 tidak terdeteksi";
  daftar kosong → "Tidak ada proses PM2."
- Error request → `SectionError` dengan tombol coba lagi; polling tetap jalan.
- Loading pertama → kartu pulse, bukan angka palsu.

## Edge cases

| Kondisi | Perilaku |
| --- | --- |
| Request pertama setelah server start | `cpu.usagePercent: null`, UI `—`; sampel kedua sudah terisi |
| PM2 tidak terpasang | `pm2.available: false`, pesan "PM2 tidak terdeteksi"; metrik lain normal |
| `pm2 jlist` mengeluarkan teks sebelum JSON | Parser mengambil dari `[` pertama sampai `]` terakhir |
| Proses PM2 tanpa `monit`/`pm2_env` | Field angka jadi 0, baris tetap tampil; status `unknown` |
| `statfs` gagal | `disk: null`, kartu Disk `—` + "tidak tersedia" |
| Windows (dev) | Load `null` dan tidak ditampilkan; CPU/RAM/disk tetap jalan |
| Dashboard ditinggal | Polling berhenti karena komponen unmount |
| Reload halaman | Sparkline kosong lagi; tidak ada klaim riwayat |
| Semua platform lain gagal | Section Server tetap tampil dan tetap polling |

## Testing

- Unit murni: matematika CPU, parser PM2 (termasuk output kotor), format
  byte/uptime/persen, riwayat sampel, dan titik sparkline.
- Route: 401 tanpa sesi, 200 + `no-store` dengan sesi, error sampler → 500.
- Sampler: PM2 gagal tidak menjatuhkan snapshot; disk gagal → `null`.
- Tanpa DOM test (proyek belum punya testing-library); komponen dijaga tipis
  dan logikanya ditaruh di helper murni.
- Verifikasi akhir: `pnpm test`, `pnpm typecheck`, `pnpm build`, smoke test
  `/api/system` dengan PM2 tidak terpasang.

## Yang diserahkan ke builder

- Nama file/komponen dan pembagian task ada di plan.
- Ambang warna 70/90, jumlah sampel 60, dan interval 5 detik adalah keputusan
  desain ini; jangan diubah tanpa mengubah spec.
- Detail copy kecil (mis. "Mengumpulkan tren…") boleh disesuaikan selama tetap
  berbahasa Indonesia dan jujur soal ketiadaan data.
