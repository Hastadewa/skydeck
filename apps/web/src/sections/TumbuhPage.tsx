import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  MessageSquareHeart,
  NotebookPen,
  PenTool,
  RefreshCw,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  TumbuhActivityEvent,
  TumbuhCrmRecord,
  TumbuhCrmStatus,
  TumbuhDailyPoint,
  TumbuhFeedbackItem,
  TumbuhFeedbackMood,
  TumbuhFeedbackStatus,
  TumbuhOverview,
  TumbuhPhotoSample,
  TumbuhUserRow,
} from '@skydeck/shared';
import {
  useSaveTumbuhCrm,
  useTumbuh,
  useTumbuhCrm,
  useTumbuhUserDetail,
} from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import {
  CardRowsShimmer,
  DetailPanelShimmer,
  KpiGridShimmer,
  RowListShimmer,
  Shimmer,
} from '../components/Shimmer.js';
import { EmptyState, SectionError } from '../components/States.js';
import { TumbuhLogo } from '../components/TumbuhLogo.js';
import { formatDate, timeAgo } from '../lib/format.js';
import {
  activityBucket,
  activityMeta,
  crmStatusMeta,
  filterTumbuhUsers,
  formatDateTime,
  formatRupiah,
  formatShortDay,
  formatThreadsUrl,
  formatWhatsappUrl,
  groupActivityEvents,
  isChurnRiskUser,
  isDemoUser,
  isFollowUpCrmStatus,
  type TumbuhFilter,
} from '../lib/tumbuh.js';
import { useUi } from '../lib/ui.js';

type SortKey = 'lastUsed' | 'reports' | 'created' | 'name';

const INITIAL_LIST_LIMIT = 5;
const LIST_STEP = 10;

function ListPaginationFooter({
  shown,
  total,
  noun,
  onMore,
  onViewAll,
  onCollapse,
  compact = false,
}: {
  shown: number;
  total: number;
  noun: string;
  onMore?: () => void;
  onViewAll: () => void;
  onCollapse: () => void;
  compact?: boolean;
}): ReactNode {
  if (total <= INITIAL_LIST_LIMIT) return null;
  const remaining = total - shown;
  const nextBatch = Math.min(LIST_STEP, remaining);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${
        compact
          ? 'mt-2.5 border-t border-line/60 pt-2.5 text-[11px]'
          : 'rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[12px]'
      }`}
    >
      <span className="tabular-nums text-muted">
        Menampilkan <strong className="font-medium text-ink">{shown}</strong> dari{' '}
        <strong className="font-medium text-ink">{total}</strong> {noun}
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        {remaining > 0 && onMore && remaining > nextBatch ? (
          <button
            type="button"
            onClick={onMore}
            className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-ink hover:bg-surface2"
          >
            Tampilkan +{nextBatch}
          </button>
        ) : null}

        {remaining > 0 ? (
          <button
            type="button"
            onClick={onViewAll}
            className="rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
          >
            Lihat semua ({total})
          </button>
        ) : null}

        {shown > INITIAL_LIST_LIMIT ? (
          <button
            type="button"
            onClick={onCollapse}
            className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:text-ink"
          >
            Ringkas ({INITIAL_LIST_LIMIT})
          </button>
        ) : null}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  delta,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  delta?: string;
}): ReactNode {
  return (
    <div className="card px-3.5 py-3 sm:px-4 sm:py-3.5">
      <div className="text-[11px] uppercase tracking-[0.04em] text-muted sm:text-[11.5px]">
        {label}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
        <span className="text-[22px] font-semibold leading-none tabular-nums sm:text-[24px]">
          {value}
        </span>
        {delta ? (
          <span className="inline-flex items-center rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-ok">
            {delta}
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 text-[11px] leading-snug text-muted sm:text-[11.5px]">{hint}</div>
    </div>
  );
}

function BimbelLogo({
  logoPath,
  alt,
  size = 36,
}: {
  logoPath?: string | null;
  alt: string;
  size?: number;
}): ReactNode {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const src = logoPath ? `/api/platforms/tumbuh/logo?path=${encodeURIComponent(logoPath)}` : null;

  if (!src || failedPath === logoPath) {
    return <TumbuhLogo size={size} className="shrink-0" decorative />;
  }

  const isLoaded = loadedPath === logoPath;

  return (
    <span
      style={{ width: size, height: size }}
      className="relative inline-block shrink-0 overflow-hidden rounded-[10px] border border-line bg-white p-0.5"
    >
      {!isLoaded ? <span aria-hidden="true" className="shimmer absolute inset-0" /> : null}
      <img
        src={src}
        alt={`Logo ${alt}`}
        loading="lazy"
        decoding="async"
        width={size}
        height={size}
        onLoad={() => setLoadedPath(logoPath ?? null)}
        onError={() => setFailedPath(logoPath ?? null)}
        className={`h-full w-full object-contain transition-opacity duration-200 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
}

function DemoBadge(): ReactNode {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-amber-700 dark:text-amber-300">
      <FlaskConical size={10} />
      Akun Demo
    </span>
  );
}

function ChurnRiskBadge(): ReactNode {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-err/35 bg-err/10 px-2 py-0.5 text-[10px] font-semibold text-err">
      <AlertTriangle size={10} />
      Berisiko churn
    </span>
  );
}

const CRM_STATUS_OPTIONS: Array<{ id: TumbuhCrmStatus; label: string }> = [
  { id: 'none', label: 'Normal' },
  { id: 'to_contact', label: 'Perlu di-WA' },
  { id: 'contacted', label: 'Sudah di-WA' },
  { id: 'power_user', label: 'Power User' },
  { id: 'needs_help', label: 'Perlu bantuan' },
];

