"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/studio", label: "Dashboard", ready: false },
  { href: "/studio/channels", label: "Channels", ready: true },
  { href: "/studio/posts/new", label: "New post", ready: true },
  { href: "/studio/bulk", label: "Bulk upload", ready: true },
  { href: "/studio/queue", label: "Queue", ready: true },
  { href: "/studio/stories", label: "Stories", ready: true },
  { href: "/studio/inbox", label: "Inbox", ready: false },
  { href: "/studio/staff", label: "Staff", ready: true },
];

export function StudioNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Studio" className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map((item) => {
        const active =
          item.href === "/studio" ? pathname === "/studio" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${
              active ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
            }`}
          >
            {item.label}
            {!item.ready ? (
              <span className={`text-[10px] uppercase tracking-wide ${active ? "text-stone-300" : "text-stone-400"}`}>
                Soon
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
