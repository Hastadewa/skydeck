import { describe, expect, it } from 'vitest';
import { normalizeWhoisDate, parseWhoisExpiry } from './whois.js';

describe('parseWhoisExpiry', () => {
  it('membaca format ISO', () => {
    expect(parseWhoisExpiry('Domain Name: TOKO.ID\nExpiry Date: 2027-03-01\n')).toBe('2027-03-01');
  });

  it('membaca format 01-Mar-2027', () => {
    expect(parseWhoisExpiry('Expiration Date: 01-Mar-2027\n')).toBe('2027-03-01');
  });

  it('membaca Registry Expiry Date', () => {
    expect(parseWhoisExpiry('Registry Expiry Date: 2027-03-01T00:00:00Z\n')).toBe('2027-03-01');
  });

  it('mengembalikan null saat tidak ada field kedaluwarsa', () => {
    expect(parseWhoisExpiry('Domain Name: TOKO.ID\nStatus: OK\n')).toBeNull();
  });
});

describe('normalizeWhoisDate', () => {
  it('mengubah dd-MMM-yyyy menjadi yyyy-MM-dd', () => {
    expect(normalizeWhoisDate('01-Mar-2027')).toBe('2027-03-01');
  });

  it('mengembalikan null untuk teks yang tidak bisa dibaca', () => {
    expect(normalizeWhoisDate('besok')).toBeNull();
  });
});
