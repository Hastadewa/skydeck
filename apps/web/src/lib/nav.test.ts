import { describe, expect, it } from 'vitest';
import { sectionLabel } from './nav.js';

describe('sectionLabel', () => {
  it('menampilkan label menu top-level dan halaman detail Platform', () => {
    expect(sectionLabel('/dashboard')).toBe('Dashboard');
    expect(sectionLabel('/platforms')).toBe('Platform');
    expect(sectionLabel('/leads')).toBe('Leads');
    expect(sectionLabel('/traffic')).toBe('Traffic');
    expect(sectionLabel('/platform/tumbuh')).toBe('Platform / Tumbuh');
    expect(sectionLabel('/domains')).toBe('Domain');
    expect(sectionLabel('/storage')).toBe('Storage');
    expect(sectionLabel('/server')).toBe('Server');
    expect(sectionLabel('/kuota')).toBe('Kuota');
    expect(sectionLabel('/settings')).toBe('Pengaturan');
    expect(sectionLabel('/env')).toBe('Pengaturan');
    expect(sectionLabel('/unknown')).toBe('Dashboard');
  });
});
