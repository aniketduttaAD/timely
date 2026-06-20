import { auth, signIn } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function LoginPage() {
  // If already authenticated, redirect straight to the dashboard
  const session = await auth();
  if (session?.user) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950 p-4 transition-colors duration-300">
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]" />

      <Card className="relative w-full max-w-md border border-zinc-200/80 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-xl shadow-2xl animate-in fade-in zoom-in-95 duration-500">
        <CardHeader className="space-y-2 text-center pt-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl overflow-hidden shadow-lg shadow-black/10 dark:shadow-white/10 mb-2">
            <Image src="/icon.gif" alt="Timely Logo" width={48} height={48} priority />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Welcome to Timely
          </CardTitle>
          <CardDescription className="text-zinc-500 dark:text-zinc-400">
            Your calendar scheduling companion with WhatsApp reminders.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-8 px-8">
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/dashboard" });
            }}
            className="flex flex-col gap-4 mt-2"
          >
            <Button
              type="submit"
              size="lg"
              className="w-full flex items-center justify-center gap-3 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-black font-semibold rounded-xl transition-all duration-200 shadow-md active:scale-[0.98]"
            >
              <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
                <path d="M12.24 10.285V13.4h6.887C18.2 15.614 15.645 18 12.24 18c-3.86 0-7-3.14-7-7s3.14-7 7-7c1.706 0 3.257.618 4.471 1.637l2.422-2.424C17.65 1.952 15.103 1 12.24 1 6.58 1 2 5.58 2 11.24s4.58 10.24 10.24 10.24c5.795 0 10.254-4.074 10.254-10.24 0-.695-.08-1.355-.22-1.955H12.24z" />
              </svg>
              Sign in with Google
            </Button>
          </form>
          <div className="mt-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
            By signing in, you agree to our{" "}
            <a href="/TERMS.md" className="underline hover:text-zinc-600 dark:hover:text-zinc-300">
              Terms of Service
            </a>{" "}
            and{" "}
            <a
              href="/PRIVACY.md"
              className="underline hover:text-zinc-600 dark:hover:text-zinc-300"
            >
              Privacy Policy
            </a>
            .
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
