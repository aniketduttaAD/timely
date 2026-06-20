"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { calendar_v3 } from "googleapis";
import {
  getReminderRulesAction,
  toggleReminderRuleAction,
  deleteReminderRuleAction,
} from "@/app/actions/reminders";
import { getEventsAction } from "@/app/actions/calendar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  Bell,
  Trash2,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";

type CalEvent = calendar_v3.Schema$Event;

export default function RemindersPage() {
  const queryClient = useQueryClient();

  // ── Shared: calendar events (event names for reminder list) ───────────
  const { data: events } = useQuery({
    queryKey: ["events"],
    queryFn: async () => {
      const start = new Date();
      start.setDate(start.getDate() - 30);
      const end = new Date();
      end.setDate(end.getDate() + 30);
      const res = await getEventsAction(start.toISOString(), end.toISOString());
      if (res.success) return res.events as CalEvent[];
      return [] as CalEvent[];
    },
  });

  // ── Reminder queries / mutations ─────────────────────────────────────
  const { data: rules, isLoading: rulesLoading } = useQuery({
    queryKey: ["reminder-rules"],
    queryFn: async () => {
      const res = await getReminderRulesAction();
      if (res.success) return res.rules;
      throw new Error(res.error || "Failed to load reminder rules");
    },
  });

  const toggleRuleMutation = useMutation({
    mutationFn: (data: { id: string; enabled: boolean }) =>
      toggleReminderRuleAction(data.id, data.enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reminder-rules"] }),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: deleteReminderRuleAction,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reminder-rules"] }),
  });

  // ── Reminder helpers ─────────────────────────────────────────────────
  const getEventName = (eventId: string): string => {
    const matched = (events || []).find((ev) => ev.id === eventId);
    return matched ? matched.summary || "No Title" : `Event (${eventId.substring(0, 8)}...)`;
  };

  return (
    <div className="space-y-5 sm:space-y-8 animate-in fade-in-50 duration-500 max-md:pb-2">
      {/* Page header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
          All Reminders
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 mt-1 text-sm sm:text-base">
          View, enable, or remove reminder rules created from your calendar events.
        </p>
      </div>

      {/* Reminders List */}
      <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
        <CardHeader>
          <CardTitle className="text-xl font-bold">Your Reminders</CardTitle>
          <CardDescription>
            Reminder rules linked to calendar events. Create new ones from the Calendar when
            editing an event.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rulesLoading ? (
            <div className="flex flex-col items-center justify-center py-20 text-zinc-400">
              <Loader2 className="h-8 w-8 animate-spin text-zinc-950 dark:text-zinc-50 mb-2" />
              <span>Loading reminders...</span>
            </div>
          ) : (rules || []).length === 0 ? (
            <div className="text-center py-16 text-zinc-400 dark:text-zinc-500">
              <Bell className="h-12 w-12 mx-auto stroke-1 opacity-50 mb-3" />
              <p>No reminder rules yet.</p>
              <p className="text-sm mt-2 max-w-sm mx-auto">
                Open an event in Calendar and enable a reminder there to see it listed here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {(rules || []).map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/30 hover:border-zinc-200 dark:hover:border-zinc-700 transition-all"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`mt-0.5 p-2 rounded-xl ${
                        rule.enabled
                          ? "bg-blue-500/10 text-blue-500"
                          : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800"
                      }`}
                    >
                      <Bell className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-50">
                        {getEventName(rule.eventId)}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <Badge
                          variant="secondary"
                          className="rounded-lg text-[10px] uppercase font-bold py-0.5 px-2 bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400 shadow-none border-none"
                        >
                          {rule.channel === "both" ? "WhatsApp & Web" : rule.channel}
                        </Badge>
                        <Badge
                          variant="secondary"
                          className="rounded-lg text-[10px] font-bold py-0.5 px-2 bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400 shadow-none border-none"
                        >
                          {rule.remindBeforeMinutes}m before
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        toggleRuleMutation.mutate({ id: rule.id, enabled: !rule.enabled })
                      }
                      className={`flex items-center gap-1.5 text-xs rounded-xl cursor-pointer ${
                        rule.enabled
                          ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"
                          : "text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      }`}
                    >
                      {rule.enabled ? (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          Enabled
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="h-4 w-4" />
                          Disabled
                        </>
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        if (confirm("Delete this reminder rule?")) {
                          deleteRuleMutation.mutate(rule.id);
                        }
                      }}
                      className="text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
