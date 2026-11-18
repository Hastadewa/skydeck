import { describe, expect, it } from 'vitest';
import {
  expiryTone,
  formatBytes,
  formatDays,
  formatLoad,
  formatUptime,
  timeAgo,
  usageTone,
  usedPercent,
} from './format.js';

describe('expiryTone', () => {
  it('hijau di atas 60 hari', () => {
    expect(expiryTone(61)).toBe('ok');
  });

  it('kuning pada 30 sampai 60 hari', () => {
    expect(expiryTone(60)).toBe('warn');
    expect(expiryTone(30)).toBe('warn');
  });

  it('merah di bawah 30 hari', () => {
    expect(expiryTone(29)).toBe('danger');
  });

  it('unknown saat tidak ada data', () => {
    expect(expiryTone(null)).toBe('unknown');
  });

  it('contoh bar 61/45/12 hari', () => {
    expect(expiryTone(61)).toBe('ok');
    expect(expiryTone(45)).toBe('warn');
    expect(expiryTone(12)).toBe('danger');
  });
});

describe('formatDays', () => {
  it('menulis sisa hari', () => {
    expect(formatDays(43)).toBe('43 hari');
  });

  it('menulis tidak diketahui saat null', () => {
    expect(formatDays(null)).toBe('tidak diketahui');
  });

  it('menulis sudah lewat saat negatif', () => {
    expect(formatDays(-3)).toBe('lewat 3 hari');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-11-18T10:00:00Z');

  it('baru saja untuk beberapa detik', () => {
    expect(timeAgo('2026-11-18T09:59:40Z', now)).toBe('baru saja');
  });

  it('menit', () => {
    expect(timeAgo('2026-11-18T09:57:00Z', now)).toBe('3 menit lalu');
  });

  it('hari', () => {
    expect(timeAgo('2026-11-16T10:00:00Z', now)).toBe('2 hari lalu');
  });

  it('tanda pisah untuk input tidak valid', () => {
    expect(timeAgo('bukan tanggal', now)).toBe('—');
  });
});

describe('formatBytes', () => {
  it('menulis byte tanpa desimal', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
  });

  it('memakai satuan dan desimal koma', () => {
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(1024 ** 3)).toBe('1 GB');
  });

  it('tanda pisah untuk nilai tidak valid', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(undefined)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('formatUptime', () => {
  it('menulis menit, jam, dan hari', () => {
    expect(formatUptime(59)).toBe('<1 mnt');
    expect(formatUptime(90)).toBe('1 mnt');
    expect(formatUptime(3660)).toBe('1 jam 1 mnt');
    expect(formatUptime(86400)).toBe('1 hari');
    expect(formatUptime(90000)).toBe('1 hari 1 jam');
  });

  it('tanda pisah untuk nilai tidak valid', () => {
    expect(formatUptime(null)).toBe('—');
    expect(formatUptime(Number.NaN)).toBe('—');
  });
});

describe('usedPercent', () => {
  it('membulatkan persentase', () => {
    expect(usedPercent(50, 100)).toBe(50);
    expect(usedPercent(1, 3)).toBe(33);
  });

  it('null saat total tidak masuk akal', () => {
    expect(usedPercent(1, 0)).toBeNull();
    expect(usedPercent(1, -10)).toBeNull();
  });

  it('membatasi 0 sampai 100', () => {
    expect(usedPercent(120, 100)).toBe(100);
    expect(usedPercent(-5, 100)).toBe(0);
  });
});

describe('usageTone', () => {
  it('hijau di bawah 70', () => {
    expect(usageTone(69)).toBe('ok');
    expect(usageTone(0)).toBe('ok');
  });

  it('kuning 70 sampai 89', () => {
    expect(usageTone(70)).toBe('warn');
    expect(usageTone(89)).toBe('warn');
  });

  it('merah 90 ke atas', () => {
    expect(usageTone(90)).toBe('danger');
    expect(usageTone(100)).toBe('danger');
  });

  it('unknown saat null', () => {
    expect(usageTone(null)).toBe('unknown');
  });
});

describe('formatLoad', () => {
  it('menulis load 1, 5, dan 15 menit', () => {
    expect(formatLoad([0.42, 0.61, 1.5])).toBe('load 0.42 / 0.61 / 1.50');
  });

  it('null saat load tidak tersedia', () => {
    expect(formatLoad(null)).toBeNull();
  });
});
