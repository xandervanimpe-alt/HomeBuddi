import type { IconName } from "../ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

// Single source of truth for the main navigation. Add new household modules here.
export const navItems: readonly NavItem[] = [
  { href: "/vandaag", label: "Vandaag", icon: "today" },
  { href: "/ruimtes", label: "Ruimtes", icon: "rooms" },
  { href: "/planning", label: "Planning", icon: "planning" },
  { href: "/benodigdheden", label: "Materiaal", icon: "supplies" },
  { href: "/historiek", label: "Historiek", icon: "history" },
  { href: "/instellingen", label: "Instellingen", icon: "settings" },
];
