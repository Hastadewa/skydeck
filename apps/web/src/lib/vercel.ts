export interface PartitionedVercelDomains {
  primary: string | null;
  custom: string[];
  vercelPrimary: string[];
  vercelPreview: string[];
}

function isVercelApp(domain: string): boolean {
  return domain.toLowerCase().endsWith('.vercel.app');
}

function isPreviewAlias(domain: string): boolean {
  const lower = domain.toLowerCase();
  return lower.includes('-git-') || lower.endsWith('-projects.vercel.app');
}

export function partitionVercelDomains(domains: string[]): PartitionedVercelDomains {
  const unique = [...new Set(domains.map((d) => d.trim()).filter(Boolean))];
  const custom: string[] = [];
  const vercelPrimary: string[] = [];
  const vercelPreview: string[] = [];

  for (const domain of unique) {
    if (!isVercelApp(domain)) {
      custom.push(domain);
    } else if (isPreviewAlias(domain)) {
      vercelPreview.push(domain);
    } else {
      vercelPrimary.push(domain);
    }
  }

  // Utamakan apex domain daripada versi www. (mis. farmasyn.com sebelum www.farmasyn.com)
  custom.sort((a, b) => {
    const aWww = a.toLowerCase().startsWith('www.') ? 1 : 0;
    const bWww = b.toLowerCase().startsWith('www.') ? 1 : 0;
    if (aWww !== bWww) return aWww - bWww;
    return a.length - b.length;
  });

  const primary = custom[0] ?? vercelPrimary[0] ?? vercelPreview[0] ?? null;

  return { primary, custom, vercelPrimary, vercelPreview };
}
