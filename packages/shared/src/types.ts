export type DeploymentState =
  | 'READY'
  | 'ERROR'
  | 'BUILDING'
  | 'QUEUED'
  | 'CANCELED'
  | 'INITIALIZING';

export type AccountProvider = 'supabase' | 'vercel';

export interface ManagedAccount {
  id: string;
  provider: AccountProvider;
  label: string;
  teamId?: string;
  tokenHint: string;
  source: 'env' | 'file';
}

export interface VercelProjectRow {
  id: string;
  name: string;
  framework: string | null;
  latestDeployment: { state: DeploymentState; createdAt: string } | null;
  domains: string[];
  dashboardUrl: string;
  accountId?: string;
  accountLabel?: string;
}

export interface SupabaseProjectRow {
  id: string;
  name: string;
  region: string;
  status: string;
  createdAt: string;
  dashboardUrl: string;
  databaseVersion?: string | null;
  accountId?: string;
  accountLabel?: string;
}

export interface SupabaseServiceHealth {
  name: string;
  healthy: boolean;
  status: string;
  version: string | null;
}

export interface SupabaseTableStat {
  name: string;
  rowEstimate: number;
  totalBytes: number;
}

export interface SupabaseRecentUser {
  id: string;
  label: string;
  lastActiveAt: string | null;
  createdAt: string;
}

export interface SupabaseTableActivity {
  tableName: string;
  columnName: string;
  rowCount: number;
  lastUpdatedAt: string | null;
}

export interface SupabaseProjectDetail {
  id: string;
  dashboardUrl: string;
  services: SupabaseServiceHealth[];
  disk: { usedBytes: number; sizeBytes: number; percent: number | null } | null;
  database: {
    sizeBytes: number;
    publicTableCount: number;
    tables: SupabaseTableStat[];
  } | null;
  storage: {
    bucketCount: number;
    totalBytes: number;
  } | null;
  auth: {
    totalUsers: number;
    active24h: number;
    active7d: number;
    lastUsedAt: string | null;
  } | null;
  requests24h: {
    total: number;
    rest: number;
    auth: number;
    storage: number;
    realtime: number;
  } | null;
  recentUsers?: SupabaseRecentUser[];
  appUserCount?: number | null;
  lastDataUpdateAt?: string | null;
  tableActivity?: SupabaseTableActivity[];
}

export type DomainHealthState = 'active' | 'inactive_dns' | 'http_error' | 'unreachable';

export interface DomainHealthCheck {
  host: string;
  state: DomainHealthState;
  statusCode: number | null;
  latencyMs: number | null;
  message: string;
  checkedAt: string;
}

export interface DnsRecordRow {
  id: string;
  zoneName: string;
  type: string;
  name: string;
  content: string;
  proxied: boolean;
}

export interface CloudflareInventory {
  zones: { id: string; name: string; status: string; plan: string | null }[];
  records: DnsRecordRow[];
}

export interface DomainRow {
  domain: string;
  registrar: string | null;
  expiresAt: string | null;
  daysLeft: number | null;
  source: 'rdap' | 'whois' | 'manual';
  note?: string;
}

export interface DomainEntry {
  domain: string;
  registrar?: string;
  expiresAt?: string;
  note?: string;
}

export interface ServiceRow {
  name: string;
  status: string;
  restarts: number;
  memoryBytes: number;
  cpu: number;
  uptimeMs: number | null;
}

export interface SystemMetrics {
  sampledAt: string;
  hostname: string;
  platform: string;
  uptimeSeconds: number;
  cpu: {
    usagePercent: number | null;
    cores: number;
    load: [number, number, number] | null;
  };
  memory: { totalBytes: number; usedBytes: number };
  disk: { path: string; totalBytes: number; usedBytes: number } | null;
  pm2: { available: boolean; services: ServiceRow[]; error: string | null };
}

export type UsageUnit = 'bytes' | 'count' | 'hours';

export interface UsageMetric {
  key: string;
  label: string;
  used: number;
  limit: number | null;
  unit: UsageUnit;
  percent: number | null;
}

export interface UsageSeriesPoint {
  date: string;
  value: number;
}

export interface UsageSeries {
  key: string;
  label: string;
  unit: UsageUnit;
  points: UsageSeriesPoint[];
}

export interface UsageProjectRow {
  id: string;
  name: string;
  status: string;
  dashboardUrl: string;
  metrics: UsageMetric[];
}

export type UsageProviderName = 'vercel' | 'supabase';

export interface ProviderUsage {
  provider: UsageProviderName;
  accountId?: string;
  accountLabel?: string;
  plan: string | null;
  available: boolean;
  error: string | null;
  periodLabel: string;
  metrics: UsageMetric[];
  projects: UsageProjectRow[];
  series: UsageSeries[];
}

export interface UsageReport {
  providers: ProviderUsage[];
}

export type TumbuhFeedbackStatus = 'submitted' | 'snoozed' | 'dismissed';
export type TumbuhFeedbackMood = '' | 'great' | 'good' | 'needs_work';

