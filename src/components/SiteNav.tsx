"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { NavItem } from "./navItems";

type Props = { items: NavItem[]; label: string; menuLabel: string };

// The main menu. On a phone it sits behind a "Menu" button; on wider
// screens the links are always visible in a row.
export function SiteNav({ items, label, menuLabel }: Props) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => setOpen(!open)}
        className="flex min-h-12 items-center gap-2 rounded-lg border-2 border-leaf px-4 font-semibold text-leaf lg:hidden"
      >
        <span aria-hidden="true">{open ? "✕" : "☰"}</span>
        {menuLabel}
      </button>
      <nav
        id="site-menu"
        aria-label={label}
        className={`${open ? "block" : "hidden"} w-full lg:block lg:w-auto`}
      >
        <ul className="flex flex-col gap-1 pb-2 lg:flex-row lg:gap-2 lg:pb-0">
          {items.map((item) => {
            const current = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-12 items-center rounded-lg px-4 font-semibold underline-offset-4 hover:underline ${
                    current ? "bg-sand text-leaf-dark" : "text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
