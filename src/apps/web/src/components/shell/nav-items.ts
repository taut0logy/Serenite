interface NavItem {
  href: string;
  label: 'home' | 'assessment' | 'support' | 'queue';
  roles?: readonly string[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'home' },
  { href: '/assessment', label: 'assessment' },
  { href: '/groups/manage', label: 'manageGroups', staff: true },
] as const;
