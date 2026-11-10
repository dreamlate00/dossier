import { Bot, BriefcaseBusiness, FileText, Gauge, House, Inbox, Rocket, Search, Settings, UserRound, type LucideIcon } from "lucide-react";

// The app's sections, shared by the sidebar and the page bar so they always agree.

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Whether the item is the current section; defaults to its own path and below. */
  isActive?: (pathname: string) => boolean;
};

const within = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

/** The sections in groups; the last group sits at the bottom. */
export const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ href: "/", label: "总览", icon: House, isActive: (pathname) => pathname === "/" }] },
  {
    label: "个人",
    items: [
      { href: "/profile", label: "个人档案", icon: UserRound },
      { href: "/resume", label: "基础简历", icon: FileText },
    ],
  },
  {
    label: "求职",
    items: [
      { href: "/jobs", label: "找工作", icon: Search },
      { href: "/startups", label: "初创公司", icon: Rocket },
      { href: "/agent", label: "求职助手", icon: Bot },
      {
        href: "/applications",
        label: "申请",
        icon: BriefcaseBusiness,
        // A new application becomes one, so the flow belongs to Applications.
        isActive: (pathname) => within(pathname, "/applications") || within(pathname, "/new"),
      },
      { href: "/inbox", label: "收件箱", icon: Inbox },
    ],
  },
  {
    items: [
      // Tokens used per AI task (#290).
      { href: "/usage", label: "用量", icon: Gauge },
      { href: "/settings", label: "设置", icon: Settings },
    ],
  },
];

export const isCurrent = ({ href, isActive = (path) => within(path, href) }: NavItem, pathname: string) => isActive(pathname);

/** The section a path belongs to, for the page bar's title; undefined outside them all. */
export function currentSection(pathname: string): NavItem | undefined {
  return NAV.flatMap((group) => group.items).find((item) => isCurrent(item, pathname));
}
