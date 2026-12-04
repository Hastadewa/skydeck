import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type {
  ThreadsKeywordIntent,
  ThreadsLead,
  ThreadsLeadAngle,
  ThreadsLeadKeyword,
  ThreadsLeadScript,
  ThreadsLeadsState,
  ThreadsLeadStatus,
  ThreadsPostIdea,
} from '@skydeck/shared';

export const TUMBUH_PUBLIC_URL = 'https://tumbuh.hastadewa.my.id';

export const THREADS_LEAD_STATUSES = [
  'new',
  'replied',
  'dm_sent',
  'interested',
  'converted',
  'skipped',
] as const satisfies readonly ThreadsLeadStatus[];

export const THREADS_LEAD_ANGLES = [
  'report_pdf',
  'invoice_recap',
  'new_bimbel',
  'paud_indicator',
  'follow_up',
] as const satisfies readonly ThreadsLeadAngle[];

export const THREADS_KEYWORD_INTENTS = [
  'high_intent',
  'pain_point',
  'audience',
] as const satisfies readonly ThreadsKeywordIntent[];

export const DEFAULT_TUMBUH_KEYWORDS: ThreadsLeadKeyword[] = [
  { id: 'kw-laporan-les', query: 'laporan les privat', intent: 'high_intent', note: 'Cari alat/template laporan les' },
  { id: 'kw-invoice-les', query: 'invoice les', intent: 'high_intent', note: 'Butuh tagihan bulanan ke ortu' },
  { id: 'kw-tagihan-les', query: 'tagihan les bulanan', intent: 'high_intent', note: 'Sangat dekat dengan fitur Invoice Tumbuh' },
  { id: 'kw-rekap-sesi', query: 'rekap pertemuan les', intent: 'high_intent', note: 'Sering lupa jumlah pertemuan' },
  { id: 'kw-aplikasi-bimbel', query: 'aplikasi bimbel', intent: 'high_intent', note: 'Aktif mencari rekomendasi software' },
  { id: 'kw-laporan-anak', query: 'laporan perkembangan anak', intent: 'high_intent', note: 'Cocok untuk format Indikator & PDF' },
  { id: 'kw-guru-les', query: 'guru les privat', intent: 'pain_point', note: 'Curhat harian guru les privat' },
  { id: 'kw-calistung', query: 'les calistung', intent: 'pain_point', note: 'Segmen besar pengguna aktif Tumbuh' },
  { id: 'kw-mengaji', query: 'guru mengaji privat', intent: 'pain_point', note: 'Cocok untuk format Catatan Ringkas + Invoice' },
  { id: 'kw-rekap-absen', query: 'rekap absen les', intent: 'pain_point', note: 'Pain point rekap manual di catatan/WA' },
  { id: 'kw-buka-bimbel', query: 'buka bimbel', intent: 'audience', note: 'Owner baru butuh identitas PDF profesional' },
  { id: 'kw-laporan-paud', query: 'laporan harian paud', intent: 'audience', note: 'Guru PAUD/TK & terapis anak' },
];

