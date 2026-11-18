import { describe, expect, it } from 'vitest';
import { parseRdap } from './rdap.js';

const payload = {
  events: [
    { eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' },
    { eventAction: 'expiration', eventDate: '2027-03-01T00:00:00Z' },
  ],
  entities: [
    {
      roles: ['registrar'],
      vcardArray: ['vcard', [['fn', {}, 'text', 'Rumahweb']]],
    },
  ],
};

describe('parseRdap', () => {
  it('mengambil tanggal kedaluwarsa dan registrar', () => {
    expect(parseRdap(payload)).toEqual({
      expiresAt: '2027-03-01T00:00:00Z',
      registrar: 'Rumahweb',
    });
  });

  it('mengembalikan null saat tidak ada event expiration', () => {
    expect(parseRdap({ events: [] })).toEqual({ expiresAt: null, registrar: null });
  });

  it('tidak melempar saat payload bukan objek', () => {
    expect(parseRdap(null)).toEqual({ expiresAt: null, registrar: null });
  });
});
