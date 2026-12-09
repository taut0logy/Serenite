interface NavItem {
  href: string;
  label:
    | 'home'
    | 'assessment'
    | 'diary'
    | 'companion'
    | 'groups'
    | 'support'
    | 'queue'
    | 'manageGroups'
    | 'riskRules';
  roles?: readonly string[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'home' },
  { href: '/assessment', label: 'assessment' },
  { href: '/diary', label: 'diary' },
  { href: '/companion', label: 'companion' },
  { href: '/groups', label: 'groups' },
  { href: '/support', label: 'support' },
  { href: '/support/queue', label: 'queue', roles: ['responder', 'admin'] },
  { href: '/groups/manage', label: 'manageGroups', roles: ['admin', 'facilitator'] },
  { href: '/admin/risk-rules', label: 'riskRules', roles: ['admin'] },
];
