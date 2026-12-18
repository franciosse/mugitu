"use client";

import { CalendarDays, Dumbbell, House, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Aujourd'hui", icon: House, match: (p: string) => p === "/" },
  { href: "/week", label: "Semaine", icon: CalendarDays, match: (p: string) => p.startsWith("/week") || p.startsWith("/session") },
  { href: "/exercises", label: "Exercices", icon: Dumbbell, match: (p: string) => p.startsWith("/exercises") },
  {
    href: "/settings",
    label: "Réglages",
    icon: Settings,
    match: (p: string) => p.startsWith("/settings") || p.startsWith("/goals") || p.startsWith("/history"),
  },
];

export function BottomNav() {
  return <NavBar pathname={usePathname()} />;
}

/** Static shell rendered before the pathname is known. */
export function BottomNavFallback() {
  return <NavBar pathname={null} />;
}

function NavBar({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {LINKS.map(({ href, label, icon: Icon, match }) => {
          const active = pathname !== null && match(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-6" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
