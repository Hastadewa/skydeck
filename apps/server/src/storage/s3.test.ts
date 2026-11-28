import { describe, expect, it } from 'vitest';
import {
  inspectS3Bucket,
  listS3Buckets,
  parseListBucketsXml,
  parseListObjectsV2Xml,
  signS3GetHeaders,
  summarizeStorageObjects,
} from './s3.js';

const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Name>tumbuh</Name>
  <IsTruncated>false</IsTruncated>
  <Contents>
    <Key>user-1/rep-1/foto1.webp</Key>
    <LastModified>2026-11-26T08:00:00.000Z</LastModified>
    <Size>120000</Size>
  </Contents>
  <Contents>
    <Key>user-1/rep-1/foto2.webp</Key>
    <LastModified>2026-11-27T01:30:00.000Z</LastModified>
    <Size>80000</Size>
  </Contents>
  <Contents>
    <Key>user-2/ttd.png</Key>
    <LastModified>2026-11-25T10:00:00.000Z</LastModified>
    <Size>15000</Size>
  </Contents>
</ListBucketResult>`;

describe('storage/s3', () => {
  it('menghasilkan header AWS4-HMAC-SHA256 yang valid', () => {
    const headers = signS3GetHeaders({
      url: new URL('https://acc123.r2.cloudflarestorage.com/tumbuh?list-type=2&max-keys=1000'),
      accessKeyId: 'AKIAEXAMPLE',
      secretAccessKey: 'SECRETEXAMPLE',
      region: 'auto',
      now: new Date('2026-11-27T02:00:00.000Z'),
    });

    expect(headers['x-amz-date']).toBe('20261127T020000Z');
    expect(headers.authorization).toContain('AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/20261127/auto/s3/aws4_request');
    expect(headers.authorization).toContain('SignedHeaders=host;x-amz-content-sha256;x-amz-date');
  });

  it('mem-parse ListObjectsV2 XML dan menghitung breakdown ekstensi & prefix', () => {
    const parsed = parseListObjectsV2Xml(sampleXml);
    expect(parsed.isTruncated).toBe(false);
    expect(parsed.objects).toHaveLength(3);

    const summary = summarizeStorageObjects(parsed.objects);
    expect(summary.objectCount).toBe(3);
    expect(summary.totalBytes).toBe(215000);
    expect(summary.lastUploadAt).toBe('2026-11-27T01:30:00.000Z');
    expect(summary.byExtension[0]).toEqual({ label: '.webp', count: 2, bytes: 200000 });
    expect(summary.byPrefix[0]).toEqual({ label: 'user-1/', count: 2, bytes: 200000 });
    expect(summary.recentObjects[0]?.key).toBe('user-1/rep-1/foto2.webp');
    expect(summary.largestObjects[0]?.key).toBe('user-1/rep-1/foto1.webp');
  });

  it('mem-parse ListBuckets XML dan mendukung auto-discover semua bucket', async () => {
    const listBucketsXml = `<?xml version="1.0" encoding="UTF-8"?>
<ListAllMyBucketsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Buckets>
    <Bucket><Name>bengkel</Name><CreationDate>2025-09-01T00:00:00.000Z</CreationDate></Bucket>
    <Bucket><Name>tumbuh</Name><CreationDate>2026-11-19T00:00:00.000Z</CreationDate></Bucket>
  </Buckets>
</ListAllMyBucketsResult>`;

    expect(parseListBucketsXml(listBucketsXml)).toEqual([
      { name: 'bengkel', createdAt: '2025-09-01T00:00:00.000Z' },
      { name: 'tumbuh', createdAt: '2026-11-19T00:00:00.000Z' },
    ]);

    const discovered = await listS3Buckets({
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
      accessKeyId: 'AKIA',
      secretAccessKey: 'SECRET',
      fetchFn: async () => new Response(listBucketsXml, { status: 200 }),
    });
    expect(discovered.map((b) => b.name)).toEqual(['bengkel', 'tumbuh']);
  });

  it('melist objek bucket lewat inspectS3Bucket', async () => {
    const res = await inspectS3Bucket({
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
      bucket: 'tumbuh',
      accessKeyId: 'AKIA',
      secretAccessKey: 'SECRET',
      fetchFn: async () => new Response(sampleXml, { status: 200 }),
    });

    expect(res.objectCount).toBe(3);
    expect(res.truncated).toBe(false);
  });
});