export const DEFAULT_TUMBUH_SCRIPTS: ThreadsLeadScript[] = [
  {
    angle: 'report_pdf',
    label: 'Laporan & PDF ke Orang Tua',
    replyTemplate:
      'Relate banget kak {nama}, bikin laporan les satu-satu memang makan waktu ya. Kebetulan aku bikin web kecil gratisan buat bantu guru les biar tinggal catat sesi langsung jadi PDF rapi pakai nama bimbel & tanda tangan sendiri. Kalau berkenan coba, boleh aku kirim link-nya di DM kak?',
    dmTemplate:
      'Halo kak {nama}, salam kenal aku Reza 👋 Tadi lihat postingan kakak soal laporan les. Kebetulan aku bikin Tumbuh ({link}) — web gratis buat bantu guru les catat pertemuan & langsung jadi PDF rapi pakai kop nama bimbel & tanda tangan. Bisa langsung coba gratis tanpa install aplikasi, semoga membantu ya kak!',
    followUpTemplate:
      'Halo kak {nama}, cuma mau sapa ringan — kemarin sempat lihat-lihat Tumbuh ({link})? Kalau ada yang bingung pas setup nama bimbel atau tanda tangan PDF, kabari aja ya kak, siap bantu 😊',
  },
  {
    angle: 'invoice_recap',
    label: 'Rekap Sesi & Invoice Bulanan',
    replyTemplate:
      'Setuju kak {nama}, pas akhir bulan ngitung ulang jumlah pertemuan & bikin tagihan ke orang tua itu sering bikin pusing. Aku sempat bikin web gratisan buat rekap sesi otomatis jadi PDF Invoice siap kirim WA. Kalau mau lihat-lihat, boleh aku DM link-nya kak?',
    dmTemplate:
      'Halo kak {nama}, salam kenal aku Reza 👋 Tadi baca curhatan kakak soal rekap & tagihan les. Boleh coba Tumbuh di {link} — gratis dipakai guru les, setiap sesi yang dicatat otomatis masuk rekap bulanan & langsung jadi PDF Invoice siap kirim ke WA orang tua. Semoga meringankan kerjaan akhir bulan ya kak!',
    followUpTemplate:
      'Halo kak {nama}, semoga lancar ngajarnya minggu ini! Kalau nanti pas akhir bulan butuh bantuan coba fitur rekap & invoice otomatis di Tumbuh ({link}), tinggal chat aku aja ya kak 🙌',
  },
  {
    angle: 'new_bimbel',
    label: 'Baru Buka Les / Bimbel Rumahan',
    replyTemplate:
      'Semangat kak {nama} buat les/bimbel barunya! Keren banget langkah awalnya. Kalau butuh alat gratisan buat catatan sesi & bikin laporan/invoice PDF biar bimbelnya langsung kelihatan rapi pakai logo & tanda tangan sendiri, aku ada web kecil yang bisa dicoba — mau aku kirim link-nya kak?',
    dmTemplate:
      'Halo kak {nama}, selamat ya baru mulai buka les/bimbel! Aku Reza — karena keluargaku juga banyak yang guru, aku bikin Tumbuh ({link}), web gratis buat bantu pengajar cetak laporan & invoice PDF rapi pakai nama bimbel, logo, dan tanda tangan sendiri. Gratis 100%, semoga bantu bikin orang tua makin percaya ya kak!',
    followUpTemplate:
      'Halo kak {nama}, gimana perkembangan les barunya minggu ini? Kalau butuh dibantu setup awal Tumbuh ({link}) biar kop PDF bimbelnya langsung rapi, kabari aja ya kak 😊',
  },
  {
    angle: 'paud_indicator',
    label: 'PAUD / TK / Calistung & Indikator',
    replyTemplate:
      'MasyaAllah semangat terus kak {nama}! Kalau lagi butuh cara lebih cepat bikin laporan perkembangan anak (pakai indikator + foto kegiatan), aku bikin web gratisan yang hasilnya langsung jadi PDF A4 rapi untuk orang tua. Mau aku kirim link-nya di DM kak?',
    dmTemplate:
      'Halo kak {nama}, salam kenal aku Reza 👋 Aku bikin Tumbuh ({link}) — web gratis buat guru les/PAUD/calistung yang sudah punya 80+ indikator perkembangan (bisa diedit sendiri) + foto kegiatan, tinggal centang langsung jadi PDF rapi buat dikirim ke orang tua. Boleh dicoba gratis ya kak!',
    followUpTemplate:
      'Halo kak {nama}, izin follow-up singkat — kemarin sempat coba template indikator perkembangan di Tumbuh ({link})? Kalau mau tambah kategori indikator khusus kelas kakak, bisa langsung diatur di menu Indikator ya kak ✨',
  },
  {
    angle: 'follow_up',
    label: 'Follow-up H+3 Sopan',
    replyTemplate:
      'Terima kasih sudah respons kak {nama}! Aku kirim detail & link-nya ke DM ya biar gampang dibuka kapan saja 🙌',
    dmTemplate:
      'Halo kak {nama}, ini link Tumbuh yang tadi kita obrolin: {link} — langsung bisa dipakai gratis di HP atau laptop (ada akun demo juga kalau mau lihat dulu). Kalau ada masukan fitur atau kendala, langsung kabari aku di sini ya kak!',
    followUpTemplate:
      'Halo kak {nama}, izin sapa sebentar — gimana setelah coba Tumbuh ({link})? Kalau ada fitur yang kurang cocok sama cara ngajar kakak, boleh banget cerita biar aku bantu perbaiki 🙏',
  },
];

