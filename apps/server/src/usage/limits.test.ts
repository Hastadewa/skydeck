import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, loadUsageLimits, mergeLimits } from './limits.js';

describe('mergeLimits', () => {
  it('memakai default saat override kosong', () => {
    expect(mergeLimits(undefined)).toEqual(DEFAULT_LIMITS);
    expect(mergeLimits({})).toEqual(DEFAULT_LIMITS);
  });

  it('mengganti hanya nilai yang valid', () => {
    const limits = mergeLimits({
      vercel: { bandwidthBytes: 5000, requests: 'bukan angka', functionInvocations: -1 },
    });

    expect(limits.vercel.bandwidthBytes).toBe(5000);
    expect(limits.vercel.requests).toBe(DEFAULT_LIMITS.vercel.requests);
    expect(limits.vercel.functionInvocations).toBe(DEFAULT_LIMITS.vercel.functionInvocations);
  });
});

describe('loadUsageLimits', () => {
  it('mengembalikan default saat file tidak ada', () => {
    expect(loadUsageLimits('./file-yang-tidak-ada.json')).toEqual(DEFAULT_LIMITS);
  });
});
