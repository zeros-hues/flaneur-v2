"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "the street", code: "FL-01" },
  { href: "/walk", label: "the walk", code: "FL-02" },
  { href: "/atlas", label: "atlas", code: "FL-03" },
  { href: "/settings", label: "settings", code: "FL-04" },
] as const;

function isActive(path: string, href: string): boolean {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

function pageCode(path: string): string {
  const active = ITEMS.find((item) => isActive(path, item.href));
  return active?.code ?? "FL-01";
}

export function Nav() {
  const path = usePathname();
  if (path === "/login") return null;

  return (
    <header className="topbar">
      <Link href="/" className="topbar__name" aria-label="Flaneur home">
        Flaneur<span className="topbar__period" aria-hidden="true">.</span>
      </Link>

      <div className="topbar__right">
        <nav className="topbar__links" aria-label="Main">
          {ITEMS.map((item) => {
            const active = isActive(path, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="topbar__link"
                aria-current={active ? "page" : undefined}
              >
                <span>{item.label}</span>
                {active && <span className="topbar__active-dot" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>

        <span className="topbar__index" aria-hidden="true">
          <svg className="topbar__crosshair" viewBox="0 0 16 16" width="14" height="14" fill="none">
            <circle cx="8" cy="8" r="4.25" stroke="currentColor" strokeWidth="1" />
            <line x1="8" y1="1" x2="8" y2="15" stroke="currentColor" strokeWidth="1" />
            <line x1="1" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1" />
          </svg>
          <span>{pageCode(path)}</span>
        </span>
      </div>
    </header>
  );
}
