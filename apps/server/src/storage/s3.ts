import { createHash, createHmac } from 'node:crypto';
import type { StorageBreakdownItem, StorageObjectSample } from '@skydeck/shared';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

export function signS3GetHeaders({
  url,
  accessKeyId,
  secretAccessKey,
  region = 'auto',
  now = new Date(),
}: {
  url: URL;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  now?: Date;
}): Record<string, string> {
  const { amzDate, dateStamp } = formatAmzDate(now);
  const host = url.host;

  const canonicalUri = url.pathname
    .split('/')
    .map((segment) => encodeRfc3986(decodeURIComponent(segment)))
    .join('/');

  const queryPairs: Array<[string, string]> = [];
  url.searchParams.forEach((value, key) => {
    queryPairs.push([encodeRfc3986(key), encodeRfc3986(value)]);
  });
  queryPairs.sort(([aKey, aVal], [bKey, bVal]) =>
    aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey),
  );
  const canonicalQuery = queryPairs.map(([k, v]) => `${k}=${v}`).join('&');

  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${EMPTY_SHA256}\n` +
    `x-amz-date:${amzDate}\n`;

  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    EMPTY_SHA256,
  ].join('\n');

  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmac(kSigning, stringToSign).toString('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    authorization,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': EMPTY_SHA256,
  };
}

export interface ParsedS3ListPage {
  objects: StorageObjectSample[];
  isTruncated: boolean;
  nextContinuationToken: string | null;
}

export interface S3BucketEntry {
  name: string;
  createdAt: string | null;
}

export function parseListBucketsXml(xml: string): S3BucketEntry[] {
  const buckets: S3BucketEntry[] = [];
  const bucketRegex = /<Bucket>([\s\S]*?)<\/Bucket>/g;
  let match: RegExpExecArray | null;

  while ((match = bucketRegex.exec(xml)) !== null) {
    const block = match[1] ?? '';
    const nameMatch = /<Name>([\s\S]*?)<\/Name>/.exec(block);
    const createdMatch = /<CreationDate>([\s\S]*?)<\/CreationDate>/.exec(block);
    const name = nameMatch ? decodeXml(nameMatch[1] ?? '').trim() : '';
    if (!name) continue;
    buckets.push({
      name,
      createdAt: createdMatch ? decodeXml(createdMatch[1] ?? '').trim() : null,
    });
  }

  return buckets;
}

export async function listS3Buckets({
  endpoint,
  accessKeyId,
  secretAccessKey,
  region = 'auto',
  fetchFn = fetch,
  timeoutMs = 10_000,
}: {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): Promise<S3BucketEntry[]> {
  const base = endpoint.replace(/\/+$/, '');
  const url = new URL(`${base}/`);
  const headers = signS3GetHeaders({ url, accessKeyId, secretAccessKey, region });
  const response = await fetchFn(url.toString(), {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Kredensial S3/R2 tidak memiliki izin ListBuckets (403)');
  }
  if (!response.ok) {
    throw new Error(`Endpoint S3 ListBuckets menjawab HTTP ${response.status}`);
  }

  const xml = await response.text();
  return parseListBucketsXml(xml);
}

export function parseListObjectsV2Xml(xml: string): ParsedS3ListPage {
  const objects: StorageObjectSample[] = [];
  const contentsRegex = /<Contents>([\s\S]*?)<\/Contents>/g;
  let match: RegExpExecArray | null;

  while ((match = contentsRegex.exec(xml)) !== null) {
    const block = match[1] ?? '';
    const keyMatch = /<Key>([\s\S]*?)<\/Key>/.exec(block);
    const sizeMatch = /<Size>(\d+)<\/Size>/.exec(block);
    const modMatch = /<LastModified>([\s\S]*?)<\/LastModified>/.exec(block);
    if (!keyMatch) continue;

    objects.push({
      key: decodeXml(keyMatch[1] ?? ''),
      sizeBytes: sizeMatch ? Number(sizeMatch[1]) : 0,
      lastModified: modMatch ? decodeXml(modMatch[1] ?? '').trim() : null,
    });
  }

  const truncatedMatch = /<IsTruncated>(true|false)<\/IsTruncated>/i.exec(xml);
  const nextTokenMatch = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml);

  return {
    objects,
    isTruncated: truncatedMatch?.[1]?.toLowerCase() === 'true',
    nextContinuationToken: nextTokenMatch ? decodeXml(nextTokenMatch[1] ?? '').trim() : null,
  };
}

export function summarizeStorageObjects(objects: StorageObjectSample[]): {
  objectCount: number;
  totalBytes: number;
  lastUploadAt: string | null;
  byExtension: StorageBreakdownItem[];
  byPrefix: StorageBreakdownItem[];
  recentObjects: StorageObjectSample[];
  largestObjects: StorageObjectSample[];
} {
  let totalBytes = 0;
  let lastUploadAt: string | null = null;
  let lastMs = -Infinity;

  const extMap = new Map<string, { count: number; bytes: number }>();
  const prefixMap = new Map<string, { count: number; bytes: number }>();

  for (const obj of objects) {
    totalBytes += obj.sizeBytes;

    if (obj.lastModified) {
      const ms = Date.parse(obj.lastModified);
      if (Number.isFinite(ms) && ms > lastMs) {
        lastMs = ms;
        lastUploadAt = new Date(ms).toISOString();
      }
    }

    const base = obj.key.split('/').pop() ?? obj.key;
    const dot = base.lastIndexOf('.');
    const ext = dot > 0 && dot < base.length - 1 ? base.slice(dot).toLowerCase() : '(tanpa ekstensi)';
    const extEntry = extMap.get(ext) ?? { count: 0, bytes: 0 };
    extEntry.count += 1;
    extEntry.bytes += obj.sizeBytes;
    extMap.set(ext, extEntry);

    const slash = obj.key.indexOf('/');
    const prefix = slash > 0 ? `${obj.key.slice(0, slash)}/` : '(root)';
    const prefEntry = prefixMap.get(prefix) ?? { count: 0, bytes: 0 };
    prefEntry.count += 1;
    prefEntry.bytes += obj.sizeBytes;
    prefixMap.set(prefix, prefEntry);
  }

  const byExtension = [...extMap.entries()]
    .map(([label, stat]) => ({ label, ...stat }))
    .sort((a, b) => b.bytes - a.bytes || b.count - a.count)
    .slice(0, 8);

  const byPrefix = [...prefixMap.entries()]
    .map(([label, stat]) => ({ label, ...stat }))
    .sort((a, b) => b.bytes - a.bytes || b.count - a.count)
    .slice(0, 8);

  const recentObjects = [...objects]
    .sort((a, b) => {
      const aMs = a.lastModified ? Date.parse(a.lastModified) : -1;
      const bMs = b.lastModified ? Date.parse(b.lastModified) : -1;
      return bMs - aMs;
    })
    .slice(0, 10);

  const largestObjects = [...objects]
    .sort((a, b) => b.sizeBytes - a.sizeBytes)
    .slice(0, 10);

  return {
    objectCount: objects.length,
    totalBytes,
    lastUploadAt,
    byExtension,
    byPrefix,
    recentObjects,
    largestObjects,
  };
}

export async function inspectS3Bucket({
  endpoint,
  bucket,
  accessKeyId,
  secretAccessKey,
  region = 'auto',
  maxPages = 5,
  fetchFn = fetch,
  timeoutMs = 10_000,
}: {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  maxPages?: number;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): Promise<ReturnType<typeof summarizeStorageObjects> & { truncated: boolean }> {
  const allObjects: StorageObjectSample[] = [];
  let token: string | null = null;
  let truncated = false;

  const base = endpoint.replace(/\/+$/, '');

  for (let page = 0; page < maxPages; page += 1) {
    const url = new URL(`${base}/${encodeURIComponent(bucket)}`);
    url.searchParams.set('list-type', '2');
    url.searchParams.set('max-keys', '1000');
    if (token) url.searchParams.set('continuation-token', token);

    const headers = signS3GetHeaders({ url, accessKeyId, secretAccessKey, region });
    const response = await fetchFn(url.toString(), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status === 401 || response.status === 403) {
      throw new Error('Kredensial S3/R2 ditolak (403)');
    }
    if (response.status === 404) {
      throw new Error(`Bucket "${bucket}" tidak ditemukan (404)`);
    }
    if (!response.ok) {
      throw new Error(`Endpoint S3 menjawab HTTP ${response.status}`);
    }

    const xml = await response.text();
    const parsed = parseListObjectsV2Xml(xml);
    allObjects.push(...parsed.objects);

    if (!parsed.isTruncated || !parsed.nextContinuationToken) {
      truncated = false;
      break;
    }

    token = parsed.nextContinuationToken;
    truncated = true;
  }

  return {
    ...summarizeStorageObjects(allObjects),
    truncated,
  };
}
