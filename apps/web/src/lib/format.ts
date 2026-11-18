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
