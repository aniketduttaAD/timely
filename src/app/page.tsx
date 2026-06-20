import { auth } from "@/lib/auth/config";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function LandingPage() {
  const session = await auth();
  const isLoggedIn = !!session?.user;

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50 dark:bg-zinc-950 transition-colors duration-300 relative overflow-hidden">
      {/* Background patterns */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808008_1px,transparent_1px),linear-gradient(to_bottom,#80808008_1px,transparent_1px)] bg-[size:24px_24px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]" />
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-80 -right-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <header className="relative w-full max-w-7xl mx-auto px-6 h-20 flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl overflow-hidden shadow-md">
            <Image src="/icon.gif" alt="Timely Logo" width={40} height={40} priority />
          </div>
          <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Timely
          </span>
        </div>
        <div className="flex items-center gap-4">
          <ThemeToggle />
          {isLoggedIn ? (
            <Link href="/dashboard">
              <Button className="bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 font-semibold px-5 rounded-xl hover:bg-zinc-800 dark:hover:bg-zinc-200">
                Go to Dashboard
              </Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button className="bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 font-semibold px-5 rounded-xl hover:bg-zinc-800 dark:hover:bg-zinc-200">
                Sign In
              </Button>
            </Link>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-6 relative z-10 max-w-4xl mx-auto py-20">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-purple-500/20 bg-purple-500/5 text-purple-600 dark:text-purple-400 text-xs font-semibold tracking-wide mb-6">
          ✨ Premium Google Companion
        </div>
        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.1] mb-6">
          Unify Your Schedule <br />
          <span className="bg-gradient-to-r from-purple-600 via-pink-500 to-blue-500 bg-clip-text text-transparent">
            & WhatsApp Reminders
          </span>
        </h1>
        <p className="text-lg md:text-xl text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed mb-10">
          Timely connects Google Calendar with automated WhatsApp and web reminders. Manage events,
          schedule study sessions, and never miss what matters.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 w-full justify-center">
          {isLoggedIn ? (
            <Link href="/dashboard">
              <Button
                size="lg"
                className="w-full sm:w-auto bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-100 font-bold px-8 py-6 rounded-2xl text-base shadow-xl shadow-zinc-950/10 dark:shadow-white/5 active:scale-[0.98] transition-all"
              >
                Go to Dashboard
              </Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button
                size="lg"
                className="w-full sm:w-auto bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-100 font-bold px-8 py-6 rounded-2xl text-base shadow-xl shadow-zinc-950/10 dark:shadow-white/5 active:scale-[0.98] transition-all"
              >
                Get Started for Free
              </Button>
            </Link>
          )}
          <a href="#features">
            <Button
              size="lg"
              variant="outline"
              className="w-full sm:w-auto border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-sm px-8 py-6 rounded-2xl text-base font-bold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              Explore Features
            </Button>
          </a>
        </div>

        {/* Feature Grid */}
        <section
          id="features"
          className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full mt-32 text-left"
        >
          <div className="p-6 rounded-2xl border border-zinc-200/60 dark:border-zinc-800/60 bg-white/40 dark:bg-zinc-900/40 backdrop-blur-md">
            <div className="h-10 w-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold mb-4">
              📅
            </div>
            <h3 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 mb-2">
              Calendar Integration
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Fully synced Google Calendar event CRUD with customizable WhatsApp and web reminder
              triggers.
            </p>
          </div>

          <div className="p-6 rounded-2xl border border-zinc-200/60 dark:border-zinc-800/60 bg-white/40 dark:bg-zinc-900/40 backdrop-blur-md">
            <div className="h-10 w-10 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 flex items-center justify-center font-bold mb-4">
              🔔
            </div>
            <h3 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 mb-2">
              Smart Reminders
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Set per-event reminder rules and get notified on WhatsApp or in the dashboard before
              each event starts.
            </p>
          </div>

          <div className="p-6 rounded-2xl border border-zinc-200/60 dark:border-zinc-800/60 bg-white/40 dark:bg-zinc-900/40 backdrop-blur-md">
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold mb-4">
              💬
            </div>
            <h3 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 mb-2">
              WhatsApp Scheduler
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Link WhatsApp with a simple pairing code. Receive natural-language structured
              reminders directly on your phone.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative w-full max-w-7xl mx-auto px-6 py-8 border-t border-zinc-200/50 dark:border-zinc-800/50 flex flex-col sm:flex-row justify-between items-center gap-4 z-10 text-xs text-zinc-400 dark:text-zinc-500 mt-20">
        <div>&copy; {new Date().getFullYear()} Timely. All rights reserved.</div>
        <div className="flex gap-4">
          <Link href="/TERMS.md" className="hover:text-zinc-600 dark:hover:text-zinc-300">
            Terms of Service
          </Link>
          <Link href="/PRIVACY.md" className="hover:text-zinc-600 dark:hover:text-zinc-300">
            Privacy Policy
          </Link>
        </div>
      </footer>
    </div>
  );
}
