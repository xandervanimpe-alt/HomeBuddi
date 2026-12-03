"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "../ui/icons";
import { navItems } from "./nav-items";

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Bottom navigation on phones, sidebar on tablet and desktop (both rendered, CSS picks one). */
export function AppNavigation() {
  const pathname = usePathname();

  return (
    <>
      <nav className="app-sidebar" aria-label="Hoofdnavigatie">
        <div className="sidebar-brand">HomeBuddi</div>
        {navItems.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="sidebar-link"
              aria-current={active ? "page" : undefined}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <nav className="bottom-nav" aria-label="Hoofdnavigatie">
        {navItems.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="nav-link"
              aria-current={active ? "page" : undefined}
            >
              <Icon name={item.icon} size={22} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
