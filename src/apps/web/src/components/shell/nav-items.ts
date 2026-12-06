interface NavItem {
  href: string;
  label: 'home' | 'assessment' | 'support' | 'queue' | 'manageGroups';
  roles?: readonly string[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'home' },
  { href: '/assessment', label: 'assessment' },
  { href: '/groups', label: 'groups' },
] as const;
