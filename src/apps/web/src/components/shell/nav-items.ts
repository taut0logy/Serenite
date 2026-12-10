import {
  BookHeartIcon,
  ClipboardCheckIcon,
  HouseIcon,
  InboxIcon,
  LifeBuoyIcon,
  MessageCircleHeartIcon,
  type LucideIcon,
  SettingsIcon,
  ShieldIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react';

type Label =
  | 'home'
  | 'assessment'
  | 'diary'
  | 'companion'
  | 'groups'
  | 'support'
  | 'queue'
  | 'manageGroups'
  | 'admin'
  | 'account';

export interface NavItem {
  href: string;
  label: Label;
  icon: LucideIcon;
  roles?: readonly string[];
}

export const MEMBER_ITEMS: readonly NavItem[] = [
  { href: '/home', label: 'home', icon: HouseIcon },
  { href: '/groups', label: 'groups', icon: UsersIcon },
  { href: '/assessment', label: 'assessment', icon: ClipboardCheckIcon },
  { href: '/diary', label: 'diary', icon: BookHeartIcon },
  { href: '/companion', label: 'companion', icon: MessageCircleHeartIcon },
  { href: '/support', label: 'support', icon: LifeBuoyIcon },
];

export const STAFF_ITEMS: readonly NavItem[] = [
  { href: '/support/queue', label: 'queue', icon: InboxIcon, roles: ['responder', 'admin'] },
  {
    href: '/groups/manage',
    label: 'manageGroups',
    icon: UsersRoundIcon,
    roles: ['admin', 'facilitator'],
  },
  { href: '/admin', label: 'admin', icon: ShieldIcon, roles: ['admin'] },
];

export const ACCOUNT_ITEM: NavItem = { href: '/account', label: 'account', icon: SettingsIcon };

const ownPrefix = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export function isCurrent(pathname: string, href: string, all: readonly NavItem[]) {
  if (!ownPrefix(pathname, href)) return false;
  return !all.some((o) => o.href.length > href.length && ownPrefix(pathname, o.href));
}

export const APP_PREFIXES = [...MEMBER_ITEMS, ...STAFF_ITEMS, ACCOUNT_ITEM].map((i) => i.href);
export const isAppPath = (pathname: string) =>
  [...APP_PREFIXES, '/notifications'].some((p) => ownPrefix(pathname, p));