function FounderCrmBox({
  user,
  crmRecord,
  feedback,
}: {
  user: TumbuhUserRow;
  crmRecord?: TumbuhCrmRecord;
  feedback?: TumbuhFeedbackItem;
}): ReactNode {
  const saveCrm = useSaveTumbuhCrm();
  const [status, setStatus] = useState<TumbuhCrmStatus>(crmRecord?.status ?? 'none');
  const [note, setNote] = useState(crmRecord?.note ?? '');
  const [savedFlag, setSavedFlag] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setStatus(crmRecord?.status ?? 'none');
    setNote(crmRecord?.note ?? '');
  }, [crmRecord?.status, crmRecord?.note, user.id]);

  const dirty = status !== (crmRecord?.status ?? 'none') || note.trim() !== (crmRecord?.note ?? '');
  const waUrl = formatWhatsappUrl(feedback?.phone);
  const threadsUrl = formatThreadsUrl(feedback?.threadsHandle);

  const handleSave = () => {
    setErrorMsg(null);
    setSavedFlag(false);
    saveCrm.mutate(
      { userId: user.id, status, note: note.trim() },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            setErrorMsg(res.error.message);
            return;
          }
          setSavedFlag(true);
          window.setTimeout(() => setSavedFlag(false), 2500);
        },
        onError: () => {
          setErrorMsg('Gagal menyimpan catatan CRM');
        },
      },
    );
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
          <NotebookPen size={12} className="text-accent" />
          <span>CRM & Catatan Founder</span>
        </div>
        {crmRecord?.updatedAt ? (
          <span className="text-[10.5px] text-muted">
            Diperbarui {timeAgo(crmRecord.updatedAt)}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {CRM_STATUS_OPTIONS.map((opt) => {
          const active = status === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setStatus(opt.id);
                setSavedFlag(false);
              }}
              className={`rounded-lg border px-2.5 py-1 text-[11.5px] transition-colors ${
                active
                  ? 'border-accent/50 bg-accent-soft font-medium text-accent-ink'
                  : 'border-line bg-surface2/40 text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          value={note}
          maxLength={400}
          onChange={(e) => {
            setNote(e.target.value);
            setSavedFlag(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && dirty && !saveCrm.isPending) {
              e.preventDefault();
              handleSave();
            }
          }}
          placeholder="Catatan founder (mis. minta export rekap PDF bulanan, follow-up minggu depan…)"
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface2/30 px-2.5 py-1.5 text-[12px] text-ink placeholder:text-muted/70 focus:border-accent/50 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-ok/40 bg-ok/10 px-2.5 py-1.5 text-[11.5px] font-medium text-ok hover:opacity-90"
            >
              <MessageCircle size={12} />
              Chat WA
              <ArrowUpRight size={11} />
            </a>
          ) : null}

          {threadsUrl ? (
            <a
              href={threadsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] text-ink hover:border-accent/40 hover:text-accent"
            >
              Threads
              <ArrowUpRight size={11} />
            </a>
          ) : null}

          <button
            type="button"
            disabled={!dirty || saveCrm.isPending}
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[11.5px] font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {saveCrm.isPending ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      </div>

      {savedFlag ? (
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-ok">
          <Check size={12} />
          Tersimpan ke Control Tower
        </div>
      ) : null}

      {errorMsg ? <div className="text-[11px] text-err">{errorMsg}</div> : null}
    </div>
  );
}

function OnboardingFunnel({ overview }: { overview: TumbuhOverview }): ReactNode {
  const { summary, users } = overview;
  const realUsers = users.filter((u) => !isDemoUser(u));
  const demoCount = summary.demoUsers ?? users.length - realUsers.length;
  const total = Math.max(1, summary.totalUsers);
  const withBrandAsset = realUsers.filter((u) => Boolean(u.logoPath || u.hasSignature)).length;

  const steps = [
    {
      label: 'Daftar',
      count: summary.totalUsers,
      sub: 'akun real',
      tone: 'bg-accent',
    },
    {
      label: 'Isi Profil',
      count: summary.withProfile,
      sub: 'profil bimbel',
      tone: 'bg-accent/90',
    },
    {
      label: 'Logo / TTD',
      count: withBrandAsset,
      sub: `${summary.withLogo ?? 0} logo · ${summary.withSignature ?? 0} TTD`,
      tone: 'bg-accent/80',
    },
    {
      label: 'Tambah Anak',
      count: summary.withStudents ?? realUsers.filter((u) => u.studentCount > 0).length,
      sub: `${summary.totalStudents ?? 0} anak aktif`,
      tone: 'bg-ok/85',
    },
    {
      label: 'Catat Sesi',
      count: summary.withReports,
      sub: `${summary.totalReports ?? 0} laporan real`,
      tone: 'bg-ok',
    },
    {
      label: 'Pakai Tarif',
      count: summary.withPricing ?? realUsers.filter((u) => (u.paidReportCount ?? 0) > 0).length,
      sub: 'invoice / fee',
      tone: 'bg-warn',
    },
    {
      label: 'Isi Feedback',
      count: summary.withFeedback ?? overview.feedbackSummary?.submitted ?? 0,
      sub: `${overview.feedbackSummary?.withContact ?? 0} kontak WA/Threads`,
      tone: 'bg-accent',
    },
  ];

  return (
    <section className="card min-w-0 overflow-hidden p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
              Funnel Onboarding & Adopsi Fitur
            </h2>
            {demoCount > 0 ? (
              <span className="rounded-full bg-surface2 px-2 py-0.5 text-[10.5px] text-muted">
                Hanya data real (excl. {demoCount} demo)
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[11.5px] text-muted">
            Konversi akun real dari daftar hingga mencatat sesi, tarif invoice, dan feedback.
          </p>
        </div>
        <span className="text-[11.5px] tabular-nums text-muted">
          Konversi aktif sesi:{' '}
          <strong className="font-semibold text-ink">
            {summary.totalUsers > 0 ? Math.round((summary.withReports / total) * 100) : 0}%
          </strong>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {steps.map((step) => {
          const pct = summary.totalUsers > 0 ? Math.round((step.count / total) * 100) : 0;
          return (
            <div
              key={step.label}
              className="rounded-xl border border-line/70 bg-surface2/40 px-3 py-2.5"
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-[11px] font-medium text-muted">{step.label}</span>
                <span className="text-[11px] font-medium tabular-nums text-muted">{pct}%</span>
              </div>
              <div className="mt-1 text-[20px] font-semibold leading-none tabular-nums text-ink">
                {step.count}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
                <div
                  className={`h-full rounded-full ${step.tone}`}
                  style={{ width: `${Math.max(step.count > 0 ? 4 : 0, pct)}%` }}
                />
              </div>
              <div className="mt-1.5 truncate text-[10.5px] text-muted">{step.sub}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DailyTrendCard({ points }: { points: TumbuhDailyPoint[] }): ReactNode {
  const [range, setRange] = useState<7 | 14 | 30>(14);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const sliced = useMemo(() => points.slice(-range), [points, range]);

  const totals = useMemo(() => {
    let reports = 0;
    let newUsers = 0;
    let maxVal = 1;
    for (const pt of sliced) {
      reports += pt.reports;
      newUsers += pt.newUsers;
      maxVal = Math.max(maxVal, pt.reports, pt.newUsers);
    }
    return { reports, newUsers, maxVal };
  }, [sliced]);

  const activePoint = useMemo(() => {
    if (sliced.length === 0) return null;
    if (selectedDate) {
      const found = sliced.find((p) => p.date === selectedDate);
      if (found) return found;
    }
    for (let i = sliced.length - 1; i >= 0; i -= 1) {
      const pt = sliced[i]!;
      if (pt.reports > 0 || pt.newUsers > 0) return pt;
    }
    return sliced.at(-1) ?? null;
  }, [sliced, selectedDate]);

  const firstDate = sliced[0]?.date;
  const midDate = sliced[Math.floor(sliced.length / 2)]?.date;
  const lastDate = sliced[sliced.length - 1]?.date;
  const midScale = totals.maxVal > 1 ? Math.round(totals.maxVal / 2) : null;

  return (
    <section className="card flex min-w-0 flex-col justify-between overflow-hidden p-4 lg:col-span-7">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
            Tren Harian Real (WIB)
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-sm bg-accent" />
              Sesi / Laporan:{' '}
              <strong className="font-semibold tabular-nums text-ink">{totals.reports}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-sm bg-ok" />
              Akun baru:{' '}
              <strong className="font-semibold tabular-nums text-ink">{totals.newUsers}</strong>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRange(days)}
              className={`rounded-lg border px-2 py-0.5 text-[11.5px] ${
                range === days
                  ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              {days}h
            </button>
          ))}
        </div>
      </div>

      {sliced.length === 0 ? (
        <div className="py-10 text-center text-[12px] text-muted">
          Belum ada data tren harian.
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {activePoint ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 bg-surface2/50 px-2.5 py-1.5 text-[11.5px]">
              <span className="font-medium tabular-nums text-ink">
                {formatShortDay(activePoint.date)}
              </span>
              <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                <span className="inline-flex items-center gap-1 text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  <strong className="font-semibold text-ink">{activePoint.reports}</strong> sesi
                </span>
                <span className="inline-flex items-center gap-1 text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                  <strong className="font-semibold text-ink">{activePoint.newUsers}</strong> akun baru
                </span>
              </div>
            </div>
          ) : null}

          <div className="flex items-stretch gap-1.5">
            <div className="flex w-6 shrink-0 flex-col justify-between py-2 text-right text-[10px] tabular-nums text-muted/80">
              <span>{totals.maxVal}</span>
              <span>{midScale ?? ''}</span>
              <span>0</span>
            </div>

            <div className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-line/60 bg-surface2/30 px-1.5 pb-2 pt-3 sm:px-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-3 bottom-2 flex flex-col justify-between"
              >
                <div className="border-t border-dashed border-line/60" />
                <div className="border-t border-dashed border-line/50" />
                <div className="border-t border-line/70" />
              </div>

              <div className="relative flex h-[142px] items-end gap-0.5 sm:gap-1">
                {sliced.map((pt) => {
                  const repH = pt.reports > 0 ? Math.round((pt.reports / totals.maxVal) * 100) : 0;
                  const usrH = pt.newUsers > 0 ? Math.round((pt.newUsers / totals.maxVal) * 100) : 0;
                  const isSelected = activePoint?.date === pt.date;
                  const title = `${formatShortDay(pt.date)}: ${pt.reports} sesi, ${pt.newUsers} akun baru`;

                  return (
                    <button
                      key={pt.date}
                      type="button"
                      title={title}
                      aria-label={title}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedDate(pt.date)}
                      onMouseEnter={() => setSelectedDate(pt.date)}
                      className={`group flex h-full min-w-0 flex-1 items-end justify-center gap-[1px] rounded-md px-[1px] transition-colors sm:gap-[2px] ${
                        isSelected
                          ? 'bg-accent/10 ring-1 ring-accent/35'
                          : 'hover:bg-surface2/80'
                      }`}
                    >
                      {pt.reports > 0 ? (
                        <span
                          className="min-h-[5px] w-1/2 max-w-[10px] rounded-t-sm bg-accent/85 transition-all group-hover:bg-accent"
                          style={{ height: `${repH}%` }}
                        />
                      ) : null}
                      {pt.newUsers > 0 ? (
                        <span
                          className="min-h-[5px] w-1/2 max-w-[10px] rounded-t-sm bg-ok/85 transition-all group-hover:bg-ok"
                          style={{ height: `${usrH}%` }}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pl-7 pr-1 text-[10.5px] tabular-nums text-muted">
            <span>{firstDate ? formatShortDay(firstDate) : ''}</span>
            <span>{midDate ? formatShortDay(midDate) : ''}</span>
            <span>{lastDate ? formatShortDay(lastDate) : ''}</span>
          </div>
        </div>
      )}
    </section>
  );
}

type FeedFilter = 'all' | TumbuhActivityEvent['kind'];

function ActivityFeedCard({ events }: { events: TumbuhActivityEvent[] }): ReactNode {
  const [kindFilter, setKindFilter] = useState<FeedFilter>('all');
  const [showAll, setShowAll] = useState(false);

  const groupedEvents = useMemo(() => {
    const filtered = kindFilter === 'all' ? events : events.filter((e) => e.kind === kindFilter);
    return groupActivityEvents(filtered);
  }, [events, kindFilter]);

  const displayedEvents = showAll ? groupedEvents : groupedEvents.slice(0, INITIAL_LIST_LIMIT);

  const kindMeta = (kind: TumbuhActivityEvent['kind']) => {
    if (kind === 'report') {
      return {
        label: 'Sesi',
        className: 'bg-accent-soft text-accent-ink',
        icon: <FileText size={11} />,
      };
    }
    if (kind === 'student') {
      return {
        label: 'Anak',
        className: 'bg-ok/10 text-ok',
        icon: <GraduationCap size={11} />,
      };
    }
    if (kind === 'feedback') {
      return {
        label: 'Feedback',
        className: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
        icon: <MessageSquareHeart size={11} />,
      };
    }
    return {
      label: 'Daftar',
      className: 'bg-warn/10 text-warn',
      icon: <UserPlus size={11} />,
    };
  };

  return (
    <section className="card flex min-w-0 flex-col overflow-hidden p-4 lg:col-span-5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Activity size={13} className="shrink-0 text-accent" />
          <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
            Aktivitas Terbaru
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'report', label: 'Sesi' },
              { id: 'student', label: 'Anak' },
              { id: 'feedback', label: 'Feedback' },
              { id: 'signup', label: 'Daftar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setKindFilter(tab.id);
                setShowAll(false);
              }}
              className={`rounded-md px-1.5 py-0.5 text-[10.5px] ${
                kindFilter === tab.id
                  ? 'bg-accent-soft font-medium text-accent-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {groupedEvents.length === 0 ? (
        <div className="py-10 text-center text-[12px] text-muted">
          Belum ada aktivitas pada kategori ini.
        </div>
      ) : (
        <>
          <div
            className={`divide-y divide-line/60 pr-1 ${
              showAll ? 'max-h-[320px] overflow-y-auto' : ''
            }`}
          >
            {displayedEvents.map((ev) => {
              const meta = kindMeta(ev.kind);
              const actor = ev.tutoringName || ev.username;

              return (
                <div
                  key={ev.id}
                  className="flex min-w-0 items-start justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${meta.className}`}
                      >
                        {meta.icon}
                        {meta.label}
                        {ev.count > 1 ? ` ×${ev.count}` : ''}
                      </span>
                      <span className="min-w-0 truncate text-[12px] font-medium text-ink">
                        {actor}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 break-words text-[11.5px] text-muted">
                      {ev.detail}
                    </p>
                  </div>
                  <span
                    title={formatDateTime(ev.occurredAt)}
                    className="shrink-0 whitespace-nowrap text-[10.5px] tabular-nums text-muted"
                  >
                    {timeAgo(ev.occurredAt)}
                  </span>
                </div>
              );
            })}
          </div>

          <ListPaginationFooter
            compact
            shown={displayedEvents.length}
            total={groupedEvents.length}
            noun="aktivitas"
            onViewAll={() => setShowAll(true)}
            onCollapse={() => setShowAll(false)}
          />
        </>
      )}
    </section>
  );
}

