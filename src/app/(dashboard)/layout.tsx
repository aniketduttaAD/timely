import { auth, signOut } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import Image from "next/image";
import { LogOut } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarNav, MobileBottomNav } from "@/components/nav-links";
import { WhatsAppSyncWidget } from "@/components/whatsapp-sync-widget";
import { PwaRegister } from "@/components/pwa-register";
import { NotificationPermissionBanner } from "@/components/notification-permission-banner";
import { InstallPwaButton, InstallPwaIconButton } from "@/components/install-pwa-button";

interface SidebarProps {
  children: React.ReactNode;
}

export default async function DashboardLayout({ children }: SidebarProps) {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  const userInitial = session.user.name
    ? session.user.name.charAt(0).toUpperCase()
    : session.user.email
      ? session.user.email.charAt(0).toUpperCase()
      : "U";

  return (
    <PwaRegister>
      <div className="flex h-dvh max-h-dvh w-full bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 overflow-hidden font-sans">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808005_1px,transparent_1px),linear-gradient(to_bottom,#80808005_1px,transparent_1px)] bg-[size:24px_24px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none" />

        {/* Desktop sidebar */}
        <aside className="hidden md:flex flex-col w-60 h-full border-r border-zinc-200/80 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-xl relative z-20 shrink-0">
          <div className="flex items-center gap-2 px-5 h-14 border-b border-zinc-100 dark:border-zinc-800/60">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg overflow-hidden shadow-sm">
              <Image src="/icon.gif" alt="Timely Logo" width={32} height={32} priority />
            </div>
            <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-zinc-900 to-zinc-600 dark:from-zinc-50 dark:to-zinc-400 bg-clip-text text-transparent">
              Timely
            </span>
          </div>

          <SidebarNav />

          <div className="p-4 border-t border-zinc-100 dark:border-zinc-800/60 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <Avatar className="h-8 w-8 border border-zinc-200 dark:border-zinc-800 shadow-sm flex-shrink-0">
                  <AvatarImage src={session.user.image || ""} />
                  <AvatarFallback className="bg-zinc-100 dark:bg-zinc-800 font-semibold text-zinc-700 dark:text-zinc-300 text-xs">
                    {userInitial}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 overflow-hidden">
                  <div className="text-xs font-semibold truncate text-zinc-800 dark:text-zinc-200">
                    {session.user.name || "User"}
                  </div>
                  <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                    {session.user.email}
                  </div>
                </div>
              </div>
              <ThemeToggle />
            </div>
            <Separator className="bg-zinc-100 dark:bg-zinc-800" />
            <InstallPwaButton />
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 active:scale-[0.98] transition-all cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Log Out
              </button>
            </form>
          </div>
        </aside>

        {/* Main content column */}
        <div className="flex-1 flex flex-col h-full overflow-hidden relative z-10 min-w-0">
          {/* Mobile header */}
          <header className="md:hidden flex h-14 w-full items-center justify-between px-4 border-b border-zinc-200/80 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-xl shrink-0">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg overflow-hidden shadow-sm">
                <Image src="/icon.gif" alt="Timely Logo" width={28} height={28} priority />
              </div>
              <span className="text-sm font-bold tracking-tight">Timely</span>
            </div>
            <div className="flex items-center gap-2">
              <InstallPwaIconButton />
              <WhatsAppSyncWidget />
              <ThemeToggle />
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <button
                  type="submit"
                  className="text-zinc-500 hover:text-red-500 p-1 rounded-lg cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          </header>

          {/* Desktop top bar */}
          <div className="hidden md:flex items-center justify-end gap-2 h-11 px-6 border-b border-zinc-200/50 dark:border-zinc-800/50 bg-white/30 dark:bg-zinc-900/30 backdrop-blur-sm shrink-0">
            <InstallPwaIconButton />
            <WhatsAppSyncWidget />
          </div>

          <main className="flex-1 overflow-y-auto overscroll-y-contain [-webkit-overflow-scrolling:touch] min-h-0 px-3 py-3 sm:p-6 md:p-8 md:pb-8 max-md:pb-[var(--mobile-bottom-nav-offset)] max-md:scroll-pb-[var(--mobile-bottom-nav-offset)]">
            <div className="max-w-7xl mx-auto w-full min-h-min">{children}</div>
          </main>

          <MobileBottomNav />
        </div>
      </div>
      <NotificationPermissionBanner />
    </PwaRegister>
  );
}
