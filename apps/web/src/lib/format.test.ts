import { describe, expect, it } from 'vitest';
import { expiryTone, formatDays, timeAgo } from './format.js';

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
