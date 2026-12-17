import { Bot, Hand, Library, Waypoints, type LucideIcon } from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Fase do roadmap em que a tela ganha dados reais (docs/API.md). */
  soon?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/agentes", label: "Agentes", icon: Bot },
  { to: "/runs", label: "Runs", icon: Waypoints },
  { to: "/aprovacoes", label: "Aprovações", icon: Hand, soon: true },
  { to: "/conhecimento", label: "Conhecimento", icon: Library, soon: true },
];

export function sectionFor(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
}
