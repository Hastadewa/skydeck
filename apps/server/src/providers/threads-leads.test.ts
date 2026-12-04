import { describe, expect, it } from 'vitest';
import {
  addLeadToState,
  buildGoogleThreadsSearchUrl,
  buildThreadsRecentSearchUrl,
  computeLeadsStats,
  createDefaultLeadsState,
  findDuplicateLeadByUsername,
  isLeadFollowUpDue,
  parseThreadsInput,
  renderLeadScript,
  updateKeywordInState,
  updateLeadInState,
} from './threads-leads.js';

describe('threads-leads provider', () => {
  it('mem-parsing berbagai format URL Threads dan @username secara bersih', () => {
    expect(
      parseThreadsInput('https://www.threads.com/@MissDeby/post/DJxyz123?xmt=AQF123'),
    ).toEqual({
      username: 'missdeby',
      profileUrl: 'https://www.threads.com/@missdeby',
      postUrl: 'https://www.threads.com/@missdeby/post/DJxyz123',
    });

    expect(parseThreadsInput('https://www.threads.net/@guru_calistung')).toEqual({
      username: 'guru_calistung',
      profileUrl: 'https://www.threads.com/@guru_calistung',
    });

    expect(parseThreadsInput('@Bu.Rina')).toEqual({
      username: 'bu.rina',
      profileUrl: 'https://www.threads.com/@bu.rina',
    });

    expect(parseThreadsInput('not a valid handle!!')).toBeNull();
  });

  it('membangun tautan pencarian Threads Recent dan Google 7 hari dengan benar', () => {
    expect(buildThreadsRecentSearchUrl('invoice les')).toBe(
      'https://www.threads.com/search?q=invoice%20les&serp_type=recent',
    );
    expect(buildGoogleThreadsSearchUrl('laporan les privat', 'w')).toContain(
      'site%3Athreads.com',
    );
    expect(buildGoogleThreadsSearchUrl('laporan les privat', 'w')).toContain('tbs=qdr:w');
  });

  it('mendeteksi duplikat username dan merender variabel skrip Tumbuh', () => {
    const base = createDefaultLeadsState(new Date('2026-12-04T02:00:00Z'));
    const first = addLeadToState(
      base,
      {
        input: 'https://www.threads.com/@missdeby/post/ABC1',
        displayName: 'Miss Deby',
        postExcerpt: 'Capek bikin invoice les manual',
        angle: 'invoice_recap',
        status: 'new',
        note: '',
      },
      new Date('2026-12-04T02:00:00Z'),
    );

    expect(first.duplicate).toBeUndefined();
    expect(findDuplicateLeadByUsername(first.next.leads, '@MISSDEBY')?.id).toBe(first.lead.id);

    const rendered = renderLeadScript(
      'Halo kak {nama} ({username}), coba Tumbuh di {link}',
      first.lead,
    );
    expect(rendered).toBe(
      'Halo kak Miss Deby (@missdeby), coba Tumbuh di https://tumbuh.hastadewa.my.id',
    );
  });

  it('menghitung pengingat follow-up H+3 dan statistik harian WIB', () => {
    const day1 = new Date('2026-12-01T03:00:00Z');
    const day4 = new Date('2026-12-04T05:00:00Z');
    let state = createDefaultLeadsState(day1);

    const added = addLeadToState(
      state,
      {
        input: '@guru_ani',
        postExcerpt: 'Butuh rekap les',
        angle: 'invoice_recap',
        status: 'dm_sent',
        note: '',
      },
      day1,
    );
    state = added.next;
    expect(isLeadFollowUpDue(added.lead, new Date('2026-12-02T03:00:00Z'))).toBe(false);
    expect(isLeadFollowUpDue(added.lead, day4)).toBe(true);

    const addedToday = addLeadToState(
      state,
      {
        input: '@guru_budi',
        postExcerpt: 'Buka bimbel baru',
        angle: 'new_bimbel',
        status: 'new',
        note: '',
      },
      day4,
    );
    state = addedToday.next;
    state = updateLeadInState(state, addedToday.lead.id, { status: 'replied' }, day4).next;
    state = updateKeywordInState(state, state.keywords[0]!.id, { markChecked: true }, day4).next;

    const stats = computeLeadsStats(state, day4);
    expect(stats.totalLeads).toBe(2);
    expect(stats.followUpDue).toBe(1);
    expect(stats.todayOutreach).toBe(1);
    expect(stats.keywordsCheckedToday).toBe(1);
  });
});
