import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, appendSample, sparklinePoints } from './history.js';

describe('appendSample', () => {
  it('menambah sampel di akhir', () => {
    expect(appendSample([1, 2], 3)).toEqual([1, 2, 3]);
  });

  it('mengabaikan null dan NaN', () => {
    expect(appendSample([1], null)).toEqual([1]);
    expect(appendSample([1], Number.NaN)).toEqual([1]);
  });

  it('menyimpan maksimal 60 sampel terbaru', () => {
    const samples = Array.from({ length: HISTORY_LIMIT }, (_, index) => index);
    const next = appendSample(samples, 60);
    expect(next).toHaveLength(HISTORY_LIMIT);
    expect(next[0]).toBe(1);
    expect(next.at(-1)).toBe(60);
  });

  it('menghormati limit kustom', () => {
    expect(appendSample([1, 2, 3], 4, 2)).toEqual([3, 4]);
  });
});

describe('sparklinePoints', () => {
  it('string kosong saat kurang dari dua titik', () => {
    expect(sparklinePoints([], 100, 28)).toBe('');
    expect(sparklinePoints([50], 100, 28)).toBe('');
  });

  it('garis datar di tengah untuk 50 persen', () => {
    expect(sparklinePoints([50, 50], 100, 28)).toBe('0.00,14.00 100.00,14.00');
  });

  it('memetakan 0 ke bawah dan 100 ke atas', () => {
    expect(sparklinePoints([0, 100], 100, 28)).toBe('0.00,28.00 100.00,0.00');
  });

  it('membatasi nilai di luar 0 sampai 100', () => {
    expect(sparklinePoints([150, -10], 100, 28)).toBe('0.00,0.00 100.00,28.00');
  });

  it('string kosong saat max tidak valid', () => {
    expect(sparklinePoints([10, 20], 100, 28, 0)).toBe('');
  });
});
