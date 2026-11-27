import { describe, expect, it } from 'vitest';
import { partitionVercelDomains } from './vercel.js';

describe('partitionVercelDomains', () => {
  it('memprioritaskan custom domain non-www dan memisahkan alias preview vercel.app', () => {
    const result = partitionVercelDomains([
      'www.farmasyn.com',
      'farmasyn.vercel.app',
      'farmasyn-hastadewa-s-projects.vercel.app',
      'farmasyn-git-master-hastadewa-s-projects.vercel.app',
      'farmasyn.com',
    ]);

    expect(result.primary).toBe('farmasyn.com');
    expect(result.custom).toEqual(['farmasyn.com', 'www.farmasyn.com']);
    expect(result.vercelPrimary).toEqual(['farmasyn.vercel.app']);
    expect(result.vercelPreview).toEqual([
      'farmasyn-hastadewa-s-projects.vercel.app',
      'farmasyn-git-master-hastadewa-s-projects.vercel.app',
    ]);
  });

  it('fallback ke alias vercel.app utama bila tidak ada custom domain', () => {
    const result = partitionVercelDomains([
      'educare-hastadewa-s-projects.vercel.app',
      'happyeducare.vercel.app',
    ]);

    expect(result.primary).toBe('happyeducare.vercel.app');
    expect(result.custom).toEqual([]);
    expect(result.vercelPrimary).toEqual(['happyeducare.vercel.app']);
  });
});
