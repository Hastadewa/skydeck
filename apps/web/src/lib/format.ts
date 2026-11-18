export type Tone = 'ok' | 'warn' | 'danger' | 'unknown';

export function expiryTone(daysLeft: number | null): Tone {
  if (daysLeft === null) return 'unknown';
  if (daysLeft > 60) return 'ok';
  if (daysLeft >= 30) return 'warn';
  return 'danger';
}

export function formatDays(daysLeft: number | null): string {
  if (daysLeft === null) return 'tidak diketahui';
  if (daysLeft < 0) return `lewat ${Math.abs(daysLeft)} hari`;
  return `${daysLeft} hari`;
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return '—';

  const seconds = Math.floor((now.getTime() - target.getTime()) / 1000);
  if (seconds < 60) return 'baru saja';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari lalu`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months} bulan lalu`;

  return `${Math.floor(months / 12)} tahun lalu`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

export function formatBytes(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) return '—';

  let scaled = value;
  let unit = 0;
  while (scaled >= 1024 && unit < BYTE_UNITS.length - 1) {
    scaled /= 1024;
    unit += 1;
  }

  const maximumFractionDigits = unit === 0 || scaled >= 100 ? 0 : 1;
  const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits }).format(scaled);
  return `${formatted} ${BYTE_UNITS[unit] ?? 'B'}`;
}

export function formatUptime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—';

  const total = Math.floor(seconds);
  if (total < 60) return '<1 mnt';

  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (days > 0) return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`;
  if (hours > 0) return minutes > 0 ? `${hours} jam ${minutes} mnt` : `${hours} jam`;
  return `${minutes} mnt`;
}

export function usedPercent(used: number, total: number): number | null {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((used / total) * 100)));
}

export function usageTone(percent: number | null): Tone {
  if (percent === null || !Number.isFinite(percent)) return 'unknown';
  if (percent < 70) return 'ok';
  if (percent < 90) return 'warn';
  return 'danger';
}

export function formatLoad(load: [number, number, number] | null): string | null {
  if (!load) return null;
  return `load ${load.map((value) => value.toFixed(2)).join(' / ')}`;
}