export const DEFAULT_TUMBUH_POST_IDEAS: ThreadsPostIdea[] = [
  {
    id: 'idea-family-story',
    title: 'Story Keluarga Guru (Soft Magnet)',
    hook: 'Ibu & tanteku guru, jadi aku lihat sendiri capeknya rekap les tiap akhir bulan...',
    body: `Ibu dan tanteku guru, jadi aku sering lihat sendiri repotnya guru les privat: selesai ngajar masih harus bikin laporan perkembangan anak satu-satu, lalu akhir bulan rekap jumlah pertemuan & bikin tagihan manual di WA.

Akhirnya aku bikin web kecil gratisan bernama Tumbuh — cukup catat pertemuan dari HP, otomatis jadi:
• PDF Laporan Harian / Bulanan rapi (bisa pasang nama bimbel, logo & tanda tangan)
• Rekap & Invoice tagihan siap kirim ke WA orang tua

Gratis dipakai & tanpa install aplikasi. Ada guru les privat / pemilik bimbel di sini yang mau coba? Komen "mau" nanti aku kirim link-nya ya 🙌`,
  },
  {
    id: 'idea-invoice-pain',
    title: 'Pain Point Tagihan Akhir Bulan',
    hook: 'Guru les privat di sini biasanya rekap tagihan bulanan ke orang tua pakai apa?',
    body: `Penasaran nih, guru les privat / calistung / mengaji di sini biasanya kirim tagihan bulanan ke orang tua pakai catatan WA biasa, Excel, atau Canva?

Aku baru bikin fitur Rekap & Invoice otomatis di web gratisanku — sekali catat sesi, akhir bulan tinggal 1 klik langsung keluar rincian tanggal, materi, total biaya, plus pesan WA sopan yang tinggal kirim.

Yang mau coba gratisan buat bulan ini, komen aja ya — nanti aku share link-nya!`,
  },
  {
    id: 'idea-build-in-public',
    title: 'Build in Public (Tanya Feedback Guru)',
    hook: 'Kemarin 60+ guru les coba web gratis yang aku bikin, dan ada 1 masukan menarik...',
    body: `Bulan ini udah ada 60+ guru les privat & bimbel rumahan yang pakai web catatan les gratisan yang aku bangun.

Serunya dari ngobrol langsung sama para guru, aku baru sadar kebutuhan tiap pengajar beda-beda: ada yang cuma butuh Catatan Ringkas (materi + invoice), ada juga yang butuh Laporan Perkembangan lengkap pakai indikator & foto.

Buat Bapak/Ibu guru les di Threads, bagian administrasi apa sih yang paling bikin capek selama ngajar? Siapa tahu bisa aku bantu bikinkan fiturnya di Tumbuh 👇`,
  },
  {
    id: 'idea-before-after',
    title: 'Pamer Hasil PDF Kop Bimbel',
    hook: 'Biar les privat rumahan kelihatan seprofesional lembaga besar...',
    body: `Menurutku salah satu hal kecil yang bikin orang tua makin percaya sama guru les privat adalah laporan belajar & invoice yang rapi — ada nama bimbel, tanggal pertemuan, materi yang dipelajari, dan tanda tangan pengajar.

Makanya di Tumbuh aku bikin biar guru cukup isi profil 30 detik sekali, lalu semua laporan PDF & invoice otomatis tercetak rapi dari HP. Gratis 100%.

Mau coba langsung? Cek link di bio atau komen di bawah ya, nanti aku kirim link + akun demonya ✨`,
  },
];

export const createLeadSchema = z.object({
  input: z.string().trim().min(1, 'Link Threads atau @username wajib diisi').max(500),
  displayName: z.string().trim().max(80).optional(),
  postExcerpt: z.string().trim().max(1000).default(''),
  sourceKeyword: z.string().trim().max(120).optional(),
  angle: z.enum(THREADS_LEAD_ANGLES).default('report_pdf'),
  status: z.enum(THREADS_LEAD_STATUSES).default('new'),
  note: z.string().trim().max(500).default(''),
});

