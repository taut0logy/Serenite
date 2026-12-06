interface NavItem {
  href: string;
  label: 'home' | 'assessment' | 'support' | 'queue' | 'manageGroups';
  roles?: readonly string[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'home' },
  { href: '/assessment', label: 'assessment' },
  { href: '/support', label: 'support' },
  { href: '/support/queue', label: 'queue', roles: ['responder', 'admin'] },
  { href: '/groups/manage', label: 'manageGroups', roles: ['admin', 'facilitator'] },
];
