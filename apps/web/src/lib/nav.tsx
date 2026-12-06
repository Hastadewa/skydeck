import {
  BarChart3,
  Gauge,
  Globe,
  HardDrive,
  Layers,
  LayoutDashboard,
  Radar,
  Server,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export type SectionPath =
  | '/dashboard'
  | '/platforms'
  | '/leads'
  | '/traffic'
  | '/domains'
  | '/storage'
  | '/server'
  | '/kuota'
  | '/settings';

export interface NavItem {
  to: SectionPath;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/platforms', label: 'Platform', icon: Layers },
  { to: '/leads', label: 'Leads', icon: Radar },
  { to: '/traffic', label: 'Traffic', icon: BarChart3 },
  { to: '/domains', label: 'Domain', icon: Globe },
  { to: '/storage', label: 'Storage', icon: HardDrive },
  { to: '/server', label: 'Server', icon: Server },
  { to: '/kuota', label: 'Kuota', icon: Gauge },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
];

export function sectionLabel(pathname: string): string {
  if (pathname.startsWith('/platform/tumbuh')) return 'Platform / Tumbuh';
  if (pathname.startsWith('/env')) return 'Pengaturan';
  const match = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return match?.label ?? 'Dashboard';
}
