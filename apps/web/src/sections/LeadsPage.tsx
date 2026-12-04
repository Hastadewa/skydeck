import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Magnet,
  MessageCircle,
  Pencil,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Unplug,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ThreadsKeywordIntent,
  ThreadsLead,
  ThreadsLeadAngle,
  ThreadsLeadScript,
  ThreadsLeadStatus,
  ThreadsPostReply,
} from '@skydeck/shared';
import {
  useAddThreadsKeyword,
  useAddThreadsLead,
  useDeleteThreadsKeyword,
  useDeleteThreadsLead,
  useDisconnectThreadsToken,
  usePublishThreadsPost,
  useRefreshThreadsToken,
  useReplyThreadsPost,
  useSaveThreadsLeadsSettings,
  useSaveThreadsToken,
  useThreadsConnectionStatus,
  useThreadsLeads,
  useThreadsOwnPosts,
  useThreadsPostReplies,
  useUpdateThreadsKeyword,
  useUpdateThreadsLead,
} from '../api/queries.js';
import { KpiGridShimmer, RowListShimmer } from '../components/Shimmer.js';
import { EmptyState, SectionError } from '../components/States.js';
import { timeAgo } from '../lib/format.js';
import {
  ANGLE_LABELS,
  buildGoogleThreadsSearchUrl,
  buildThreadsBookmarkletCode,
  buildThreadsRecentSearchUrl,
  computeLeadsStats,
  findDuplicateLead,
  isCheckedTodayWib,
  isLeadFollowUpDue,
  KEYWORD_INTENT_META,
  LEAD_STATUS_META,
  parseThreadsInput,
  renderLeadScript,
} from '../lib/leads.js';

type LeadsTab = 'radar' | 'pipeline' | 'inbound' | 'scripts';
type PipelineFilter = 'all' | 'followup' | ThreadsLeadStatus;

const INTENT_ORDER: ThreadsKeywordIntent[] = ['high_intent', 'pain_point', 'audience'];
const STATUS_ORDER: ThreadsLeadStatus[] = [
  'new',
  'replied',
  'dm_sent',
  'interested',
  'converted',
  'skipped',
];
const ANGLE_ORDER: ThreadsLeadAngle[] = [
  'report_pdf',
  'invoice_recap',
  'new_bimbel',
  'paud_indicator',
  'follow_up',
];

function KpiCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  accent?: string;
}): ReactNode {
  return (
    <div className="card px-3.5 py-3 sm:px-4 sm:py-3.5">
      <div className="text-[11px] uppercase tracking-[0.04em] text-muted sm:text-[11.5px]">
        {label}
      </div>
      <div
        className={`mt-1.5 text-[22px] font-semibold leading-none tabular-nums sm:text-[24px] ${accent ?? ''}`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11px] leading-snug text-muted sm:text-[11.5px]">{hint}</div>
    </div>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function LeadsPage(): ReactNode {
  const leadsQuery = useThreadsLeads();
  const threadsStatusQuery = useThreadsConnectionStatus();

  const addLead = useAddThreadsLead();
  const updateLead = useUpdateThreadsLead();
  const deleteLead = useDeleteThreadsLead();
  const addKeyword = useAddThreadsKeyword();
  const updateKeyword = useUpdateThreadsKeyword();
  const deleteKeyword = useDeleteThreadsKeyword();
  const saveSettings = useSaveThreadsLeadsSettings();

  const saveToken = useSaveThreadsToken();
  const disconnectToken = useDisconnectThreadsToken();
  const refreshToken = useRefreshThreadsToken();
  const publishPost = usePublishThreadsPost();
  const replyPost = useReplyThreadsPost();

  const state = leadsQuery.data?.ok ? leadsQuery.data.data : null;
  const threadsConn = threadsStatusQuery.data?.ok ? threadsStatusQuery.data.data : null;
  const isConnected = Boolean(threadsConn?.connected);

  const [tab, setTab] = useState<LeadsTab>('radar');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Quick Capture form state (also hydrated from Bookmarklet URL query!)
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureInput, setCaptureInput] = useState('');
  const [captureName, setCaptureName] = useState('');
  const [captureExcerpt, setCaptureExcerpt] = useState('');
  const [captureKeyword, setCaptureKeyword] = useState('');
  const [captureAngle, setCaptureAngle] = useState<ThreadsLeadAngle>('report_pdf');
  const [captureNote, setCaptureNote] = useState('');

  // Radar add keyword state
  const [newKwQuery, setNewKwQuery] = useState('');
  const [newKwIntent, setNewKwIntent] = useState<ThreadsKeywordIntent>('high_intent');
  const [newKwNote, setNewKwNote] = useState('');

  // Pipeline filter & selected outreach lead
  const [pipelineFilter, setPipelineFilter] = useState<PipelineFilter>('all');
  const [pipelineSearch, setPipelineSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [draftReply, setDraftReply] = useState('');
  const [draftDm, setDraftDm] = useState('');
  const [leadNoteDraft, setLeadNoteDraft] = useState('');

  // Inbound Threads Dev Mode state
  const [tokenInput, setTokenInput] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const [postComposer, setPostComposer] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Settings / Scripts editor state
  const [dailyTargetDraft, setDailyTargetDraft] = useState('5');
  const [scriptsDraft, setScriptsDraft] = useState<ThreadsLeadScript[]>([]);

  const ownPostsQuery = useThreadsOwnPosts(isConnected && tab === 'inbound');
  const repliesQuery = useThreadsPostReplies(isConnected && tab === 'inbound' ? selectedPostId : null);

  function flash(tone: 'ok' | 'err', text: string) {
    setNotice({ tone, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }

  // Hydrate bookmarklet query (?capture=1&url=...&text=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('capture') === '1') {
      const url = params.get('url') ?? '';
      const text = params.get('text') ?? '';
      if (url) setCaptureInput(url);
      if (text) setCaptureExcerpt(text);
      setCaptureOpen(true);
      setTab('pipeline');
      window.history.replaceState({}, '', '/leads');
    }
  }, []);

  // Sync settings draft from server state
  useEffect(() => {
    if (!state) return;
    setDailyTargetDraft(String(state.dailyTarget));
    setScriptsDraft(state.scripts);
  }, [state]);

  const stats = useMemo(() => (state ? computeLeadsStats(state) : null), [state]);

  const parsedCapture = useMemo(() => parseThreadsInput(captureInput), [captureInput]);
  const captureDuplicate = useMemo(
    () => (state && captureInput.trim() ? findDuplicateLead(state.leads, captureInput) : undefined),
    [captureInput, state],
  );

  const filteredLeads = useMemo(() => {
    if (!state) return [];
    const q = pipelineSearch.trim().toLowerCase();
    return state.leads.filter((lead) => {
      if (pipelineFilter === 'followup') {
        if (!isLeadFollowUpDue(lead)) return false;
      } else if (pipelineFilter !== 'all' && lead.status !== pipelineFilter) {
        return false;
      }
      if (!q) return true;
      return (
        lead.username.toLowerCase().includes(q) ||
        (lead.displayName ?? '').toLowerCase().includes(q) ||
        lead.postExcerpt.toLowerCase().includes(q) ||
        lead.note.toLowerCase().includes(q) ||
        (lead.sourceKeyword ?? '').toLowerCase().includes(q)
      );
    });
  }, [pipelineFilter, pipelineSearch, state]);

  const selectedLead: ThreadsLead | null = useMemo(() => {
    if (!state || !selectedLeadId) return null;
    return state.leads.find((item) => item.id === selectedLeadId) ?? null;
  }, [selectedLeadId, state]);

  // Populate Reply/DM drafts when selected lead or its angle changes
  useEffect(() => {
    if (!selectedLead || !state) return;
    const script =
      state.scripts.find((s) => s.angle === selectedLead.angle) ?? state.scripts[0];
    if (script) {
      const isDue = isLeadFollowUpDue(selectedLead);
      setDraftReply(renderLeadScript(script.replyTemplate, selectedLead));
      setDraftDm(
        renderLeadScript(isDue ? script.followUpTemplate : script.dmTemplate, selectedLead),
      );
    }
    setLeadNoteDraft(selectedLead.note);
  }, [selectedLead?.id, selectedLead?.angle, state]);

  const ownPosts = ownPostsQuery.data?.ok ? ownPostsQuery.data.data : [];
  useEffect(() => {
    if (!selectedPostId && ownPosts.length > 0) {
      setSelectedPostId(ownPosts[0]!.id);
    }
  }, [ownPosts, selectedPostId]);

  const replies = repliesQuery.data?.ok ? repliesQuery.data.data : [];

  const bookmarkletHref = useMemo(
    () => buildThreadsBookmarkletCode(window.location.origin),
    [],
  );

  async function handleAddLead(event: FormEvent) {
    event.preventDefault();
    const res = await addLead.mutateAsync({
      input: captureInput,
      ...(captureName.trim() ? { displayName: captureName.trim() } : {}),
      postExcerpt: captureExcerpt.trim(),
      ...(captureKeyword.trim() ? { sourceKeyword: captureKeyword.trim() } : {}),
      angle: captureAngle,
      note: captureNote.trim(),
    });
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    setCaptureInput('');
    setCaptureName('');
    setCaptureExcerpt('');
    setCaptureKeyword('');
    setCaptureNote('');
    setCaptureOpen(false);
    setSelectedLeadId(res.data.id);
    setTab('pipeline');
    flash('ok', `Lead @${res.data.username} tersimpan! Siap Copy Reply atau DM.`);
  }

  async function handleCopyAndOpen(lead: ThreadsLead, kind: 'reply' | 'dm') {
    const text = kind === 'reply' ? draftReply : draftDm;
    const copied = await copyText(text);
    const targetUrl = kind === 'reply' ? lead.postUrl || lead.profileUrl : lead.profileUrl;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');

    const nextStatus: ThreadsLeadStatus = kind === 'reply' ? 'replied' : 'dm_sent';
    const shouldAdvance =
      lead.status === 'new' || (kind === 'dm' && lead.status === 'replied');
    await updateLead.mutateAsync({
      id: lead.id,
      patch: {
        ...(shouldAdvance ? { status: nextStatus } : {}),
        lastContactedAt: new Date().toISOString(),
      },
    });
    flash(
      'ok',
      copied
        ? `${kind === 'reply' ? 'Draft Reply' : 'Draft DM'} tersalin & Threads dibuka — tinggal Paste!`
        : 'Threads dibuka (salin teks manual jika clipboard diblokir browser).',
    );
  }

  async function handleAddKeyword(event: FormEvent) {
    event.preventDefault();
    if (!newKwQuery.trim()) return;
    const res = await addKeyword.mutateAsync({
      query: newKwQuery.trim(),
      intent: newKwIntent,
      ...(newKwNote.trim() ? { note: newKwNote.trim() } : {}),
    });
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    setNewKwQuery('');
    setNewKwNote('');
    flash('ok', `Keyword "${res.data.query}" ditambahkan ke Radar.`);
  }

  async function handleSaveToken(event: FormEvent) {
    event.preventDefault();
    const res = await saveToken.mutateAsync(tokenInput.trim());
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    setTokenInput('');
    flash('ok', `Terhubung ke @${res.data.username} (Development Mode — 0 App Review)!`);
  }

  async function handlePublishPost(event: FormEvent) {
    event.preventDefault();
    const res = await publishPost.mutateAsync(postComposer.trim());
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    setPostComposer('');
    ownPostsQuery.refetch();
    flash('ok', 'Postingan berhasil dipublikasikan ke Threads!');
  }

  async function handleSendApiReply(reply: ThreadsPostReply) {
    const text = (replyDrafts[reply.id] ?? '').trim();
    if (!text) return;
    const res = await replyPost.mutateAsync({
      replyToId: reply.id,
      text,
      ...(selectedPostId ? { postId: selectedPostId } : {}),
    });
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    setReplyDrafts((prev) => ({ ...prev, [reply.id]: '' }));
    flash('ok', `Balasan ke @${reply.username} terkirim via Threads API!`);
  }

  async function handleCaptureReplyAsLead(reply: ThreadsPostReply) {
    const res = await addLead.mutateAsync({
      input: reply.permalink || `@${reply.username}`,
      postExcerpt: reply.text,
      sourceKeyword: 'Komentar Postingan Sendiri',
      angle: 'follow_up',
      status: 'interested',
      note: 'Komentar masuk di postingan Threads pancingan Tumbuh',
    });
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    setSelectedLeadId(res.data.id);
    flash('ok', `@${reply.username} masuk ke Pipeline Leads (Tertarik)!`);
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    const dailyTarget = Math.max(1, Math.min(50, Number(dailyTargetDraft) || 5));
    const res = await saveSettings.mutateAsync({
      dailyTarget,
      scripts: scriptsDraft,
    });
    if (!res.ok) {
      flash('err', res.error.message);
      return;
    }
    flash('ok', 'Target harian & 5 skrip outreach Tumbuh disimpan.');
  }

  if (leadsQuery.data && !leadsQuery.data.ok) {
    return (
      <div className="space-y-4">
        <h1 className="text-[20px] font-semibold">Tumbuh Leads Radar</h1>
        <SectionError
          message={leadsQuery.data.error.message}
          onRetry={leadsQuery.refetch}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.01em] sm:text-[21px]">
              Tumbuh Leads Radar
            </h1>
            <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Threads · 0 App Review
            </span>
            {isConnected && threadsConn?.username ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 size={11} />@{threadsConn.username}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            Cari guru les &amp; bimbel di Threads, simpan anti-duplikat, kirim Reply/DM personal 1-klik, dan tarik komentar postinganmu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCaptureOpen((v) => !v);
              setTab('pipeline');
            }}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-ink px-3.5 py-1.5 text-[12.5px] font-medium text-surface hover:opacity-90"
          >
            <UserPlus size={14} />
            Tangkap Lead
          </button>
          <button
            type="button"
            onClick={() => {
              leadsQuery.refetch();
              threadsStatusQuery.refetch();
            }}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
          >
            <RefreshCw
              size={13}
              className={leadsQuery.isFetching ? 'motion-safe:animate-spin' : undefined}
            />
            Muat ulang
          </button>
        </div>
      </div>

      {notice ? (
        <div
          className={`flex items-center justify-between gap-2 rounded-[12px] border px-3.5 py-2.5 text-[12.5px] font-medium ${
            notice.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-danger/30 bg-danger/10 text-danger'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi">
            <X size={14} />
          </button>
        </div>
      ) : null}

      {/* KPI Strip */}
      {!stats ? (
        <KpiGridShimmer />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <KpiCard
            label="Target Hari Ini"
            value={`${stats.todayOutreach}/${stats.dailyTarget}`}
            hint={
              stats.todayOutreach >= stats.dailyTarget
                ? 'Target outreach harian tercapai!'
                : `Kurang ${stats.dailyTarget - stats.todayOutreach} guru lagi hari ini`
            }
            accent={
              stats.todayOutreach >= stats.dailyTarget
                ? 'text-emerald-600 dark:text-emerald-400'
                : undefined
            }
          />
          <KpiCard
            label="Perlu Follow-up"
            value={stats.followUpDue}
            hint="Sudah Reply/DM ≥ 3 hari lalu"
            accent={stats.followUpDue > 0 ? 'text-amber-600 dark:text-amber-400' : undefined}
          />
          <KpiCard
            label="Tertarik / Daftar"
            value={stats.interestedAndConverted}
            hint={`${stats.converted} sudah daftar Tumbuh`}
            accent="text-emerald-600 dark:text-emerald-400"
          />
          <KpiCard
            label="Radar Dicek Hari Ini"
            value={`${stats.keywordsCheckedToday}/${stats.totalKeywords}`}
            hint={`${stats.totalLeads} total lead tersimpan`}
          />
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-line pb-2.5">
        {(
          [
            { id: 'radar', label: 'Radar Keyword', icon: Radar },
            {
              id: 'pipeline',
              label: `Pipeline & Outreach (${state?.leads.length ?? 0})`,
              icon: MessageCircle,
            },
            {
              id: 'inbound',
              label: 'Post & Komentar Threads',
              icon: Magnet,
            },
            { id: 'scripts', label: 'Skrip & Bookmarklet', icon: Pencil },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                active
                  ? 'bg-ink text-surface'
                  : 'border border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Quick Capture Drawer (accessible from anywhere) */}
      {captureOpen && state ? (
        <form onSubmit={(e) => void handleAddLead(e)} className="card space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold">Tangkap Lead Baru dari Threads</h2>
              <p className="text-[11.5px] text-muted">
                Tempel link post Threads atau `@username` — sistem otomatis ekstrak profil &amp; cek duplikat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCaptureOpen(false)}
              className="rounded-lg p-1 text-muted hover:bg-ink/5 hover:text-ink"
              aria-label="Tutup form"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-muted">
                Link Post Threads atau @username *
              </label>
              <input
                type="text"
                required
                value={captureInput}
                onChange={(e) => setCaptureInput(e.target.value)}
                placeholder="https://www.threads.com/@missdeby/post/... atau @missdeby"
                className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
              />
              {parsedCapture ? (
                <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                  Terdeteksi: <strong>@{parsedCapture.username}</strong>
                  {parsedCapture.postUrl ? ' · link post bersih siap disimpan' : ' · link profil'}
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-muted">
                Nama Panggilan (opsional, untuk sapaan)
              </label>
              <input
                type="text"
                value={captureName}
                onChange={(e) => setCaptureName(e.target.value)}
                placeholder="mis. Miss Deby / Bu Rina / Kak Sari"
                className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
              />
            </div>
          </div>

          {captureDuplicate ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle size={14} />
                <strong>@{captureDuplicate.username}</strong> sudah ada di Pipeline (status:{' '}
                <strong>{LEAD_STATUS_META[captureDuplicate.status].label}</strong>
                {captureDuplicate.lastContactedAt
                  ? `, terakhir dihubungi ${timeAgo(captureDuplicate.lastContactedAt)}`
                  : ''}
                ).
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedLeadId(captureDuplicate.id);
                  setCaptureOpen(false);
                }}
                className="underline font-semibold"
              >
                Buka lead lama
              </button>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-muted">
                Sudut Pandang Skrip Tumbuh
              </label>
              <select
                value={captureAngle}
                onChange={(e) => setCaptureAngle(e.target.value as ThreadsLeadAngle)}
                className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
              >
                {ANGLE_ORDER.map((a) => (
                  <option key={a} value={a}>
                    {ANGLE_LABELS[a]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-muted">
                Sumber Keyword (opsional)
              </label>
              <input
                type="text"
                value={captureKeyword}
                onChange={(e) => setCaptureKeyword(e.target.value)}
                placeholder="mis. invoice les / laporan les privat"
                className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-muted">
              Cuplikan Isi Post / Curhatan Guru (opsional)
            </label>
            <textarea
              rows={2}
              value={captureExcerpt}
              onChange={(e) => setCaptureExcerpt(e.target.value)}
              placeholder="Tempel 1-2 kalimat curhatan guru supaya kamu ingat konteksnya saat balas/DM…"
              className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12.5px] outline-none focus:border-ink"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCaptureOpen(false)}
              className="rounded-[10px] border border-line px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={addLead.isPending || !parsedCapture}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-ink px-4 py-1.5 text-[12.5px] font-medium text-surface disabled:opacity-50"
            >
              <Plus size={14} />
              {addLead.isPending ? 'Menyimpan…' : 'Simpan & Siapkan Draft'}
            </button>
          </div>
        </form>
      ) : null}

      {/* TAB 1: RADAR KEYWORD */}
      {tab === 'radar' ? (
        !state ? (
          <RowListShimmer rows={6} />
        ) : (
          <div className="space-y-4">
            {INTENT_ORDER.map((intent) => {
              const items = state.keywords.filter((k) => k.intent === intent);
              const meta = KEYWORD_INTENT_META[intent];
              return (
                <section key={intent} className="card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-[14px] font-semibold">{meta.label}</h2>
                        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${meta.badge}`}>
                          {items.length} keyword
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-muted">{meta.subtitle}</p>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <p className="px-4 py-5 text-[12.5px] text-muted">
                      Belum ada keyword di kategori ini.
                    </p>
                  ) : (
                    <div className="divide-y divide-line">
                      {items.map((kw) => {
                        const checkedToday = isCheckedTodayWib(kw.lastCheckedAt);
                        return (
                          <div
                            key={kw.id}
                            className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 hover:bg-ink/[0.02]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13.5px] font-semibold text-ink">
                                  &ldquo;{kw.query}&rdquo;
                                </span>
                                {checkedToday ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                                    <Check size={10} /> Dicek hari ini
                                  </span>
                                ) : kw.lastCheckedAt ? (
                                  <span className="text-[11px] text-muted">
                                    Dicek {timeAgo(kw.lastCheckedAt)}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-muted">Belum pernah dicek</span>
                                )}
                              </div>
                              {kw.note ? (
                                <p className="mt-0.5 text-[11.5px] text-muted">{kw.note}</p>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <a
                                href={buildThreadsRecentSearchUrl(kw.query)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => {
                                  void updateKeyword.mutateAsync({
                                    id: kw.id,
                                    patch: { markChecked: true },
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-[9px] bg-ink px-2.5 py-1.5 text-[11.5px] font-medium text-surface hover:opacity-90"
                              >
                                Threads Terbaru
                                <ArrowUpRight size={12} />
                              </a>
                              <a
                                href={buildGoogleThreadsSearchUrl(kw.query, 'w')}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => {
                                  void updateKeyword.mutateAsync({
                                    id: kw.id,
                                    patch: { markChecked: true },
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-[9px] border border-line bg-surface px-2.5 py-1.5 text-[11.5px] text-muted hover:text-ink"
                              >
                                Google 7 Hari
                                <ExternalLink size={11} />
                              </a>
                              <button
                                type="button"
                                title="Catat lead dari keyword ini"
                                onClick={() => {
                                  setCaptureKeyword(kw.query);
                                  setCaptureOpen(true);
                                  setTab('pipeline');
                                }}
                                className="inline-flex items-center gap-1 rounded-[9px] border border-line bg-surface px-2.5 py-1.5 text-[11.5px] text-muted hover:text-ink"
                              >
                                <Plus size={12} />
                                Lead
                              </button>
                              <button
                                type="button"
                                aria-label={`Hapus keyword ${kw.query}`}
                                onClick={() => void deleteKeyword.mutateAsync(kw.id)}
                                className="rounded-[9px] p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}

            {/* Add custom keyword */}
            <form onSubmit={(e) => void handleAddKeyword(e)} className="card space-y-3 p-4">
              <h3 className="text-[13.5px] font-semibold">Tambah Keyword Radar Sendiri</h3>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={newKwQuery}
                  onChange={(e) => setNewKwQuery(e.target.value)}
                  placeholder="mis. les bahasa inggris anak"
                  className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
                />
                <select
                  value={newKwIntent}
                  onChange={(e) => setNewKwIntent(e.target.value as ThreadsKeywordIntent)}
                  className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
                >
                  {INTENT_ORDER.map((i) => (
                    <option key={i} value={i}>
                      {KEYWORD_INTENT_META[i].label}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newKwNote}
                    onChange={(e) => setNewKwNote(e.target.value)}
                    placeholder="Catatan singkat (opsional)"
                    className="min-w-0 flex-1 rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] outline-none focus:border-ink"
                  />
                  <button
                    type="submit"
                    disabled={addKeyword.isPending}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[10px] bg-ink px-3.5 py-2 text-[12.5px] font-medium text-surface"
                  >
                    <Plus size={14} /> Tambah
                  </button>
                </div>
              </div>
            </form>
          </div>
        )
      ) : null}

      {/* TAB 2: PIPELINE & OUTREACH */}
      {tab === 'pipeline' ? (
        !state ? (
          <RowListShimmer rows={5} />
        ) : (
          <div className="space-y-3">
            {/* Filters */}
            <div className="card flex flex-wrap items-center justify-between gap-2.5 p-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `Semua (${state.leads.length})` },
                    { id: 'followup', label: `Perlu Follow-up (${stats?.followUpDue ?? 0})` },
                    ...STATUS_ORDER.map((s) => ({
                      id: s,
                      label: `${LEAD_STATUS_META[s].label} (${state.leads.filter((l) => l.status === s).length})`,
                    })),
                  ] as { id: PipelineFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPipelineFilter(item.id)}
                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                      pipelineFilter === item.id
                        ? 'bg-ink text-surface'
                        : 'border border-line bg-canvas text-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px] flex-1 sm:max-w-[240px]">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="text"
                  value={pipelineSearch}
                  onChange={(e) => setPipelineSearch(e.target.value)}
                  placeholder="Cari @username atau isi post…"
                  className="w-full rounded-[10px] border border-line bg-canvas py-1.5 pl-8 pr-3 text-[12.5px] outline-none focus:border-ink"
                />
              </div>
            </div>

            {filteredLeads.length === 0 ? (
              <EmptyState
                text={
                  state.leads.length === 0
                    ? 'Belum ada lead tersimpan. Klik keyword di tab Radar Keyword, temukan postingan guru les di Threads, lalu klik "Tangkap Lead".'
                    : 'Tidak ada lead di filter ini. Coba pilih filter "Semua" atau hapus kata kunci pencarian.'
                }
              />
            ) : (
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
                {/* Lead List */}
                <div className="card divide-y divide-line overflow-hidden">
                  {filteredLeads.map((lead) => {
                    const active = selectedLead?.id === lead.id;
                    const due = isLeadFollowUpDue(lead);
                    const meta = LEAD_STATUS_META[lead.status];
                    return (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => setSelectedLeadId(lead.id)}
                        className={`block w-full px-4 py-3 text-left transition-colors ${
                          active ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.025]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-semibold text-ink">
                              @{lead.username}
                            </span>
                            {lead.displayName ? (
                              <span className="text-[12px] text-muted">({lead.displayName})</span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {due ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                <Clock size={10} /> Follow-up!
                              </span>
                            ) : null}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${meta.tone}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                        </div>
                        {lead.postExcerpt ? (
                          <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">
                            &ldquo;{lead.postExcerpt}&rdquo;
                          </p>
                        ) : null}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                          <span>{ANGLE_LABELS[lead.angle]}</span>
                          {lead.sourceKeyword ? <span>· kw: {lead.sourceKeyword}</span> : null}
                          <span>· {timeAgo(lead.updatedAt)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Outreach Composer Panel */}
                {selectedLead ? (
                  <div className="card space-y-3.5 p-4 lg:sticky lg:top-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-semibold">@{selectedLead.username}</h3>
                          {selectedLead.displayName ? (
                            <span className="text-[12.5px] text-muted">
                              · {selectedLead.displayName}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]">
                          <a
                            href={selectedLead.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-muted hover:text-ink underline"
                          >
                            Buka Profil <ArrowUpRight size={11} />
                          </a>
                          {selectedLead.postUrl ? (
                            <a
                              href={selectedLead.postUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-muted hover:text-ink underline"
                            >
                              Buka Post <ArrowUpRight size={11} />
                            </a>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          await deleteLead.mutateAsync(selectedLead.id);
                          setSelectedLeadId(null);
                          flash('ok', `Lead @${selectedLead.username} dihapus.`);
                        }}
                        className="rounded-[9px] p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                        title="Hapus lead"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {selectedLead.postExcerpt ? (
                      <div className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12px] italic text-muted">
                        &ldquo;{selectedLead.postExcerpt}&rdquo;
                      </div>
                    ) : null}

                    {/* Status quick pills */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                        Status Pipeline
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {STATUS_ORDER.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() =>
                              void updateLead.mutateAsync({
                                id: selectedLead.id,
                                patch: { status: s },
                              })
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                              selectedLead.status === s
                                ? 'bg-ink text-surface'
                                : 'border border-line bg-canvas text-muted hover:text-ink'
                            }`}
                          >
                            {LEAD_STATUS_META[s].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Angle selector */}
                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                        Sudut Pandang Skrip Tumbuh
                      </label>
                      <select
                        value={selectedLead.angle}
                        onChange={(e) =>
                          void updateLead.mutateAsync({
                            id: selectedLead.id,
                            patch: { angle: e.target.value as ThreadsLeadAngle },
                          })
                        }
                        className="w-full rounded-[10px] border border-line bg-canvas px-3 py-1.5 text-[12.5px] outline-none focus:border-ink"
                      >
                        {ANGLE_ORDER.map((a) => (
                          <option key={a} value={a}>
                            {ANGLE_LABELS[a]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Draft Reply Publik */}
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold">
                          1. Draft Reply Publik (Disarankan duluan!)
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={draftReply}
                        onChange={(e) => setDraftReply(e.target.value)}
                        className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12.5px] leading-relaxed outline-none focus:border-ink"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyAndOpen(selectedLead, 'reply')}
                        className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-ink px-3 py-2 text-[12.5px] font-medium text-surface hover:opacity-90"
                      >
                        <Copy size={13} />
                        Copy Reply &amp; Buka {selectedLead.postUrl ? 'Post' : 'Profil'} Threads
                      </button>
                    </div>

                    {/* Draft DM Personal */}
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold">
                          2. Draft DM Personal{' '}
                          {isLeadFollowUpDue(selectedLead) ? '(Mode Follow-up H+3)' : ''}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={draftDm}
                        onChange={(e) => setDraftDm(e.target.value)}
                        className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12.5px] leading-relaxed outline-none focus:border-ink"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyAndOpen(selectedLead, 'dm')}
                        className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-2 text-[12.5px] font-medium text-ink hover:bg-ink/5"
                      >
                        <Send size={13} />
                        Copy DM &amp; Buka Profil @{selectedLead.username}
                      </button>
                    </div>

                    {/* Private Note */}
                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                        Catatan Pribadi
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={leadNoteDraft}
                          onChange={(e) => setLeadNoteDraft(e.target.value)}
                          placeholder="mis. Mengajar matematika SD, tertarik fitur invoice…"
                          className="min-w-0 flex-1 rounded-[10px] border border-line bg-canvas px-3 py-1.5 text-[12.5px] outline-none focus:border-ink"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await updateLead.mutateAsync({
                              id: selectedLead.id,
                              patch: { note: leadNoteDraft.trim() },
                            });
                            flash('ok', 'Catatan tersimpan.');
                          }}
                          className="rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12px] font-medium hover:bg-ink/5"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="card p-6 text-center text-[12.5px] text-muted">
                    Pilih salah satu lead di sebelah kiri untuk melihat &amp; menyalin draft Reply / DM personalnya.
                  </div>
                )}
              </div>
            )}
          </div>
        )
      ) : null}

      {/* TAB 3: POSTINGAN PANCINGAN & KOMENTAR (THREADS API DEV MODE — 0 APP REVIEW) */}
      {tab === 'inbound' ? (
        <div className="space-y-4">
          {/* Connection Status Card */}
          <section className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <KeyRound size={15} className="text-emerald-600 dark:text-emerald-400" />
                  <h2 className="text-[14px] font-semibold">
                    Koneksi Threads API — Development Mode (Tanpa Meta App Review)
                  </h2>
                </div>
                <p className="mt-1 text-[12px] text-muted">
                  Khusus akunmu sendiri sebagai <strong>Threads Tester</strong>: bisa publish post pancingan, tarik semua komentar guru yang masuk, dan balas komentar langsung dari Skydeck.
                </p>
              </div>

              {isConnected && threadsConn ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={refreshToken.isPending}
                    onClick={async () => {
                      const res = await refreshToken.mutateAsync();
                      flash(
                        res.ok ? 'ok' : 'err',
                        res.ok ? 'Token berhasil diperpanjang 60 hari!' : res.error.message,
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-[9px] border border-line bg-surface px-2.5 py-1.5 text-[11.5px] font-medium hover:bg-ink/5"
                  >
                    <RefreshCw size={12} /> Perpanjang Token 60 Hari
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await disconnectToken.mutateAsync();
                      setSelectedPostId(null);
                      flash('ok', 'Koneksi Threads diputus.');
                    }}
                    className="inline-flex items-center gap-1 rounded-[9px] border border-danger/30 bg-danger/5 px-2.5 py-1.5 text-[11.5px] font-medium text-danger"
                  >
                    <Unplug size={12} /> Putuskan
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  className="rounded-[9px] border border-line bg-surface px-3 py-1.5 text-[12px] font-medium hover:bg-ink/5"
                >
                  {showGuide ? 'Tutup panduan 5 menit' : 'Cara ambil token (5 menit, 0 review)'}
                </button>
              )}
            </div>

            {showGuide && !isConnected ? (
              <ol className="mt-3 list-decimal space-y-1.5 rounded-[12px] border border-line bg-canvas px-6 py-3 text-[12px] leading-relaxed text-muted">
                <li>
                  Buka <strong>developers.facebook.com</strong> → Create App → pilih use case{' '}
                  <strong>Access the Threads API</strong> (biarkan di <em>Development Mode</em>, tidak perlu submit App Review!).
                </li>
                <li>
                  Di menu <strong>App Roles → Roles</strong>, tambahkan akun Threads kamu (mis.{' '}
                  <code>@rezawidodow</code>) sebagai <strong>Threads Tester</strong>.
                </li>
                <li>
                  Buka aplikasi Threads → <strong>Settings → Account → Website Permissions → Invitations</strong> → klik <strong>Accept</strong>.
                </li>
                <li>
                  Di Meta App Dashboard → <strong>Threads API → User Token Generator</strong>, klik <strong>Generate Token</strong> untuk akun tester-mu (pastikan scope{' '}
                  <code>threads_basic</code>, <code>threads_content_publish</code>,{' '}
                  <code>threads_read_replies</code>, <code>threads_manage_replies</code> aktif).
                </li>
                <li>Tempel token-nya di kolom di bawah → selesai! Token disimpan aman hanya di R2 server.</li>
              </ol>
            ) : null}

            {!isConnected ? (
              <form onSubmit={(e) => void handleSaveToken(e)} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Tempel Threads User Access Token (THQW…)"
                  className="min-w-0 flex-1 rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12.5px] outline-none focus:border-ink"
                />
                <button
                  type="submit"
                  disabled={saveToken.isPending}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-ink px-4 py-2 text-[12.5px] font-medium text-surface disabled:opacity-50"
                >
                  <Link2 size={14} />
                  {saveToken.isPending ? 'Memverifikasi…' : 'Hubungkan Akun Threads'}
                </button>
              </form>
            ) : (
              <p className="mt-2 text-[12px] text-emerald-700 dark:text-emerald-300">
                Terhubung ke <strong>@{threadsConn?.username}</strong>
                {threadsConn?.expiresAt ? ` · berlaku sampai ${threadsConn.expiresAt.slice(0, 10)}` : ''}
              </p>
            )}
          </section>

          {/* Bank Ide Postingan Pancingan (Always usable even before token!) */}
          {state ? (
            <section className="card space-y-3 p-4">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-amber-500" />
                <h2 className="text-[14px] font-semibold">
                  Bank 4 Postingan Pancingan Tumbuh (Inbound Magnet)
                </h2>
              </div>
              <div className="grid gap-2.5 md:grid-cols-2">
                {state.postIdeas.map((idea) => (
                  <article
                    key={idea.id}
                    className="flex flex-col justify-between rounded-[12px] border border-line bg-canvas p-3"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-ink">{idea.title}</p>
                      <p className="mt-1 whitespace-pre-line text-[11.5px] leading-relaxed text-muted">
                        {idea.body}
                      </p>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await copyText(idea.body);
                          flash('ok', `Ide "${idea.title}" disalin — tinggal paste di Threads!`);
                        }}
                        className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium hover:bg-ink/5"
                      >
                        <Copy size={11} /> Copy Teks
                      </button>
                      {isConnected ? (
                        <button
                          type="button"
                          onClick={() => setPostComposer(idea.body.slice(0, 500))}
                          className="inline-flex items-center gap-1 rounded-[8px] bg-ink px-2.5 py-1 text-[11.5px] font-medium text-surface"
                        >
                          <Send size={11} /> Pakai ke Composer
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {/* Publish + Pull Replies when connected */}
          {isConnected ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
              <div className="space-y-4">
                <form onSubmit={(e) => void handlePublishPost(e)} className="card space-y-2.5 p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13.5px] font-semibold">
                      Publish Post ke @{threadsConn?.username}
                    </h3>
                    <span className="text-[11px] tabular-nums text-muted">
                      {postComposer.length}/500
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    maxLength={500}
                    required
                    value={postComposer}
                    onChange={(e) => setPostComposer(e.target.value)}
                    placeholder="Tulis postingan pancingan Tumbuh (maks 500 karakter) atau klik 'Pakai ke Composer' di atas…"
                    className="w-full rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12.5px] leading-relaxed outline-none focus:border-ink"
                  />
                  <button
                    type="submit"
                    disabled={publishPost.isPending || postComposer.trim().length < 3}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-ink px-4 py-2 text-[12.5px] font-medium text-surface disabled:opacity-50"
                  >
                    <Send size={13} />
                    {publishPost.isPending ? 'Mempublikasikan…' : 'Publish Sekarang ke Threads'}
                  </button>
                </form>

                <section className="card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <h3 className="text-[13.5px] font-semibold">Postingan Terakhirmu</h3>
                    <button
                      type="button"
                      onClick={() => ownPostsQuery.refetch()}
                      className="text-[11.5px] text-muted hover:text-ink"
                    >
                      Refresh
                    </button>
                  </div>
                  {ownPostsQuery.isFetching && ownPosts.length === 0 ? (
                    <div className="p-3">
                      <RowListShimmer rows={3} />
                    </div>
                  ) : ownPosts.length === 0 ? (
                    <p className="px-4 py-5 text-[12px] text-muted">Belum ada postingan ditemukan.</p>
                  ) : (
                    <div className="divide-y divide-line">
                      {ownPosts.map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => setSelectedPostId(post.id)}
                          className={`block w-full px-4 py-3 text-left transition-colors ${
                            selectedPostId === post.id ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.025]'
                          }`}
                        >
                          <p className="line-clamp-2 text-[12.5px] text-ink">
                            {post.text || '(Post tanpa teks)'}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                            <span>{post.timestamp ? timeAgo(post.timestamp) : ''}</span>
                            {post.permalink ? (
                              <a
                                href={post.permalink}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-0.5 hover:text-ink"
                              >
                                Buka <ArrowUpRight size={10} />
                              </a>
                            ) : null}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Replies Inbox */}
              <section className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <div>
                    <h3 className="text-[13.5px] font-semibold">
                      Komentar Masuk (Hot Leads!)
                    </h3>
                    <p className="text-[11px] text-muted">
                      Simpan ke Pipeline atau langsung balas komentar via Threads API.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => repliesQuery.refetch()}
                    className="text-[11.5px] text-muted hover:text-ink"
                  >
                    Tarik ulang
                  </button>
                </div>

                {!selectedPostId ? (
                  <p className="px-4 py-6 text-[12px] text-muted">
                    Pilih salah satu postingan di sebelah kiri untuk melihat komentarnya.
                  </p>
                ) : repliesQuery.isFetching && replies.length === 0 ? (
                  <div className="p-3">
                    <RowListShimmer rows={4} />
                  </div>
                ) : replies.length === 0 ? (
                  <p className="px-4 py-6 text-[12px] text-muted">
                    Belum ada komentar di postingan ini.
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {replies.map((rep) => {
                      const alreadySaved = state
                        ? Boolean(findDuplicateLead(state.leads, `@${rep.username}`))
                        : false;
                      return (
                        <div key={rep.id} className="space-y-2 px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <a
                                href={`https://www.threads.com/@${rep.username}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[13px] font-semibold hover:underline"
                              >
                                @{rep.username}
                              </a>
                              <span className="text-[11px] text-muted">
                                {rep.timestamp ? timeAgo(rep.timestamp) : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {alreadySaved ? (
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                                  Sudah di Pipeline
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleCaptureReplyAsLead(rep)}
                                  className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-surface px-2 py-1 text-[11px] font-medium hover:bg-ink/5"
                                >
                                  <UserPlus size={11} /> Simpan Lead
                                </button>
                              )}
                              <a
                                href={`https://www.threads.com/@${rep.username}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-surface px-2 py-1 text-[11px] text-muted hover:text-ink"
                              >
                                Buka Profil <ArrowUpRight size={10} />
                              </a>
                            </div>
                          </div>

                          <p className="text-[12.5px] leading-relaxed text-ink">{rep.text}</p>

                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={replyDrafts[rep.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))
                              }
                              placeholder="Balas langsung via API (mis. Siap kak, aku kirim link Tumbuh ke DM ya!)"
                              className="min-w-0 flex-1 rounded-[9px] border border-line bg-canvas px-2.5 py-1.5 text-[12px] outline-none focus:border-ink"
                            />
                            <button
                              type="button"
                              disabled={replyPost.isPending || !(replyDrafts[rep.id] ?? '').trim()}
                              onClick={() => void handleSendApiReply(rep)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-[9px] bg-ink px-3 py-1.5 text-[11.5px] font-medium text-surface disabled:opacity-40"
                            >
                              <Send size={11} /> Balas
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 4: SKRIP OUTREACH & BOOKMARKLET LAPTOP */}
      {tab === 'scripts' && state ? (
        <div className="space-y-4">
          {/* 1-Click Bookmarklet */}
          <section className="card space-y-2.5 p-4">
            <div className="flex items-center gap-2">
              <Bookmark size={15} className="text-sky-600 dark:text-sky-400" />
              <h2 className="text-[14px] font-semibold">
                Bookmarklet 1-Klik untuk Chrome / Edge Laptop
              </h2>
            </div>
            <p className="text-[12px] leading-relaxed text-muted">
              Tarik tombol di bawah ini ke <strong>Bookmarks Bar</strong> browsermu. Saat sedang melihat postingan guru les di Threads (boleh blok dulu teks curhatannya), klik bookmark ini → halaman <strong>Skydeck Leads</strong> langsung terbuka dengan link post, <code>@username</code>, dan cuplikan teks terisi otomatis!
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={bookmarkletHref}
                onClick={(e) => e.preventDefault()}
                draggable
                className="inline-flex cursor-grab items-center gap-1.5 rounded-[10px] bg-ink px-3.5 py-2 text-[12.5px] font-medium text-surface active:cursor-grabbing"
              >
                <Bookmark size={13} />+ Simpan Lead Tumbuh
              </a>
              <button
                type="button"
                onClick={async () => {
                  await copyText(bookmarkletHref);
                  flash('ok', 'Kode bookmarklet tersalin — buat bookmark baru lalu paste di kolom URL.');
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-2 text-[12px] font-medium hover:bg-ink/5"
              >
                <Copy size={12} /> Salin kode URL Bookmarklet
              </button>
            </div>
          </section>

          {/* Daily Target & Editable Scripts */}
          <form onSubmit={(e) => void handleSaveSettings(e)} className="card space-y-4 p-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
              <div>
                <h2 className="text-[14px] font-semibold">
                  Target Harian &amp; 5 Skrip Outreach Tumbuh
                </h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Variabel yang otomatis terisi: <code>{'{nama}'}</code>,{' '}
                  <code>{'{username}'}</code>, <code>{'{link}'}</code> (<code>tumbuh.hastadewa.my.id</code>),{' '}
                  <code>{'{topik}'}</code>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[12px] text-muted">Target/hari:</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={dailyTargetDraft}
                  onChange={(e) => setDailyTargetDraft(e.target.value)}
                  className="w-20 rounded-[9px] border border-line bg-canvas px-2.5 py-1.5 text-[13px] font-semibold tabular-nums outline-none focus:border-ink"
                />
                <button
                  type="submit"
                  disabled={saveSettings.isPending}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-ink px-3.5 py-1.5 text-[12.5px] font-medium text-surface"
                >
                  <Check size={14} />
                  {saveSettings.isPending ? 'Menyimpan…' : 'Simpan Semua'}
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {scriptsDraft.map((script, idx) => (
                <div
                  key={script.angle}
                  className="space-y-2.5 rounded-[12px] border border-line bg-canvas p-3.5"
                >
                  <p className="text-[13px] font-semibold text-ink">{script.label}</p>
                  <div className="grid gap-2.5 md:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Draft Reply Publik
                      </label>
                      <textarea
                        rows={4}
                        value={script.replyTemplate}
                        onChange={(e) =>
                          setScriptsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, replyTemplate: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full rounded-[9px] border border-line bg-surface px-2.5 py-2 text-[12px] leading-relaxed outline-none focus:border-ink"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Draft DM Personal
                      </label>
                      <textarea
                        rows={4}
                        value={script.dmTemplate}
                        onChange={(e) =>
                          setScriptsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, dmTemplate: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full rounded-[9px] border border-line bg-surface px-2.5 py-2 text-[12px] leading-relaxed outline-none focus:border-ink"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Draft Follow-up H+3
                      </label>
                      <textarea
                        rows={4}
                        value={script.followUpTemplate}
                        onChange={(e) =>
                          setScriptsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, followUpTemplate: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full rounded-[9px] border border-line bg-surface px-2.5 py-2 text-[12px] leading-relaxed outline-none focus:border-ink"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