export const updateLeadSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  postUrl: z.string().trim().max(500).optional(),
  postExcerpt: z.string().trim().max(1000).optional(),
  sourceKeyword: z.string().trim().max(120).optional(),
  angle: z.enum(THREADS_LEAD_ANGLES).optional(),
  status: z.enum(THREADS_LEAD_STATUSES).optional(),
  note: z.string().trim().max(500).optional(),
  lastContactedAt: z.string().trim().max(64).nullable().optional(),
  nextFollowUpAt: z.string().trim().max(64).nullable().optional(),
});

export const createKeywordSchema = z.object({
  query: z.string().trim().min(2, 'Keyword minimal 2 karakter').max(100),
  intent: z.enum(THREADS_KEYWORD_INTENTS).default('high_intent'),
  note: z.string().trim().max(180).optional(),
});

export const updateKeywordSchema = z.object({
  query: z.string().trim().min(2).max(100).optional(),
  intent: z.enum(THREADS_KEYWORD_INTENTS).optional(),
  note: z.string().trim().max(180).optional(),
  markChecked: z.boolean().optional(),
});

export const updateSettingsSchema = z.object({
  dailyTarget: z.number().int().min(1).max(50).optional(),
  scripts: z
    .array(
      z.object({
        angle: z.enum(THREADS_LEAD_ANGLES),
        label: z.string().trim().min(1).max(80),
        replyTemplate: z.string().trim().min(1).max(1000),
        dmTemplate: z.string().trim().min(1).max(1000),
        followUpTemplate: z.string().trim().min(1).max(1000),
      }),
    )
    .optional(),
});

const storedKeywordSchema = z.object({
  id: z.string().min(1),
  query: z.string().min(1),
  intent: z.enum(THREADS_KEYWORD_INTENTS),
  note: z.string().optional(),
  lastCheckedAt: z.string().optional(),
});

const storedScriptSchema = z.object({
  angle: z.enum(THREADS_LEAD_ANGLES),
  label: z.string().min(1),
  replyTemplate: z.string(),
  dmTemplate: z.string(),
  followUpTemplate: z.string(),
});

const storedPostIdeaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  hook: z.string(),
  body: z.string(),
});

const storedLeadSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  displayName: z.string().optional(),
  profileUrl: z.string().min(1),
  postUrl: z.string().optional(),
  postExcerpt: z.string(),
  sourceKeyword: z.string().optional(),
  angle: z.enum(THREADS_LEAD_ANGLES),
  status: z.enum(THREADS_LEAD_STATUSES),
  note: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastContactedAt: z.string().optional(),
  nextFollowUpAt: z.string().optional(),
});

const storedStateSchema = z.object({
  dailyTarget: z.number().int().min(1).max(50),
  keywords: z.array(storedKeywordSchema),
  leads: z.array(storedLeadSchema),
  scripts: z.array(storedScriptSchema),
  postIdeas: z.array(storedPostIdeaSchema).optional(),
  updatedAt: z.string(),
});

export interface ParsedThreadsInput {
  username: string;
  profileUrl: string;
  postUrl?: string;
}

/**
 * Mengekstrak `@username`, URL profil, dan URL post bersih (tanpa query `?xmt=...`)
 * dari berbagai format link Threads (`threads.com`, `threads.net`) atau handle mentah.
 */
export function parseThreadsInput(raw: string): ParsedThreadsInput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle full URL (with or without protocol)
  const urlCandidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /(?:^|www\.)threads\.(?:com|net)\//i.test(trimmed)
      ? `https://${trimmed}`
      : null;

  if (urlCandidate) {
    try {
      const parsed = new URL(urlCandidate);
      const host = parsed.hostname.toLowerCase();
      if (host.endsWith('threads.com') || host.endsWith('threads.net')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const handlePart = parts.find((p) => p.startsWith('@')) ?? parts[0];
        const username = normalizeThreadsUsername(handlePart ?? '');
        if (!username) return null;
        const postIdx = parts.findIndex((p) => p.toLowerCase() === 'post');
        const postCode = postIdx >= 0 ? parts[postIdx + 1] : undefined;
        const profileUrl = `https://www.threads.com/@${username}`;
        const postUrl = postCode ? `${profileUrl}/post/${postCode}` : undefined;
        return { username, profileUrl, ...(postUrl ? { postUrl } : {}) };
      }
    } catch {
      return null;
    }
  }

  const username = normalizeThreadsUsername(trimmed);
  if (!username) return null;
  return {
    username,
    profileUrl: `https://www.threads.com/@${username}`,
  };
}

