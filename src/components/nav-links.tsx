"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Calendar, Bell, CheckSquare } from "lucide-react";

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, short: "Home" },
  { name: "Calendar", href: "/calendar", icon: Calendar, short: "Calendar" },
  { name: "Tasks", href: "/tasks", icon: CheckSquare, short: "Tasks" },
  { name: "All Reminders", href: "/reminders", icon: Bell, short: "Reminders" },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex-1 px-4 py-6 space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-200 group active:scale-[0.98] ${
              isActive
                ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 font-semibold"
                : "font-medium text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50"
            }`}
          >
            {isActive && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-zinc-900 dark:bg-zinc-50" />
            )}
            <Icon
              className={`h-5 w-5 flex-shrink-0 transition-colors ${
                isActive
                  ? "text-zinc-900 dark:text-zinc-50"
                  : "text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-300"
              }`}
            />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <div
      className="md:hidden fixed inset-x-0 bottom-0 z-30 pointer-events-none px-3 pb-[env(safe-area-inset-bottom,0px)]"
      aria-hidden={false}
    >
      <nav className="pointer-events-auto mx-auto flex max-w-lg items-stretch gap-0.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-zinc-900/95 p-1 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.name}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 min-h-[3.25rem] transition-all active:scale-[0.94] ${
                isActive
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
              }`}
            >
              <Icon
                className={`h-[1.125rem] w-[1.125rem] ${isActive ? "stroke-[2.5]" : "stroke-[1.75]"}`}
              />
              <span
                className={`text-[10px] leading-none ${isActive ? "font-bold" : "font-medium"}`}
              >
                {item.short}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