function feedbackMoodMeta(mood: TumbuhFeedbackMood): { label: string; className: string } | null {
  if (mood === 'great') {
    return { label: 'Sangat membantu', className: 'bg-ok/10 text-ok border border-ok/30' };
  }
  if (mood === 'good') {
    return { label: 'Cukup membantu', className: 'bg-warn/10 text-warn border border-warn/30' };
  }
  if (mood === 'needs_work') {
    return { label: 'Ada kendala', className: 'bg-danger/10 text-danger border border-danger/30' };
  }
  return null;
}

function feedbackStatusMeta(status: TumbuhFeedbackStatus): { label: string; className: string } {
  if (status === 'submitted') {
    return { label: 'Submitted', className: 'bg-ok/10 text-ok' };
  }
  if (status === 'snoozed') {
    return { label: 'Nanti dulu', className: 'bg-warn/10 text-warn' };
  }
  return { label: 'Ditutup', className: 'bg-track text-muted' };
}

type FeedbackFilter = 'all' | 'submitted' | 'needs_work' | 'contact' | 'snoozed' | 'dismissed';

function FeedbackFunnelCard({
  overview,
  search,
  showDemo,
}: {
  overview: TumbuhOverview;
  search: string;
  showDemo: boolean;
}): ReactNode {
  const [fbFilter, setFbFilter] = useState<FeedbackFilter>('all');
  const [fbLimit, setFbLimit] = useState(INITIAL_LIST_LIMIT);
  const feedbacks = overview.feedbacks ?? [];
  const fbSummary = overview.feedbackSummary ?? {
    totalResponses: 0,
    submitted: 0,
    snoozed: 0,
    dismissed: 0,
    withContact: 0,
    moodGreat: 0,
    moodGood: 0,
    moodNeedsWork: 0,
  };
  const totalRealUsers = Math.max(1, overview.summary.totalUsers);

  const funnelStages = [
    {
      label: 'Akun Real',
      count: overview.summary.totalUsers,
      sub: 'target pesan intro',
      tone: 'bg-accent/80',
    },
    {
      label: 'Merespons',
      count: fbSummary.totalResponses,
      sub: `${fbSummary.snoozed} nanti · ${fbSummary.dismissed} tutup`,
      tone: 'bg-accent',
    },
    {
      label: 'Isi Feedback',
      count: fbSummary.submitted,
      sub: `${fbSummary.moodGreat} senang · ${fbSummary.moodNeedsWork} kendala`,
      tone: 'bg-ok',
    },
    {
      label: 'Tinggalkan Kontak',
      count: fbSummary.withContact,
      sub: 'siap follow-up WA / Threads',
      tone: 'bg-warn',
    },
  ];

  const visibleFeedbacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedbacks.filter((fb) => {
      if (!showDemo && (fb.isDemo || fb.username.toLowerCase() === 'rina')) return false;
      if (fbFilter === 'submitted' && fb.status !== 'submitted') return false;
      if (fbFilter === 'snoozed' && fb.status !== 'snoozed') return false;
      if (fbFilter === 'dismissed' && fb.status !== 'dismissed') return false;
      if (fbFilter === 'needs_work' && fb.mood !== 'needs_work') return false;
      if (fbFilter === 'contact' && !fb.phone && !fb.threadsHandle) return false;
      if (!q) return true;
      return `${fb.username} ${fb.displayName} ${fb.tutoringName} ${fb.region} ${fb.suggestion} ${fb.dailyFriction}`
        .toLowerCase()
        .includes(q);
    });
  }, [feedbacks, fbFilter, search, showDemo]);

  const filterTabs: Array<{ id: FeedbackFilter; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: fbSummary.totalResponses },
    { id: 'submitted', label: 'Submitted', count: fbSummary.submitted },
    { id: 'needs_work', label: 'Ada kendala', count: fbSummary.moodNeedsWork },
    { id: 'contact', label: 'Punya kontak', count: fbSummary.withContact },
    { id: 'snoozed', label: 'Nanti dulu', count: fbSummary.snoozed },
    { id: 'dismissed', label: 'Ditutup', count: fbSummary.dismissed },
  ];

  return (
    <section className="card min-w-0 space-y-3.5 overflow-hidden p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <MessageSquareHeart size={14} className="shrink-0 text-accent" />
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
              Feedback & Funnel Lead
            </h2>
            <span className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
              public.user_feedback
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-muted">
            Pantau respons pesan perkenalan, sentimen mood, kendala harian, saran fitur, dan kontak
            follow-up WA / Threads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
          <button
            type="button"
            onClick={() => setFbFilter('submitted')}
            className="rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-ok hover:opacity-90"
          >
            Sangat membantu: <strong>{fbSummary.moodGreat}</strong>
          </button>
          <button
            type="button"
            onClick={() => setFbFilter('submitted')}
            className="rounded-full border border-warn/30 bg-warn/10 px-2 py-0.5 text-warn hover:opacity-90"
          >
            Cukup: <strong>{fbSummary.moodGood}</strong>
          </button>
          <button
            type="button"
            onClick={() => setFbFilter('needs_work')}
            className="rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-danger hover:opacity-90"
          >
            Ada kendala: <strong>{fbSummary.moodNeedsWork}</strong>
          </button>
        </div>
      </div>

      {/* 4-Stage Lead Funnel */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {funnelStages.map((stage) => {
          const pct =
            overview.summary.totalUsers > 0
              ? Math.round((stage.count / totalRealUsers) * 100)
              : 0;
          return (
            <div
              key={stage.label}
              className="rounded-xl border border-line/70 bg-surface2/40 px-3 py-2.5"
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-[11px] font-medium text-muted">{stage.label}</span>
                <span className="text-[11px] font-medium tabular-nums text-muted">{pct}%</span>
              </div>
              <div className="mt-1 text-[20px] font-semibold leading-none tabular-nums text-ink">
                {stage.count}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
                <div
                  className={`h-full rounded-full ${stage.tone}`}
                  style={{ width: `${Math.max(stage.count > 0 ? 4 : 0, pct)}%` }}
                />
              </div>
              <div className="mt-1.5 truncate text-[10.5px] text-muted">{stage.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setFbFilter(tab.id);
              setFbLimit(INITIAL_LIST_LIMIT);
            }}
            className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[11.5px] ${
              fbFilter === tab.id
                ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            <span>{tab.label}</span>
            <span className="tabular-nums opacity-75">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* Feedback Cards */}
      {visibleFeedbacks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface2/30 px-4 py-6 text-center text-[12px] text-muted">
          {feedbacks.length === 0
            ? 'Belum ada respons user_feedback yang masuk. Begitu pengguna merespons pesan perkenalan di Tumbuh, data mood, kendala, saran, dan kontak WA/Threads akan tampil otomatis di sini.'
            : 'Tidak ada feedback yang cocok dengan filter atau pencarian.'}
        </div>
      ) : (
        <>
          <div className="grid gap-2.5 md:grid-cols-2">
            {visibleFeedbacks.slice(0, fbLimit).map((fb: TumbuhFeedbackItem) => {
            const demo = Boolean(fb.isDemo || fb.username.toLowerCase() === 'rina');
            const stMeta = feedbackStatusMeta(fb.status);
            const mdMeta = feedbackMoodMeta(fb.mood);
            const waUrl = formatWhatsappUrl(fb.phone);
            const threadsUrl = formatThreadsUrl(fb.threadsHandle);
            const title = fb.tutoringName || fb.displayName || fb.username;

            return (
              <article
                key={fb.tutorId}
                className={`flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border p-3.5 ${
                  demo
                    ? 'border-amber-500/45 border-l-4 border-l-amber-500 bg-amber-500/[0.07] dark:bg-amber-400/[0.08]'
                    : 'border-line bg-surface2/25'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-ink">{title}</span>
                        <span className="font-mono text-[11px] text-muted">@{fb.username}</span>
                        {demo ? <DemoBadge /> : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                        {fb.region ? (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin size={10} />
                            {fb.region}
                          </span>
                        ) : null}
                        <span className="tabular-nums">{fb.reportCount} laporan saat isi</span>
                        <span title={formatDateTime(fb.updatedAt)}>· {timeAgo(fb.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${stMeta.className}`}
                      >
                        {stMeta.label}
                      </span>
                      {mdMeta ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${mdMeta.className}`}
                        >
                          {mdMeta.label}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {fb.dailyFriction ? (
                    <div className="rounded-lg border border-warn/30 bg-warn/5 px-2.5 py-2 text-[12px]">
                      <div className="text-[10px] font-medium uppercase tracking-[0.04em] text-warn">
                        Kendala Harian
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-ink">
                        {fb.dailyFriction}
                      </p>
                    </div>
                  ) : null}

                  {fb.suggestion ? (
                    <div className="rounded-lg border border-line/70 bg-surface px-2.5 py-2 text-[12px]">
                      <div className="text-[10px] font-medium uppercase tracking-[0.04em] text-muted">
                        Saran & Masukan
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-ink">
                        {fb.suggestion}
                      </p>
                    </div>
                  ) : null}

                  {!fb.dailyFriction && !fb.suggestion ? (
                    <p className="text-[11.5px] italic text-muted">
                      Tidak menuliskan catatan teks tambahan.
                    </p>
                  ) : null}
                </div>

                {waUrl || threadsUrl ? (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2">
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-ok/40 bg-ok/10 px-2.5 py-1 text-[11.5px] font-medium text-ok hover:opacity-90"
                      >
                        <MessageCircle size={11} />
                        Chat WA ({fb.phone})
                        <ArrowUpRight size={11} />
                      </a>
                    ) : null}
                    {threadsUrl ? (
                      <a
                        href={threadsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-ink hover:border-accent/40 hover:text-accent"
                      >
                        Threads @{fb.threadsHandle.replace(/^@+/, '')}
                        <ArrowUpRight size={11} />
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
          </div>

          <ListPaginationFooter
            compact
            shown={Math.min(fbLimit, visibleFeedbacks.length)}
            total={visibleFeedbacks.length}
            noun="feedback"
            onMore={() => setFbLimit((prev) => prev + LIST_STEP)}
            onViewAll={() => setFbLimit(visibleFeedbacks.length)}
            onCollapse={() => setFbLimit(INITIAL_LIST_LIMIT)}
          />
        </>
      )}
    </section>
  );
}

function SetupBadges({ user }: { user: TumbuhUserRow }): ReactNode {
  const badges = [
    { key: 'logo', label: 'Logo', active: Boolean(user.logoPath), icon: <ImageIcon size={10} /> },
    { key: 'sig', label: 'TTD', active: Boolean(user.hasSignature), icon: <PenTool size={10} /> },
    {
      key: 'svc',
      label: user.serviceCount ? `Layanan (${user.serviceCount})` : 'Layanan',
      active: (user.serviceCount ?? 0) > 0,
      icon: <Layers size={10} />,
    },
    {
      key: 'tch',
      label: user.teacherCount ? `Guru (${user.teacherCount})` : 'Guru',
      active: (user.teacherCount ?? 0) > 0,
      icon: <Users size={10} />,
    },
    {
      key: 'fee',
      label: 'Tarif',
      active: (user.paidReportCount ?? 0) > 0,
      icon: <Banknote size={10} />,
    },
    {
      key: 'fb',
      label: 'Feedback',
      active: user.feedbackStatus === 'submitted',
      icon: <MessageSquareHeart size={10} />,
    },
  ];

  const activeBadges = badges.filter((b) => b.active);
  if (activeBadges.length === 0) {
    return <span className="text-[11.5px] text-muted/70">Belum setup</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {activeBadges.map((b) => (
        <span
          key={b.key}
          className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10.5px] text-ink"
        >
          <span className="text-muted">{b.icon}</span>
          {b.label}
        </span>
      ))}
    </div>
  );
}

interface LightboxItem {
  id: string;
  storagePath: string;
  caption: string;
  subtitle: string;
}

function photoProxyUrl(path: string): string {
  return `/api/platforms/tumbuh/photo?path=${encodeURIComponent(path)}`;
}

const INITIAL_PHOTO_LIMIT = 6;

function PhotoThumb({
  photo,
  onClick,
}: {
  photo: TumbuhPhotoSample;
  onClick: () => void;
}): ReactNode {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setStatus('loaded');
    }
  }, [photo.storagePath]);

  return (
    <button
      type="button"
      onClick={onClick}
      title={photo.caption || photo.reportTopic || 'Lihat foto'}
      style={{ contentVisibility: 'auto', containIntrinsicSize: '120px 120px' }}
      className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-surface2 text-left focus:outline-none focus:ring-2 focus:ring-accent/50"
    >
      {status === 'loading' ? (
        <div
          aria-hidden="true"
          className="shimmer absolute inset-0 flex items-center justify-center"
        >
          <ImageIcon size={16} className="relative z-10 text-muted/40" />
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[10px] text-muted">
          <ImageIcon size={16} />
          <span>Tidak tersedia</span>
        </div>
      ) : (
        <img
          ref={imgRef}
          src={photoProxyUrl(photo.storagePath)}
          alt={photo.caption || photo.reportTopic || 'Foto kegiatan'}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          width={160}
          height={160}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`h-full w-full object-cover transition-all duration-200 group-hover:scale-105 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {status === 'loaded' && (photo.reportDate || photo.caption) ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-1.5 pb-1 pt-4 text-[10px] leading-tight text-white">
          <div className="truncate">
            {photo.caption || photo.reportTopic || formatShortDay(photo.reportDate)}
          </div>
        </div>
      ) : null}
    </button>
  );
}

function PhotoLightbox({
  items,
  index,
  onChangeIndex,
  onClose,
}: {
  items: LightboxItem[];
  index: number;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
}): ReactNode {
  const current = items[index];
  const src = current ? photoProxyUrl(current.storagePath) : '';
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgStatus, setImgStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    setImgStatus('loading');
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgStatus('loaded');
    }
  }, [src]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && items.length > 1) {
        onChangeIndex((index - 1 + items.length) % items.length);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        onChangeIndex((index + 1) % items.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onChangeIndex, onClose]);

  if (!current) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau foto laporan"
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-3 backdrop-blur-xs sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-neutral-950 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-[12px]">
          <div className="min-w-0 truncate">
            <span className="font-medium text-white">
              {current.caption || current.subtitle || 'Foto Laporan'}
            </span>
            {items.length > 1 ? (
              <span className="ml-2 tabular-nums text-white/60">
                {index + 1} / {items.length}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[11px] text-white/80 hover:bg-white/10 hover:text-white"
            >
              Buka asli
              <ArrowUpRight size={11} />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="grid h-7 w-7 place-items-center rounded-lg border border-white/15 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-[260px] items-center justify-center bg-black/60 p-3 sm:min-h-[340px] sm:p-4">
          {imgStatus === 'loading' ? (
            <div className="flex h-[240px] w-full max-w-md flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 sm:h-[300px]">
              <ImageIcon size={24} className="animate-pulse text-white/35" />
              <span className="text-[11.5px] text-white/55">Memuat foto…</span>
            </div>
          ) : null}

          {imgStatus === 'error' ? (
            <div className="flex h-[220px] flex-col items-center justify-center gap-2 text-white/60">
              <ImageIcon size={24} />
              <span className="text-[12px]">Foto gagal dimuat dari storage.</span>
            </div>
          ) : (
            <img
              ref={imgRef}
              key={src}
              src={src}
              alt={current.caption || 'Foto kegiatan bimbel'}
              decoding="async"
              onLoad={() => setImgStatus('loaded')}
              onError={() => setImgStatus('error')}
              className={`max-h-[70dvh] max-w-full rounded-lg object-contain transition-opacity duration-200 ${
                imgStatus === 'loaded' ? 'opacity-100' : 'pointer-events-none absolute opacity-0'
              }`}
            />
          )}

          {items.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => onChangeIndex((index - 1 + items.length) % items.length)}
                aria-label="Foto sebelumnya"
                className="absolute left-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/80"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => onChangeIndex((index + 1) % items.length)}
                aria-label="Foto berikutnya"
                className="absolute right-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/80"
              >
                <ChevronRight size={18} />
              </button>
            </>
          ) : null}
        </div>

        {current.subtitle || current.caption ? (
          <div className="border-t border-white/10 px-4 py-2.5 text-[11.5px] text-white/75">
            {current.caption ? <div className="font-medium text-white">{current.caption}</div> : null}
            {current.subtitle ? <div className="text-white/65">{current.subtitle}</div> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BimbelDetailPanel({
  user,
  crmRecord,
  feedback,
}: {
  user: TumbuhUserRow;
  crmRecord?: TumbuhCrmRecord;
  feedback?: TumbuhFeedbackItem;
}): ReactNode {
  const detailQuery = useTumbuhUserDetail(user.id, true);
  const detail = detailQuery.data?.ok ? detailQuery.data.data : null;
  const error = detailQuery.data && !detailQuery.data.ok ? detailQuery.data.error.message : null;
  const demo = isDemoUser(user);
  const churnRisk = isChurnRiskUser(user);
  const [lightbox, setLightbox] = useState<{ items: LightboxItem[]; index: number } | null>(null);
  const [showAllPhotos, setShowAllPhotos] = useState(false);

  const recentPhotos: TumbuhPhotoSample[] = detail?.recentPhotos ?? [];
  const displayedPhotos = showAllPhotos
    ? recentPhotos
    : recentPhotos.slice(0, INITIAL_PHOTO_LIMIT);
  const openGalleryAt = (idx: number) => {
    setLightbox({
      index: idx,
      items: recentPhotos.map((ph) => ({
        id: ph.id,
        storagePath: ph.storagePath,
        caption: ph.caption,
        subtitle: [
          ph.reportTopic,
          ph.reportDate ? formatShortDay(ph.reportDate) : formatDate(ph.createdAt),
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    });
  };

  return (
    <div
      className={`space-y-3 border-t border-line px-3.5 py-3 sm:px-4 sm:py-3.5 ${
        demo ? 'border-l-4 border-l-amber-500 bg-amber-500/[0.06] dark:bg-amber-400/[0.06]' : 'bg-surface2/30'
      }`}
    >
      {demo ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-800 dark:text-amber-200">
          <FlaskConical size={13} className="mt-0.5 shrink-0" />
          <span>
            <strong>Akun Demo</strong> — seluruh laporan, anak didik, dan jurnal akun ini dipisahkan
            agar tidak memengaruhi akumulasi KPI, funnel, tren harian, maupun aktivitas terbaru.
          </span>
        </div>
      ) : null}
      {churnRisk ? (
        <div className="flex items-start gap-2 rounded-lg border border-err/35 bg-err/8 px-3 py-2 text-[11.5px] text-err">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          <span>
            <strong>Berisiko churn</strong> — bimbel ini sudah mencatat {user.reportCount} laporan,
            namun belum terlihat aktif lagi lebih dari 7 hari. Cek catatan atau hubungi lewat WA.
          </span>
        </div>
      ) : null}
      {!demo ? <FounderCrmBox user={user} crmRecord={crmRecord} feedback={feedback} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] text-muted">
          {user.lastSignInAt
            ? `Login terakhir ${timeAgo(user.lastSignInAt)} (${formatDateTime(user.lastSignInAt)})`
            : 'Belum ada riwayat login tercatat'}
        </div>

        <button
          type="button"
          onClick={detailQuery.refetch}
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:text-ink"
        >
          <RefreshCw
            size={11}
            className={detailQuery.isFetching ? 'motion-safe:animate-spin' : undefined}
          />
          Segarkan detail
        </button>
      </div>

      {error ? (
        <SectionError message={error} onRetry={detailQuery.refetch} />
      ) : detailQuery.isFetching && !detail ? (
        <DetailPanelShimmer />
      ) : detail ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-line/70 bg-surface px-3 py-2">
              <div className="text-[10.5px] uppercase text-muted">Anak Didik</div>
              <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
                {detail.activeStudents} aktif
              </div>
              <div className="text-[10.5px] text-muted">{detail.archivedStudents} diarsipkan</div>
            </div>
            <div className="rounded-lg border border-line/70 bg-surface px-3 py-2">
              <div className="text-[10.5px] uppercase text-muted">Foto & Jurnal</div>
              <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
                {detail.totalPhotos} foto
              </div>
              <div className="text-[10.5px] text-muted">{detail.totalJournals} jurnal mengajar</div>
            </div>
            <div className="rounded-lg border border-line/70 bg-surface px-3 py-2">
              <div className="text-[10.5px] uppercase text-muted">Layanan & Guru</div>
              <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
                {detail.services.length} layanan
              </div>
              <div className="text-[10.5px] text-muted">{detail.teachers.length} guru tambahan</div>
            </div>
            <div className="rounded-lg border border-line/70 bg-surface px-3 py-2">
              <div className="text-[10.5px] uppercase text-muted">Nilai Sesi Tercatat</div>
              <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
                {formatRupiah(detail.totalSessionFee)}
              </div>
              <div className="text-[10.5px] text-muted">
                {user.paidReportCount ?? 0} sesi bertarif
              </div>
            </div>
          </div>

          {detail.services.length > 0 || detail.teachers.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
              {detail.services.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted">Layanan:</span>
                  {detail.services.map((svc) => (
                    <span
                      key={`${svc.name}-${svc.format}`}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-ink"
                    >
                      {svc.name}
                      <span className="rounded bg-track px-1 text-[10px] text-muted">
                        {svc.format}
                      </span>
                    </span>
                  ))}
                </div>
              ) : null}

              {detail.teachers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted">Guru:</span>
                  {detail.teachers.map((name) => (
                    <span
                      key={name}
                      className="rounded-md border border-line bg-surface px-2 py-0.5 text-ink"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {recentPhotos.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-surface2/40 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Camera size={12} />
                  Galeri Foto ({displayedPhotos.length}
                  {detail.totalPhotos > displayedPhotos.length ? ` / ${detail.totalPhotos}` : ''})
                </span>
                <div className="flex items-center gap-2 normal-case tracking-normal">
                  {recentPhotos.length > INITIAL_PHOTO_LIMIT ? (
                    <button
                      type="button"
                      onClick={() => setShowAllPhotos((v) => !v)}
                      className="rounded-md border border-line bg-surface px-2 py-0.5 text-[10.5px] font-medium text-ink hover:bg-surface2"
                    >
                      {showAllPhotos
                        ? `Ringkas (${INITIAL_PHOTO_LIMIT})`
                        : `Lihat semua (${recentPhotos.length})`}
                    </button>
                  ) : null}
                  <span className="hidden text-[10.5px] font-normal sm:inline">
                    Ketuk untuk perbesar
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 p-2.5 sm:grid-cols-4 sm:p-3 md:grid-cols-6">
                {displayedPhotos.map((ph, idx) => (
                  <PhotoThumb key={ph.id} photo={ph} onClick={() => openGalleryAt(idx)} />
                ))}
              </div>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="border-b border-line/70 bg-surface2/40 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
              5 Sesi / Laporan Terbaru ({detail.recentReports.length})
            </div>
            {detail.recentReports.length === 0 ? (
              <p className="px-3 py-3 text-[12px] text-muted">
                Bimbel ini belum pernah mencatat sesi atau laporan harian.
              </p>
            ) : (
              <>
                <div className="divide-y divide-line/60 sm:hidden">
                  {detail.recentReports.map((rep) => (
                    <div key={rep.id} className="space-y-1 px-3 py-2.5 text-[12px]">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-ink">{rep.topic || '—'}</span>
                        <span className="shrink-0 text-[11px] tabular-nums text-muted">
                          {rep.reportDate ? formatShortDay(rep.reportDate) : formatDate(rep.createdAt)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                        <span>{rep.serviceName || 'Reguler'}</span>
                        <span className="rounded bg-track px-1 py-0.5 text-[10px]">
                          {rep.serviceFormat}
                        </span>
                        {rep.teacherName ? <span>· {rep.teacherName}</span> : null}
                        {rep.attendance ? <span>· {rep.attendance}</span> : null}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-muted">
                        <span>{formatRupiah(rep.sessionFee)}</span>
                        {rep.photos && rep.photos.length > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                index: 0,
                                items: rep.photos!.map((p) => ({
                                  id: p.id,
                                  storagePath: p.storagePath,
                                  caption: p.caption,
                                  subtitle: [
                                    rep.topic || rep.serviceName || 'Sesi belajar',
                                    rep.reportDate
                                      ? formatShortDay(rep.reportDate)
                                      : formatDate(rep.createdAt),
                                  ].join(' · '),
                                })),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-2 py-0.5 font-medium text-accent-ink hover:opacity-90"
                          >
                            <Camera size={11} />
                            Lihat {rep.photos.length} foto
                          </button>
                        ) : rep.photoCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-ink">
                            <Camera size={11} />
                            {rep.photoCount} foto
                          </span>
                        ) : (
                          <span>0 foto</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr>
                        {['Tanggal', 'Topik', 'Layanan & Guru', 'Kehadiran', 'Tarif', 'Foto'].map(
                          (h) => (
                            <th
                              key={h}
                              className="border-b border-line/70 bg-surface2/20 px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted"
                            >
                              {h}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.recentReports.map((rep) => (
                        <tr
                          key={rep.id}
                          className="border-b border-line/60 last:border-0 hover:bg-surface2/40"
                        >
                          <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted">
                            {rep.reportDate ? formatShortDay(rep.reportDate) : formatDate(rep.createdAt)}
                          </td>
                          <td className="max-w-[260px] truncate px-3 py-2 font-medium text-ink">
                            {rep.topic || '—'}
                          </td>
                          <td className="px-3 py-2 text-muted">
                            <span>{rep.serviceName || 'Reguler'}</span>
                            <span className="ml-1.5 rounded bg-track px-1 py-0.5 text-[10px]">
                              {rep.serviceFormat}
                            </span>
                            {rep.teacherName ? (
                              <span className="ml-1.5 text-[11px]">· {rep.teacherName}</span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-muted">
                            {rep.attendance || '—'}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted">
                            {formatRupiah(rep.sessionFee)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted">
                            {rep.photos && rep.photos.length > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    index: 0,
                                    items: rep.photos!.map((p) => ({
                                      id: p.id,
                                      storagePath: p.storagePath,
                                      caption: p.caption,
                                      subtitle: [
                                        rep.topic || rep.serviceName || 'Sesi belajar',
                                        rep.reportDate
                                          ? formatShortDay(rep.reportDate)
                                          : formatDate(rep.createdAt),
                                      ].join(' · '),
                                    })),
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink hover:opacity-90"
                              >
                                <Camera size={11} />
                                {rep.photos.length}
                              </button>
                            ) : rep.photoCount > 0 ? (
                              <span className="inline-flex items-center gap-1 text-ink">
                                <Camera size={11} />
                                {rep.photoCount}
                              </span>
                            ) : (
                              '0'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {lightbox ? (
            <PhotoLightbox
              items={lightbox.items}
              index={lightbox.index}
              onChangeIndex={(next) =>
                setLightbox((prev) => (prev ? { ...prev, index: next } : null))
              }
              onClose={() => setLightbox(null)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function TumbuhPage(): ReactNode {
  const { search } = useUi();
  const query = useTumbuh();
  const crmQuery = useTumbuhCrm();
  const [filter, setFilter] = useState<TumbuhFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('lastUsed');
  const [showDemo, setShowDemo] = useState(true);
  const [userLimit, setUserLimit] = useState(INITIAL_LIST_LIMIT);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const overview = query.data?.ok ? query.data.data : null;
  const crmMap = useMemo(
    () => (crmQuery.data?.ok ? crmQuery.data.data : {}),
    [crmQuery.data],
  );
  const feedbackByUserId = useMemo(() => {
    const map = new Map<string, TumbuhFeedbackItem>();
    for (const fb of overview?.feedbacks ?? []) {
      map.set(fb.tutorId, fb);
    }
    return map;
  }, [overview?.feedbacks]);
  const users = overview?.users ?? [];
  const realUsers = useMemo(() => users.filter((u) => !isDemoUser(u)), [users]);
  const demoUsersCount = overview?.summary.demoUsers ?? users.length - realUsers.length;
  const demoReportsCount =
    overview?.summary.demoReports ??
    users.filter((u) => isDemoUser(u)).reduce((sum, u) => sum + u.reportCount, 0);

  const withLogoCount = useMemo(
    () => realUsers.filter((u) => Boolean(u.logoPath)).length,
    [realUsers],
  );
  const stuckCount = useMemo(
    () => realUsers.filter((u) => !u.hasProfile || u.studentCount === 0).length,
    [realUsers],
  );
  const churnRiskCount = useMemo(
    () => realUsers.filter((u) => isChurnRiskUser(u)).length,
    [realUsers],
  );
  const followUpCount = useMemo(
    () => realUsers.filter((u) => isFollowUpCrmStatus(crmMap[u.id]?.status)).length,
    [realUsers, crmMap],
  );
  const todayPoint = overview?.dailyTrend?.at(-1);

  const visibleUsers = useMemo(() => {
    const pool = showDemo ? users : realUsers;
    const base = filterTumbuhUsers(pool, filter, new Date(), crmMap);
    const q = search.trim().toLowerCase();
    const searched = q
      ? base.filter((u) =>
          `${u.username} ${u.displayName} ${u.tutoringName} ${crmMap[u.id]?.note ?? ''}`
            .toLowerCase()
            .includes(q),
        )
      : base;

    return [...searched].sort((a, b) => {
      if (sortBy === 'reports') {
        return b.reportCount - a.reportCount || b.studentCount - a.studentCount;
      }
      if (sortBy === 'created') {
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
      }
      if (sortBy === 'name') {
        return (a.tutoringName || a.username).localeCompare(b.tutoringName || b.username);
      }
      const aMs = a.lastUsedAt ? Date.parse(a.lastUsedAt) : -1;
      const bMs = b.lastUsedAt ? Date.parse(b.lastUsedAt) : -1;
      return bMs - aMs || (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
    });
  }, [users, realUsers, showDemo, filter, crmMap, search, sortBy]);

  const displayedUsers = useMemo(
    () => visibleUsers.slice(0, userLimit),
    [visibleUsers, userLimit],
  );

  const filterButtons: Array<{
    id: TumbuhFilter;
    label: string;
    count?: number;
    tone?: 'danger' | 'warn';
  }> = [
    { id: 'all', label: 'Semua', count: overview?.summary.totalUsers },
    { id: '24h', label: 'Aktif 24 jam', count: overview?.summary.active24h },
    { id: '7d', label: 'Aktif 7 hari', count: overview?.summary.active7d },
    { id: 'reports', label: 'Punya laporan', count: overview?.summary.withReports },
    { id: 'logo', label: 'Punya logo', count: withLogoCount },
    {
      id: 'feedback',
      label: 'Isi feedback',
      count: overview?.summary.withFeedback ?? overview?.feedbackSummary?.submitted ?? 0,
    },
    { id: 'stuck', label: 'Macet onboarding', count: stuckCount },
    {
      id: 'churn',
      label: 'Berisiko churn',
      count: churnRiskCount,
      tone: churnRiskCount > 0 ? 'danger' : undefined,
    },
    {
      id: 'followup',
      label: 'Perlu follow-up',
      count: followUpCount,
      tone: followUpCount > 0 ? 'warn' : undefined,
    },
  ];

  const toggleRow = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      <div>
        <Link
          to="/platforms"
          className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink"
        >
          <ArrowLeft size={13} />
          Kembali ke Platform
        </Link>
      </div>

      <PageHeader
        title="Tumbuh"
        subtitle="Analitik onboarding, tren harian, feed aktivitas, logo bimbel, dan detail per akun — klik baris bimbel untuk melihat detail sesi & layanan."
        url={overview?.appUrl ?? 'https://tumbuh.hastadewa.my.id'}
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />

      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : query.isFetching && !overview ? (
        <div className="space-y-4">
          <KpiGridShimmer count={4} />
          <div className="card space-y-3 p-4">
            <Shimmer className="h-3.5 w-48" />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Shimmer key={i} className="h-[88px] rounded-xl" />
              ))}
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-12">
            <div className="card space-y-3 p-4 lg:col-span-7">
              <Shimmer className="h-3.5 w-32" />
              <Shimmer className="h-[150px] w-full rounded-xl" />
            </div>
            <div className="card space-y-3 p-4 lg:col-span-5">
              <Shimmer className="h-3.5 w-36" />
              <CardRowsShimmer rows={4} />
            </div>
          </div>
          <RowListShimmer rows={5} withAvatar />
        </div>
      ) : overview ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
            <KpiCard
              label="User aktif (24 jam)"
              value={overview.summary.active24h}
              hint={`dari ${overview.summary.totalUsers} akun real`}
            />
            <KpiCard
              label="User aktif (7 hari)"
              value={overview.summary.active7d}
              hint={`aktif 30 hari: ${overview.summary.active30d}`}
            />
            <KpiCard
              label="Total akun real"
              value={overview.summary.totalUsers}
              delta={
                todayPoint && todayPoint.newUsers > 0
                  ? `+${todayPoint.newUsers} hari ini`
                  : undefined
              }
              hint={`${overview.summary.withProfile} profil · ${withLogoCount} logo${demoUsersCount > 0 ? ` · ${demoUsersCount} demo dipisah` : ''}`}
            />
            <KpiCard
              label="Total laporan real"
              value={overview.summary.totalReports ?? 0}
              delta={
                todayPoint && todayPoint.reports > 0
                  ? `+${todayPoint.reports} hari ini`
                  : undefined
              }
              hint={`${overview.summary.totalStudents ?? 0} anak · ${overview.summary.totalPhotos ?? 0} foto${demoReportsCount > 0 ? ` · excl. ${demoReportsCount} demo` : ''}`}
            />
          </div>

          <OnboardingFunnel overview={overview} />

          <div className="grid gap-3 lg:grid-cols-12">
            <DailyTrendCard points={overview.dailyTrend ?? []} />
            <ActivityFeedCard events={overview.recentEvents ?? []} />
          </div>

          <FeedbackFunnelCard overview={overview} search={search} showDemo={showDemo} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {filterButtons.map((btn) => {
                const active = filter === btn.id;
                const inactiveClass =
                  btn.tone === 'danger'
                    ? 'border-err/35 bg-err/8 text-err hover:bg-err/12'
                    : btn.tone === 'warn'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15'
                      : 'border-line bg-surface text-muted hover:text-ink';
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      setFilter(btn.id);
                      setUserLimit(INITIAL_LIST_LIMIT);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                      active
                        ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                        : inactiveClass
                    }`}
                  >
                    <span>{btn.label}</span>
                    {btn.count !== undefined ? (
                      <span className="tabular-nums opacity-75">{btn.count}</span>
                    ) : null}
                  </button>
                );
              })}

              {demoUsersCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowDemo((v) => !v);
                    setUserLimit(INITIAL_LIST_LIMIT);
                  }}
                  className={`inline-flex items-center gap-1 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                    showDemo
                      ? 'border-amber-500/45 bg-amber-500/15 font-medium text-amber-700 dark:text-amber-300'
                      : 'border-line bg-surface text-muted hover:text-ink'
                  }`}
                >
                  <FlaskConical size={11} />
                  {showDemo ? 'Demo tampil' : 'Demo disembunyikan'}
                </button>
              ) : null}
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortKey);
                  setUserLimit(INITIAL_LIST_LIMIT);
                }}
                aria-label="Urutkan user"
                className="min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-accent/50 focus:outline-none sm:flex-none sm:py-1"
              >
                <option value="lastUsed">Urut: Terakhir dipakai</option>
                <option value="reports">Urut: Laporan terbanyak</option>
                <option value="created">Urut: Terbaru daftar</option>
                <option value="name">Urut: Nama A–Z</option>
              </select>

              <a
                href={overview.dashboardUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[12px] text-muted hover:text-ink sm:py-1"
              >
                Supabase
                <ArrowUpRight size={12} />
              </a>
            </div>
          </div>

          {visibleUsers.length === 0 ? (
            <EmptyState text="Belum ada user yang cocok dengan filter atau pencarian." />
          ) : (
            <>
              {/* Mobile Card Accordion (< md) — 100% pas lebar layar HP */}
              <div className="card divide-y divide-line overflow-hidden md:hidden">
                {displayedUsers.map((user) => {
                  const open = Boolean(expanded[user.id]);
                  const demo = isDemoUser(user);
                  const churnRisk = isChurnRiskUser(user);
                  const crmRecord = crmMap[user.id];
                  const crmBadge = crmStatusMeta(crmRecord?.status);
                  const subtitle = [user.displayName, user.tutoringName]
                    .filter(Boolean)
                    .join(' · ');
                  const meta = activityMeta(activityBucket(user.lastUsedAt));

                  return (
                    <div
                      key={user.id}
                      className={
                        demo
                          ? 'border-l-4 border-l-amber-500 bg-amber-500/[0.07] dark:bg-amber-400/[0.08]'
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        onClick={() => toggleRow(user.id)}
                        aria-expanded={open}
                        className={`w-full space-y-2 px-3.5 py-3 text-left transition-colors ${
                          demo
                            ? 'hover:bg-amber-500/[0.12] dark:hover:bg-amber-400/[0.13]'
                            : open
                              ? 'bg-surface2/40 hover:bg-surface2/60'
                              : 'hover:bg-surface2/60'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <ChevronDown
                            size={14}
                            className={`mt-2.5 shrink-0 text-muted transition-transform ${
                              open ? 'rotate-0' : '-rotate-90'
                            }`}
                          />
                          <BimbelLogo
                            logoPath={user.logoPath}
                            alt={user.tutoringName || user.username}
                            size={34}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="truncate font-mono text-[12.5px] font-medium text-ink">
                                  {user.username}
                                </span>
                                {demo ? <DemoBadge /> : null}
                                {churnRisk ? <ChurnRiskBadge /> : null}
                                {crmBadge ? (
                                  <span
                                    className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${crmBadge.className}`}
                                  >
                                    {crmBadge.label}
                                  </span>
                                ) : null}
                                {!user.hasProfile ? (
                                  <span className="rounded-full bg-track px-1.5 py-0.5 text-[10px] text-muted">
                                    belum profil
                                  </span>
                                ) : null}
                              </div>
                              <span
                                className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10.5px] ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            {subtitle ? (
                              <div className="mt-0.5 truncate text-[11.5px] text-muted">
                                {subtitle}
                              </div>
                            ) : null}
                            {crmRecord?.note ? (
                              <div className="mt-0.5 truncate text-[11px] italic text-ink/80">
                                “{crmRecord.note}”
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pl-6 text-[11.5px] tabular-nums text-muted">
                          <span>
                            <strong className="font-medium text-ink">{user.studentCount}</strong>{' '}
                            anak ·{' '}
                            <strong className="font-medium text-ink">{user.reportCount}</strong>{' '}
                            laporan · {user.photoCount ?? 0} foto
                          </span>
                          <span>
                            {user.lastUsedAt ? timeAgo(user.lastUsedAt) : 'belum dipakai'}
                          </span>
                        </div>

                        {demo ? (
                          <div className="pl-6 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                            Tidak dihitung di total laporan & analitik real
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                          <SetupBadges user={user} />
                          <span className="text-[10.5px] tabular-nums text-muted">
                            Daftar {formatDate(user.createdAt)}
                          </span>
                        </div>
                      </button>

                      {open ? (
                        <BimbelDetailPanel
                          user={user}
                          crmRecord={crmRecord}
                          feedback={feedbackByUserId.get(user.id)}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="card hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr>
                        {['Bimbel & User', 'Setup Fitur', 'Status', 'Terakhir dipakai', 'Aktivitas', 'Terdaftar'].map(
                          (heading) => (
                            <th
                              key={heading}
                              className="border-b border-line bg-surface2/40 px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted"
                            >
                              {heading}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {displayedUsers.map((user) => {
                        const open = Boolean(expanded[user.id]);
                        const demo = isDemoUser(user);
                        const churnRisk = isChurnRiskUser(user);
                        const crmRecord = crmMap[user.id];
                        const crmBadge = crmStatusMeta(crmRecord?.status);
                        const subtitle = [user.displayName, user.tutoringName]
                          .filter(Boolean)
                          .join(' · ');
                        const meta = activityMeta(activityBucket(user.lastUsedAt));

                        return (
                          <Fragment key={user.id}>
                            <tr
                              onClick={() => toggleRow(user.id)}
                              className={`cursor-pointer border-b border-line/60 transition-colors ${
                                demo
                                  ? 'border-l-4 border-l-amber-500 bg-amber-500/[0.07] hover:bg-amber-500/[0.12] dark:bg-amber-400/[0.08] dark:hover:bg-amber-400/[0.13]'
                                  : open
                                    ? 'bg-surface2/40 hover:bg-surface2/60'
                                    : 'hover:bg-surface2/60'
                              }`}
                            >
                              <td className="px-4 py-3">
                                <div className="flex min-w-[210px] items-center gap-2.5">
                                  <ChevronDown
                                    size={14}
                                    className={`shrink-0 text-muted transition-transform ${
                                      open ? 'rotate-0' : '-rotate-90'
                                    }`}
                                  />
                                  <BimbelLogo
                                    logoPath={user.logoPath}
                                    alt={user.tutoringName || user.username}
                                  />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono text-[12.5px] font-medium text-ink">
                                        {user.username}
                                      </span>
                                      {demo ? <DemoBadge /> : null}
                                      {churnRisk ? <ChurnRiskBadge /> : null}
                                      {crmBadge ? (
                                        <span
                                          className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${crmBadge.className}`}
                                        >
                                          {crmBadge.label}
                                        </span>
                                      ) : null}
                                      {!user.hasProfile ? (
                                        <span className="rounded-full bg-track px-1.5 py-0.5 text-[10px] text-muted">
                                          belum isi profil
                                        </span>
                                      ) : null}
                                    </div>
                                    {subtitle ? (
                                      <div className="mt-0.5 truncate text-[11.5px] text-muted">
                                        {subtitle}
                                      </div>
                                    ) : null}
                                    {crmRecord?.note ? (
                                      <div className="mt-0.5 max-w-[260px] truncate text-[11px] italic text-ink/80">
                                        “{crmRecord.note}”
                                      </div>
                                    ) : null}
                                  </div>
                                </div>
                              </td>

                              <td className="px-4 py-3">
                                <SetupBadges user={user} />
                              </td>

                              <td className="whitespace-nowrap px-4 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[11.5px] ${meta.className}`}
                                >
                                  {meta.label}
                                </span>
                              </td>

                              <td className="whitespace-nowrap px-4 py-3">
                                {user.lastUsedAt ? (
                                  <div title={formatDateTime(user.lastUsedAt)}>
                                    <div className="text-[12.5px] text-ink">
                                      {timeAgo(user.lastUsedAt)}
                                    </div>
                                    <div className="text-[11px] text-muted">
                                      {formatDateTime(user.lastUsedAt)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[12.5px] text-muted">belum pernah</span>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="text-[12.5px] tabular-nums text-ink">
                                  {user.studentCount} anak · {user.reportCount} laporan
                                </div>
                                <div className="text-[11px] tabular-nums text-muted">
                                  {user.journalCount ?? 0} jurnal · {user.photoCount ?? 0} foto
                                </div>
                                {demo ? (
                                  <div className="mt-0.5 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                                    Tidak dihitung di total laporan
                                  </div>
                                ) : null}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3 text-[12.5px] tabular-nums text-muted">
                                {formatDate(user.createdAt)}
                              </td>
                            </tr>

                            {open ? (
                              <tr className="border-b border-line">
                                <td colSpan={6} className="p-0">
                                  <BimbelDetailPanel
                                    user={user}
                                    crmRecord={crmRecord}
                                    feedback={feedbackByUserId.get(user.id)}
                                  />
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <ListPaginationFooter
                shown={displayedUsers.length}
                total={visibleUsers.length}
                noun="akun"
                onMore={() => setUserLimit((prev) => prev + LIST_STEP)}
                onViewAll={() => setUserLimit(visibleUsers.length)}
                onCollapse={() => setUserLimit(INITIAL_LIST_LIMIT)}
              />
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