export function normalizeThreadsUsername(raw: string): string | null {
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,40}$/.test(cleaned)) return null;
  return cleaned;
}

export function buildThreadsRecentSearchUrl(query: string): string {
  return `https://www.threads.com/search?q=${encodeURIComponent(query.trim())}&serp_type=recent`;
}

export function buildThreadsTopSearchUrl(query: string): string {
  return `https://www.threads.com/search?q=${encodeURIComponent(query.trim())}`;
}

export function buildGoogleThreadsSearchUrl(query: string, range: 'w' | 'd' = 'w'): string {
  const q = `site:threads.com "${query.trim()}"`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}&tbs=qdr:${range}`;
}

export function renderLeadScript(
  template: string,
  lead: { username: string; displayName?: string; sourceKeyword?: string },
): string {
  const nama = lead.displayName?.trim() || `@${lead.username}`;
  return template
    .replaceAll('{nama}', nama)
    .replaceAll('{username}', `@${lead.username}`)
    .replaceAll('{link}', TUMBUH_PUBLIC_URL)
    .replaceAll('{topik}', lead.sourceKeyword?.trim() || 'les privat');
}

export function findDuplicateLeadByUsername(
  leads: readonly ThreadsLead[],
  username: string,
): ThreadsLead | undefined {
  const target = normalizeThreadsUsername(username);
  if (!target) return undefined;
  return leads.find((item) => item.username.toLowerCase() === target);
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function isLeadFollowUpDue(lead: ThreadsLead, now: Date = new Date()): boolean {
  if (lead.status !== 'replied' && lead.status !== 'dm_sent') return false;
  if (lead.nextFollowUpAt) {
    const dueMs = Date.parse(lead.nextFollowUpAt);
    if (Number.isFinite(dueMs)) return dueMs <= now.getTime();
  }
  const ref = lead.lastContactedAt ?? lead.updatedAt;
  const refMs = Date.parse(ref);
  if (!Number.isFinite(refMs)) return false;
  return now.getTime() - refMs >= THREE_DAYS_MS;
}

function wibDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export interface LeadsStatsSummary {
  totalLeads: number;
  todayOutreach: number;
  dailyTarget: number;
  followUpDue: number;
  interestedAndConverted: number;
  converted: number;
  keywordsCheckedToday: number;
  totalKeywords: number;
}

export function computeLeadsStats(
  state: ThreadsLeadsState,
  now: Date = new Date(),
): LeadsStatsSummary {
  const todayKey = wibDateKey(now);
  let todayOutreach = 0;
  let followUpDue = 0;
  let interestedAndConverted = 0;
  let converted = 0;

  for (const lead of state.leads) {
    if (lead.lastContactedAt && wibDateKey(lead.lastContactedAt) === todayKey) {
      todayOutreach += 1;
    }
    if (isLeadFollowUpDue(lead, now)) {
      followUpDue += 1;
    }
    if (lead.status === 'interested' || lead.status === 'converted') {
      interestedAndConverted += 1;
    }
    if (lead.status === 'converted') {
      converted += 1;
    }
  }

  const keywordsCheckedToday = state.keywords.filter(
    (kw) => kw.lastCheckedAt && wibDateKey(kw.lastCheckedAt) === todayKey,
  ).length;

  return {
    totalLeads: state.leads.length,
    todayOutreach,
    dailyTarget: state.dailyTarget,
    followUpDue,
    interestedAndConverted,
    converted,
    keywordsCheckedToday,
    totalKeywords: state.keywords.length,
  };
}

export function createDefaultLeadsState(now: Date = new Date()): ThreadsLeadsState {
  return {
    dailyTarget: 5,
    keywords: structuredClone(DEFAULT_TUMBUH_KEYWORDS),
    leads: [],
    scripts: structuredClone(DEFAULT_TUMBUH_SCRIPTS),
    postIdeas: structuredClone(DEFAULT_TUMBUH_POST_IDEAS),
    updatedAt: now.toISOString(),
  };
}

export function sanitizeThreadsLeadsState(raw: unknown): ThreadsLeadsState {
  const parsed = storedStateSchema.safeParse(raw);
  if (!parsed.success) {
    return createDefaultLeadsState();
  }
  const scriptsByAngle = new Map(parsed.data.scripts.map((s) => [s.angle, s]));
  const mergedScripts = DEFAULT_TUMBUH_SCRIPTS.map((def) => scriptsByAngle.get(def.angle) ?? def);

  return {
    dailyTarget: parsed.data.dailyTarget,
    keywords: parsed.data.keywords.length > 0 ? parsed.data.keywords : structuredClone(DEFAULT_TUMBUH_KEYWORDS),
    leads: parsed.data.leads,
    scripts: mergedScripts,
    postIdeas:
      parsed.data.postIdeas && parsed.data.postIdeas.length > 0
        ? parsed.data.postIdeas
        : structuredClone(DEFAULT_TUMBUH_POST_IDEAS),
    updatedAt: parsed.data.updatedAt,
  };
}

export function addLeadToState(
  state: ThreadsLeadsState,
  input: z.infer<typeof createLeadSchema>,
  now: Date = new Date(),
): { next: ThreadsLeadsState; lead: ThreadsLead; duplicate?: ThreadsLead } {
  const parsed = parseThreadsInput(input.input);
  if (!parsed) {
    throw new Error('Format link Threads atau @username tidak valid.');
  }

  const existing = findDuplicateLeadByUsername(state.leads, parsed.username);
  const iso = now.toISOString();
  const isContacted = input.status === 'replied' || input.status === 'dm_sent';

  const lead: ThreadsLead = {
    id: `lead-${randomUUID()}`,
    username: parsed.username,
    ...(input.displayName ? { displayName: input.displayName } : {}),
    profileUrl: parsed.profileUrl,
    ...(parsed.postUrl ? { postUrl: parsed.postUrl } : {}),
    postExcerpt: input.postExcerpt,
    ...(input.sourceKeyword ? { sourceKeyword: input.sourceKeyword } : {}),
    angle: input.angle,
    status: input.status,
    note: input.note,
    createdAt: iso,
    updatedAt: iso,
    ...(isContacted ? { lastContactedAt: iso } : {}),
  };

  const next: ThreadsLeadsState = {
    ...state,
    leads: [lead, ...state.leads],
    updatedAt: iso,
  };

  return { next, lead, ...(existing ? { duplicate: existing } : {}) };
}

export function updateLeadInState(
  state: ThreadsLeadsState,
  id: string,
  patch: z.infer<typeof updateLeadSchema>,
  now: Date = new Date(),
): { next: ThreadsLeadsState; lead: ThreadsLead | null } {
  const iso = now.toISOString();
  let updated: ThreadsLead | null = null;
  const leads = state.leads.map((item) => {
    if (item.id !== id) return item;
    const nextStatus = patch.status ?? item.status;
    const becameContacted =
      (nextStatus === 'replied' || nextStatus === 'dm_sent') &&
      patch.status !== undefined &&
      patch.lastContactedAt === undefined;
    const lastContactedAt =
      patch.lastContactedAt === null
        ? undefined
        : patch.lastContactedAt ?? (becameContacted ? iso : item.lastContactedAt);
    const nextFollowUpAt =
      patch.nextFollowUpAt === null ? undefined : patch.nextFollowUpAt ?? item.nextFollowUpAt;

    updated = {
      ...item,
      ...(patch.displayName !== undefined
        ? patch.displayName
          ? { displayName: patch.displayName }
          : { displayName: undefined }
        : {}),
      ...(patch.postUrl !== undefined
        ? patch.postUrl
          ? { postUrl: patch.postUrl }
          : { postUrl: undefined }
        : {}),
      ...(patch.postExcerpt !== undefined ? { postExcerpt: patch.postExcerpt } : {}),
      ...(patch.sourceKeyword !== undefined
        ? patch.sourceKeyword
          ? { sourceKeyword: patch.sourceKeyword }
          : { sourceKeyword: undefined }
        : {}),
      ...(patch.angle !== undefined ? { angle: patch.angle } : {}),
      status: nextStatus,
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(lastContactedAt ? { lastContactedAt } : {}),
      ...(nextFollowUpAt ? { nextFollowUpAt } : {}),
      updatedAt: iso,
    };
    return updated;
  });

  if (!updated) return { next: state, lead: null };
  return { next: { ...state, leads, updatedAt: iso }, lead: updated };
}

export function deleteLeadFromState(
  state: ThreadsLeadsState,
  id: string,
  now: Date = new Date(),
): { next: ThreadsLeadsState; deleted: boolean } {
  const leads = state.leads.filter((item) => item.id !== id);
  if (leads.length === state.leads.length) return { next: state, deleted: false };
  return { next: { ...state, leads, updatedAt: now.toISOString() }, deleted: true };
}

export function addKeywordToState(
  state: ThreadsLeadsState,
  input: z.infer<typeof createKeywordSchema>,
  now: Date = new Date(),
): { next: ThreadsLeadsState; keyword: ThreadsLeadKeyword } {
  const iso = now.toISOString();
  const keyword: ThreadsLeadKeyword = {
    id: `kw-${randomUUID().slice(0, 8)}`,
    query: input.query.trim(),
    intent: input.intent,
    ...(input.note ? { note: input.note.trim() } : {}),
  };
  return {
    next: { ...state, keywords: [keyword, ...state.keywords], updatedAt: iso },
    keyword,
  };
}

export function updateKeywordInState(
  state: ThreadsLeadsState,
  id: string,
  patch: z.infer<typeof updateKeywordSchema>,
  now: Date = new Date(),
): { next: ThreadsLeadsState; keyword: ThreadsLeadKeyword | null } {
  const iso = now.toISOString();
  let updated: ThreadsLeadKeyword | null = null;
  const keywords = state.keywords.map((kw) => {
    if (kw.id !== id) return kw;
    updated = {
      ...kw,
      ...(patch.query !== undefined ? { query: patch.query.trim() } : {}),
      ...(patch.intent !== undefined ? { intent: patch.intent } : {}),
      ...(patch.note !== undefined ? { note: patch.note.trim() || undefined } : {}),
      ...(patch.markChecked ? { lastCheckedAt: iso } : {}),
    };
    return updated;
  });
  if (!updated) return { next: state, keyword: null };
  return { next: { ...state, keywords, updatedAt: iso }, keyword: updated };
}

export function deleteKeywordFromState(
  state: ThreadsLeadsState,
  id: string,
  now: Date = new Date(),
): { next: ThreadsLeadsState; deleted: boolean } {
  const keywords = state.keywords.filter((kw) => kw.id !== id);
  if (keywords.length === state.keywords.length) return { next: state, deleted: false };
  return { next: { ...state, keywords, updatedAt: now.toISOString() }, deleted: true };
}

export function updateSettingsInState(
  state: ThreadsLeadsState,
  patch: z.infer<typeof updateSettingsSchema>,
  now: Date = new Date(),
): ThreadsLeadsState {
  let scripts = state.scripts;
  if (patch.scripts && patch.scripts.length > 0) {
    const incoming = new Map(patch.scripts.map((s) => [s.angle, s]));
    scripts = state.scripts.map((existing) => incoming.get(existing.angle) ?? existing);
  }
  return {
    ...state,
    dailyTarget: patch.dailyTarget ?? state.dailyTarget,
    scripts,
    updatedAt: now.toISOString(),
  };
}

export interface ThreadsLeadsStore {
  get(): Promise<ThreadsLeadsState>;
  save(state: ThreadsLeadsState): Promise<void>;
}

export function createThreadsLeadsFileStore(file: string): ThreadsLeadsStore {
  return {
    async get(): Promise<ThreadsLeadsState> {
      try {
        const raw = await readFile(file, 'utf8');
        return sanitizeThreadsLeadsState(JSON.parse(raw));
      } catch {
        return createDefaultLeadsState();
      }
    },
    async save(state: ThreadsLeadsState): Promise<void> {
      await writeFile(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    },
  };
}
