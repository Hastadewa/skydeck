export type DeploymentState =
  | 'READY'
  | 'ERROR'
  | 'BUILDING'
  | 'QUEUED'
  | 'CANCELED'
  | 'INITIALIZING';

export interface VercelProjectRow {
  id: string;
  name: string;
  framework: string | null;
  latestDeployment: { state: DeploymentState; createdAt: string } | null;
  domains: string[];
  dashboardUrl: string;
}

export interface SupabaseProjectRow {
  id: string;
  name: string;
  region: string;
  status: string;
  createdAt: string;
  dashboardUrl: string;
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

export type ApiResponse<T> =
  | { ok: true; data: T; fetchedAt: string }
  | { ok: false; error: { code: string; message: string } };
