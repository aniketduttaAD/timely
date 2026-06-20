import { auth } from "@/lib/auth/config";
import { listEvents } from "@/lib/google/calendar";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarDays, CalendarPlus, BookOpen, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TodayTasksWidget } from "@/components/today-tasks-widget";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user!.id!;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const threeDaysLater = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 4,
    23,
    59,
    59,
    999
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let events: any[] = [];
  let errorMsg = "";

  try {
    events = await listEvents(userId, todayStart, threeDaysLater);
  } catch (err) {
    console.error("Failed to list calendar events on dashboard:", err);
    errorMsg = "Google Calendar integration inactive or loading.";
  }

  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const todayEvents = events.filter((e) => {
    const startStr = e.start?.dateTime || e.start?.date;
    if (!startStr) return false;
    const startDate = new Date(startStr);
    return startDate >= todayStart && startDate <= todayEnd;
  });

  const upcomingEvents = events.filter((e) => {
    const startStr = e.start?.dateTime || e.start?.date;
    if (!startStr) return false;
    const startDate = new Date(startStr);
    return startDate > todayEnd;
  });

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in-50 duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
            Welcome back, {session?.user?.name || "User"}
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">
            Here&apos;s what&apos;s on your agenda today and in the next few days.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/calendar">
            <Button className="flex items-center gap-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer active:scale-[0.98] transition-all">
              <CalendarPlus className="h-4 w-4" />
              Add Event
            </Button>
          </Link>
          <Link href="/study">
            <Button
              variant="outline"
              className="flex items-center gap-2 rounded-xl border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-sm cursor-pointer active:scale-[0.98] transition-all"
            >
              <BookOpen className="h-4 w-4" />
              Study Mode
            </Button>
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-600 dark:text-amber-400 text-sm">
          <AlertCircle className="h-5 w-5" />
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8">
        <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-xl font-bold">Today&apos;s Agenda</CardTitle>
              <CardDescription>Scheduled events and timings for today.</CardDescription>
            </div>
            <Badge variant="secondary" className="rounded-lg">
              {todayEvents.length} {todayEvents.length === 1 ? "Event" : "Events"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {todayEvents.length === 0 ? (
              <div className="text-center py-12 text-zinc-400 dark:text-zinc-500">
                <CalendarDays className="h-12 w-12 mx-auto stroke-1 opacity-50 mb-3" />
                No events scheduled for today.
              </div>
            ) : (
              <div className="space-y-3">
                {todayEvents.map((event) => {
                  const startStr = event.start?.dateTime || event.start?.date;
                  const timeLabel = event.start?.dateTime
                    ? new Date(startStr).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "All Day";

                  return (
                    <div
                      key={event.id}
                      className="flex items-center gap-4 p-4 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/30 hover:border-zinc-200 dark:hover:border-zinc-700 transition-all group"
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 font-semibold text-xs text-zinc-500 dark:text-zinc-400 group-hover:scale-105 transition-all">
                        {timeLabel}
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                          {event.summary}
                        </h4>
                        {event.location && (
                          <p className="text-xs text-zinc-400 truncate max-w-xs">
                            {event.location}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <TodayTasksWidget />

        <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
          <CardHeader>
            <CardTitle className="text-xl font-bold">Upcoming 3 Days</CardTitle>
            <CardDescription>Future meetings and schedule blocks.</CardDescription>
          </CardHeader>
          <CardContent>
            {upcomingEvents.length === 0 ? (
              <div className="text-center py-8 text-zinc-400 dark:text-zinc-500 text-sm">
                No upcoming events in the next 3 days.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {upcomingEvents.map((event) => {
                  const startStr = event.start?.dateTime || event.start?.date;
                  const date = new Date(startStr);
                  const weekday = date.toLocaleDateString([], { weekday: "short" });
                  const dayNum = date.toLocaleDateString([], { day: "numeric", month: "short" });
                  const timeLabel = event.start?.dateTime
                    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "All Day";

                  return (
                    <div
                      key={event.id}
                      className="p-4 rounded-xl border border-zinc-100 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/20 flex flex-col justify-between h-28 hover:border-zinc-200 dark:hover:border-zinc-700 transition-all"
                    >
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-zinc-400 dark:text-zinc-500 font-bold uppercase tracking-wider">
                          <span>
                            {weekday}, {dayNum}
                          </span>
                          <span>{timeLabel}</span>
                        </div>
                        <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate mt-1">
                          {event.summary}
                        </h4>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