export type TumbuhCrmStatus = 'none' | 'to_contact' | 'contacted' | 'power_user' | 'needs_help';

export interface TumbuhCrmRecord {
  userId: string;
  status: TumbuhCrmStatus;
  note: string;
  updatedAt: string;
}

export type TumbuhCrmMap = Record<string, TumbuhCrmRecord>;

export interface TumbuhFeedbackItem {
  tutorId: string;
  messageId: string;
  status: TumbuhFeedbackStatus;
  username: string;
  displayName: string;
  tutoringName: string;
  isDemo?: boolean;
  mood: TumbuhFeedbackMood;
  region: string;
  phone: string;
  threadsHandle: string;
  suggestion: string;
  dailyFriction: string;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TumbuhFeedbackSummary {
  totalResponses: number;
  submitted: number;
  snoozed: number;
  dismissed: number;
  withContact: number;
  moodGreat: number;
  moodGood: number;
  moodNeedsWork: number;
}

export interface TumbuhUserRow {
  id: string;
  username: string;
  displayName: string;
  tutoringName: string;
  isDemo?: boolean;
  logoPath?: string | null;
  hasSignature?: boolean;
  hasProfile: boolean;
  feedbackStatus?: TumbuhFeedbackStatus | null;
  feedbackMood?: TumbuhFeedbackMood | null;
  studentCount: number;
  reportCount: number;
  photoCount?: number;
  journalCount?: number;
  serviceCount?: number;
  teacherCount?: number;
  paidReportCount?: number;
  createdAt: string;
  lastSignInAt: string | null;
  lastReportAt: string | null;
  lastUsedAt: string | null;
}

export interface TumbuhDailyPoint {
  date: string;
  newUsers: number;
  reports: number;
}

export interface TumbuhActivityEvent {
  id: string;
  kind: 'report' | 'student' | 'signup' | 'feedback';
  username: string;
  tutoringName: string;
  detail: string;
  occurredAt: string;
}

export interface TumbuhPhotoSample {
  id: string;
  reportId: string;
  storagePath: string;
  caption: string;
  reportTopic: string;
  reportDate: string;
  createdAt: string;
}

export interface TumbuhReportSample {
  id: string;
  reportDate: string;
  topic: string;
  serviceName: string;
  serviceFormat: string;
  attendance: string;
  teacherName: string;
  sessionFee: number | null;
  photoCount: number;
  photos?: Array<{ id: string; storagePath: string; caption: string }>;
  createdAt: string;
}

export interface TumbuhUserDetail {
  userId: string;
  activeStudents: number;
  archivedStudents: number;
  totalPhotos: number;
  totalJournals: number;
  totalSessionFee: number;
  services: Array<{ name: string; format: string }>;
  teachers: string[];
  recentReports: TumbuhReportSample[];
  recentPhotos?: TumbuhPhotoSample[];
}

export interface TumbuhOverview {
  projectRef: string;
  dashboardUrl: string;
  appUrl: string;
  summary: {
    totalUsers: number;
    withProfile: number;
    withReports: number;
    withLogo?: number;
    withSignature?: number;
    withStudents?: number;
    withPricing?: number;
    withFeedback?: number;
    totalStudents?: number;
    totalReports?: number;
    totalPhotos?: number;
    totalJournals?: number;
    demoUsers?: number;
    demoReports?: number;
    active24h: number;
    active7d: number;
    active30d: number;
    lastUsedAt: string | null;
  };
  dailyTrend?: TumbuhDailyPoint[];
  recentEvents?: TumbuhActivityEvent[];
  feedbackSummary?: TumbuhFeedbackSummary;
  feedbacks?: TumbuhFeedbackItem[];
  users: TumbuhUserRow[];
}

export interface MonitorTarget {
  id: string;
  name: string;
  url: string;
}

export interface MonitorStatus extends MonitorTarget {
  ok: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  error: string | null;
  checkedAt: string;
}

export interface EnvEntryItem {
  key: string;
  label: string;
  group: 'tokens' | 'cache' | 'platform';
  secret: boolean;
  configured: boolean;
  value: string;
  description: string;
}

export interface EnvOverview {
  envFile: string;
  entries: EnvEntryItem[];
  accounts: ManagedAccount[];
}

export interface CustomPlatformEntry {
  id: string;
  name: string;
  url?: string;
  domains: string[];
  keywords: string[];
  status: 'active' | 'inactive';
  note?: string;
  vercelProjectId?: string;
  supabaseProjectId?: string;
}

export type StorageProviderKind = 'cloudflare_r2' | 's3_bucket' | 'supabase_storage';

export interface StorageObjectSample {
  key: string;
  sizeBytes: number;
  lastModified: string | null;
  contentType?: string | null;
}

export interface StorageBreakdownItem {
  label: string;
  count: number;
  bytes: number;
}

export interface StorageBucketDetail {
  id: string;
  provider: StorageProviderKind;
  name: string;
  accountLabel: string;
  location: string | null;
  isPublic: boolean | null;
  objectCount: number;
  totalBytes: number;
  quotaBytes: number | null;
  percent: number | null;
  fileSizeLimitBytes?: number | null;
  allowedMimeTypes?: string[] | null;
  createdAt: string | null;
  lastUploadAt: string | null;
  truncated?: boolean;
  customConfigId?: string;
  dashboardUrl: string | null;
  error?: string | null;
  byExtension: StorageBreakdownItem[];
  byPrefix: StorageBreakdownItem[];
  recentObjects: StorageObjectSample[];
  largestObjects?: StorageObjectSample[];
}

export interface StorageSourceStatus {
  source: StorageProviderKind;
  label: string;
  available: boolean;
  error: string | null;
  bucketCount: number;
}

export interface StorageOverview {
  summary: {
    totalBuckets: number;
    totalObjects: number;
    totalBytes: number;
  };
  sources: StorageSourceStatus[];
  buckets: StorageBucketDetail[];
}

export type ThreadsLeadStatus =
  | 'new'
  | 'replied'
  | 'dm_sent'
  | 'interested'
  | 'converted'
  | 'skipped';

export type ThreadsLeadAngle =
  | 'report_pdf'
  | 'invoice_recap'
  | 'new_bimbel'
  | 'paud_indicator'
  | 'follow_up';

export type ThreadsKeywordIntent = 'high_intent' | 'pain_point' | 'audience';

export interface ThreadsLeadKeyword {
  id: string;
  query: string;
  intent: ThreadsKeywordIntent;
  note?: string;
  lastCheckedAt?: string;
}

export interface ThreadsLeadScript {
  angle: ThreadsLeadAngle;
  label: string;
  replyTemplate: string;
  dmTemplate: string;
  followUpTemplate: string;
}

export interface ThreadsPostIdea {
  id: string;
  title: string;
  hook: string;
  body: string;
}

export interface ThreadsLead {
  id: string;
  username: string;
  displayName?: string;
  profileUrl: string;
  postUrl?: string;
  postExcerpt: string;
  sourceKeyword?: string;
  angle: ThreadsLeadAngle;
  status: ThreadsLeadStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
  lastContactedAt?: string;
  nextFollowUpAt?: string;
}

export interface ThreadsLeadsState {
  dailyTarget: number;
  keywords: ThreadsLeadKeyword[];
  leads: ThreadsLead[];
  scripts: ThreadsLeadScript[];
  postIdeas: ThreadsPostIdea[];
  updatedAt: string;
}

export interface ThreadsConnectionStatus {
  connected: boolean;
  userId?: string;
  username?: string;
  name?: string;
  profilePictureUrl?: string;
  expiresAt?: string;
  connectedAt?: string;
}

export interface ThreadsOwnPost {
  id: string;
  text: string;
  timestamp: string;
  permalink: string;
  mediaType?: string;
}

export interface ThreadsPostReply {
  id: string;
  text: string;
  username: string;
  timestamp: string;
  permalink?: string;
  hideStatus?: string;
}

export type TrafficDeviceKind = 'mobile' | 'tablet' | 'desktop';

export interface TrafficRankedItem {
  label: string;
  count: number;
}

export interface TrafficDailyPoint {
  date: string;
  pageviews: number;
  uniqueVisitors: number;
  ctaClicks: number;
  paths: Record<string, number>;
  referrers: Record<string, number>;
  devices: Record<TrafficDeviceKind, number>;
  countries: Record<string, number>;
  events: Record<string, number>;
  updatedAt: string | null;
}

export interface TrafficOverview {
  site: string;
  days: number;
  totals: {
    pageviews: number;
    uniqueVisitors: number;
    ctaClicks: number;
    todayPageviews: number;
    todayVisitors: number;
  };
  topPaths: TrafficRankedItem[];
  topReferrers: TrafficRankedItem[];
  devices: Record<TrafficDeviceKind, number>;
  countries: TrafficRankedItem[];
  events: TrafficRankedItem[];
  daily: TrafficDailyPoint[];
  lastUpdatedAt: string | null;
}

export interface GscQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscPageRow {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscDailyPoint {
  date: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscOverview {
  configured: boolean;
  siteUrl: string;
  days: number;
  totals: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  };
  topQueries: GscQueryRow[];
  topPages: GscPageRow[];
  daily: GscDailyPoint[];
  error?: string | null;
}

export type SeoCheckStatus = 'ok' | 'warn' | 'error';

export interface SeoCheckItem {
  id: string;
  label: string;
  status: SeoCheckStatus;
  detail: string;
  url?: string;
}

export interface SeoHealthOverview {
  domain: string;
  checkedAt: string;
  gscVerificationFound: boolean;
  sitemapUrls: string[];
  checks: SeoCheckItem[];
}

export type ApiResponse<T> =
  | { ok: true; data: T; fetchedAt: string }
  | { ok: false; error: { code: string; message: string } };
