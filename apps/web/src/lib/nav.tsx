import {
  Cloud,
  Database,
  Globe,
  LayoutDashboard,
  Triangle,
  type LucideIcon,
} from 'lucide-react';

export type SectionPath = '/dashboard' | '/vercel' | '/supabase' | '/cloudflare' | '/domains';

export interface NavItem {
  to: SectionPath;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vercel', label: 'Vercel', icon: Triangle },
  { to: '/supabase', label: 'Supabase', icon: Database },
  { to: '/cloudflare', label: 'Cloudflare', icon: Cloud },
  { to: '/domains', label: 'Domain', icon: Globe },
];

export function sectionLabel(pathname: string): string {
  const match = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return match?.label ?? 'Dashboard';
}
