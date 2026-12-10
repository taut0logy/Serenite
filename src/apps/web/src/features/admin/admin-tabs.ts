export const ADMIN_TABS = [
  { href: '/admin', label: 'overview' },
  { href: '/admin/users', label: 'users' },
  { href: '/admin/audit', label: 'audit' },
  { href: '/admin/safety', label: 'safety' },
  { href: '/admin/crisis', label: 'crisis' },
  { href: '/admin/announcements', label: 'announcements' },
  { href: '/admin/failed-events', label: 'failedEvents' },
  { href: '/admin/risk-rules', label: 'riskRules' },
] as const;

export type AdminTabLabel = (typeof ADMIN_TABS)[number]['label'];

export const isActiveTab = (href: string, pathname: string) =>
  href === '/admin' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
