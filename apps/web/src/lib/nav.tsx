import {
  Gauge,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  LayoutDashboard,
  Server,
  type LucideIcon,
} from 'lucide-react';

export type SectionPath =
  | '/dashboard'
  | '/platforms'
  | '/domains'
  | '/storage'
  | '/server'
  | '/kuota'
  | '/env';

export interface NavItem {
  to: SectionPath;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/platforms', label: 'Platform', icon: Layers },
  { to: '/domains', label: 'Domain', icon: Globe },
  { to: '/storage', label: 'Storage', icon: HardDrive },
  { to: '/server', label: 'Server', icon: Server },
  { to: '/kuota', label: 'Kuota', icon: Gauge },
  { to: '/env', label: 'Env', icon: KeyRound },
];

export function sectionLabel(pathname: string): string {
  if (pathname.startsWith('/platform/tumbuh')) return 'Platform / Tumbuh';
  const match = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return match?.label ?? 'Dashboard';
}
