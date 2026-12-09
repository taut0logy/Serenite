interface NavItem {
  href: string;
  label: 'home' | 'assessment' | 'diary' | 'groups' | 'support' | 'queue' | 'manageGroups';
  roles?: readonly string[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'home' },
  { href: '/assessment', label: 'assessment' },
  { href: '/diary', label: 'diary' },
  { href: '/groups', label: 'groups' },
  { href: '/support', label: 'support' },
  { href: '/support/queue', label: 'queue', roles: ['responder', 'admin'] },
  { href: '/groups/manage', label: 'manageGroups', roles: ['admin', 'facilitator'] },
];
