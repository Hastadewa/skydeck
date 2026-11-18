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

export type ApiResponse<T> =
  | { ok: true; data: T; fetchedAt: string }
  | { ok: false; error: { code: string; message: string } };
