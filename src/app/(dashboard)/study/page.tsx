"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { calendar_v3 } from "googleapis";
import {
  getStudySubjectsAction,
  createStudySubjectAction,
  deleteStudySubjectAction,
  autoScheduleStudySessionsAction,
} from "@/app/actions/study";
import {
  getReminderRulesAction,
  createReminderRuleAction,
  toggleReminderRuleAction,
  deleteReminderRuleAction,
} from "@/app/actions/reminders";
import { getEventsAction } from "@/app/actions/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  BookOpen,
  Bell,
  Trash2,
  CalendarRange,
  Clock,
  PlusCircle,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";

interface StudySlot {
  day: string;
  start: string;
  end: string;
}

type CalEvent = calendar_v3.Schema$Event;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const COLORS = [
  { name: "Blue", hex: "#3b82f6" },
  { name: "Green", hex: "#10b981" },
  { name: "Purple", hex: "#8b5cf6" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Red", hex: "#ef4444" },
];

export default function PlannerPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"study" | "reminders">("study");

  // ── Study form state ─────────────────────────────────────────────────
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [slots, setSlots] = useState<StudySlot[]>([]);
  const [slotDay, setSlotDay] = useState("Monday");
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("11:00");

  // ── Reminder form state ──────────────────────────────────────────────
  const [newEventId, setNewEventId] = useState("");
  const [newChannel, setNewChannel] = useState("both");
  const [newMinutes, setNewMinutes] = useState("15");
  const [createError, setCreateError] = useState("");

  // ── Shared: calendar events (used by both tabs) ──────────────────────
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

  // ── Study queries / mutations ────────────────────────────────────────
  const { data: subjects, isLoading: studyLoading } = useQuery({
    queryKey: ["study-subjects"],
    queryFn: async () => {
      const res = await getStudySubjectsAction();
      if (res.success) return res.subjects;
      throw new Error(res.error || "Failed to load subjects");
    },
  });

  const createSubjectMutation = useMutation({
    mutationFn: (data: { name: string; color: string; schedule: string }) =>
      createStudySubjectAction(data.name, data.color, data.schedule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["study-subjects"] });
      setName("");
      setSlots([]);
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: deleteStudySubjectAction,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["study-subjects"] }),
  });

  const scheduleMutation = useMutation({
    mutationFn: autoScheduleStudySessionsAction,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      if (res.success) {
        alert(
          `Scheduled ${res.count} study block${res.count === 1 ? "" : "s"} in Google Calendar for the upcoming week!`
        );
      } else {
        alert(res.error || "Failed to schedule study sessions");
      }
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

  const createRuleMutation = useMutation({
    mutationFn: async (data: Parameters<typeof createReminderRuleAction>[0]) => {
      const res = await createReminderRuleAction(data);
      if (!res.success) throw new Error(res.error || "Failed to create reminder rule");
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reminder-rules"] });
      setNewEventId("");
      setNewChannel("both");
      setNewMinutes("15");
      setCreateError("");
    },
    onError: (err: Error) => setCreateError(err.message),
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

  // ── Study handlers ───────────────────────────────────────────────────
  const addSlot = () => {
    if (!slotStart || !slotEnd) return;
    setSlots((prev) => [...prev, { day: slotDay, start: slotStart, end: slotEnd }]);
  };

  const removeSlot = (idx: number) => setSlots((prev) => prev.filter((_, i) => i !== idx));

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createSubjectMutation.mutate({ name, color, schedule: JSON.stringify(slots) });
  };

  // ── Reminder helpers ─────────────────────────────────────────────────
  const getEventName = (eventId: string): string => {
    const matched = (events || []).find((ev) => ev.id === eventId);
    return matched ? matched.summary || "No Title" : `Event (${eventId.substring(0, 8)}...)`;
  };

  const unlinkedEvents = (events || []).filter(
    (ev) => !(rules || []).some((rule) => rule.eventId === ev.id)
  );

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");
    if (!newEventId) return;
    createRuleMutation.mutate({
      eventId: newEventId,
      channel: newChannel,
      remindBeforeMinutes: Number(newMinutes),
      enabled: true,
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-500">
      {/* Page header + tab switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
            {activeTab === "study" ? "Study Planner" : "Reminders"}
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">
            {activeTab === "study"
              ? "Define subjects, configure weekly slots, and push sessions to Google Calendar."
              : "Bind event-based notification rules dispatched via WhatsApp or web push."}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900/60 self-start sm:self-auto shrink-0">
          <button
            onClick={() => setActiveTab("study")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "study"
                ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Study
          </button>
          <button
            onClick={() => setActiveTab("reminders")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "reminders"
                ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <Bell className="h-4 w-4" />
            Reminders
          </button>
        </div>
      </div>

      {/* ────────────── STUDY TAB ────────────── */}
      {activeTab === "study" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Subjects list */}
          <div className="lg:col-span-2">
            <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-xl font-bold">Your Subjects</CardTitle>
                <CardDescription>Subjects catalog and auto-schedulers.</CardDescription>
              </CardHeader>
              <CardContent>
                {studyLoading ? (
                  <div className="flex flex-col items-center justify-center py-20 text-zinc-400">
                    <Loader2 className="h-8 w-8 animate-spin text-zinc-950 dark:text-zinc-50 mb-2" />
                    <span>Loading subjects...</span>
                  </div>
                ) : (subjects || []).length === 0 ? (
                  <div className="text-center py-16 text-zinc-400 dark:text-zinc-500">
                    <BookOpen className="h-12 w-12 mx-auto stroke-1 opacity-50 mb-3" />
                    No study subjects yet. Add one in the panel on the right.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {(subjects || []).map((sub) => {
                      const parsedSlots: StudySlot[] = JSON.parse(sub.schedule || "[]");
                      return (
                        <Card
                          key={sub.id}
                          className="border border-zinc-100 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/30 flex flex-col justify-between"
                        >
                          <CardHeader className="p-5 pb-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-3 w-3 rounded-full shadow-sm"
                                  style={{ backgroundColor: sub.color }}
                                />
                                <CardTitle className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                                  {sub.name}
                                </CardTitle>
                              </div>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => {
                                  if (confirm("Delete this study subject?")) {
                                    deleteSubjectMutation.mutate(sub.id);
                                  }
                                }}
                                className="text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg h-8 w-8 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </CardHeader>

                          <CardContent className="p-5 pt-0 flex-1 space-y-3">
                            <h5 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                              Study slots:
                            </h5>
                            {parsedSlots.length === 0 ? (
                              <p className="text-xs text-zinc-400 italic">
                                No schedule slots configured
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {parsedSlots.map((slot, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-100/60 dark:bg-zinc-800/40 p-2 rounded-lg"
                                  >
                                    <Clock className="h-3.5 w-3.5 text-zinc-400" />
                                    <span className="font-semibold">{slot.day}</span>
                                    <span className="text-zinc-400">|</span>
                                    <span>
                                      {slot.start} – {slot.end}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </CardContent>

                          <CardFooter className="p-5 pt-0 border-t border-zinc-100/50 dark:border-zinc-800/30 mt-4">
                            <Button
                              onClick={() => scheduleMutation.mutate(sub.id)}
                              disabled={
                                scheduleMutation.isPending && scheduleMutation.variables === sub.id
                              }
                              className="w-full flex items-center justify-center gap-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer text-xs h-9 active:scale-[0.98] transition-all"
                            >
                              {scheduleMutation.isPending &&
                              scheduleMutation.variables === sub.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  <CalendarRange className="h-4 w-4" />
                                  Auto-Schedule Calendar
                                </>
                              )}
                            </Button>
                          </CardFooter>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Add subject form */}
          <div>
            <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-lg font-bold">New Subject</CardTitle>
                <CardDescription>Configure subject and recurring schedule slots.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateSubject} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="subName"
                      className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                    >
                      Subject Name
                    </Label>
                    <Input
                      id="subName"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Organic Chemistry"
                      required
                      className="rounded-xl border-zinc-200 dark:border-zinc-800"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Tag Color
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setColor(c.hex)}
                          className={`h-7 px-2.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            color === c.hex
                              ? "border-zinc-950 dark:border-white shadow-sm scale-[1.03]"
                              : "border-transparent opacity-80 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: `${c.hex}15`, color: c.hex }}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Slot builder */}
                  <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-4">
                    <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <PlusCircle className="h-4 w-4 text-zinc-500" />
                      Schedule Slots
                    </h4>

                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <Label
                            htmlFor="slotDay"
                            className="text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                          >
                            Day
                          </Label>
                          <select
                            id="slotDay"
                            value={slotDay}
                            onChange={(e) => setSlotDay(e.target.value)}
                            className="w-full h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs focus:outline-none"
                          >
                            {DAYS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <Label
                            htmlFor="slotStart"
                            className="text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                          >
                            Start
                          </Label>
                          <Input
                            id="slotStart"
                            value={slotStart}
                            onChange={(e) => setSlotStart(e.target.value)}
                            placeholder="09:00"
                            className="h-8 text-xs rounded-lg border-zinc-200 dark:border-zinc-800 px-2"
                          />
                        </div>
                        <div>
                          <Label
                            htmlFor="slotEnd"
                            className="text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                          >
                            End
                          </Label>
                          <Input
                            id="slotEnd"
                            value={slotEnd}
                            onChange={(e) => setSlotEnd(e.target.value)}
                            placeholder="11:00"
                            className="h-8 text-xs rounded-lg border-zinc-200 dark:border-zinc-800 px-2"
                          />
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={addSlot}
                        className="w-full text-xs font-bold h-8 rounded-lg border-zinc-200 dark:border-zinc-800 cursor-pointer"
                      >
                        Add Slot to Routine
                      </Button>
                    </div>

                    {slots.length > 0 && (
                      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 max-h-32 overflow-y-auto">
                        {slots.map((s, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 bg-white dark:bg-zinc-900/60 p-2 rounded-lg"
                          >
                            <span className="truncate">
                              {s.day} {s.start}–{s.end}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeSlot(idx)}
                              className="text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 p-1 rounded-md cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Button
                    type="submit"
                    disabled={createSubjectMutation.isPending || !name}
                    className="w-full rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer active:scale-[0.98] transition-all"
                  >
                    {createSubjectMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Save Subject"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ────────────── REMINDERS TAB ────────────── */}
      {activeTab === "reminders" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Rules list */}
          <div className="lg:col-span-2">
            <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-xl font-bold">Configured Rules</CardTitle>
                <CardDescription>Active notification triggers for calendar events.</CardDescription>
              </CardHeader>
              <CardContent>
                {rulesLoading ? (
                  <div className="flex flex-col items-center justify-center py-20 text-zinc-400">
                    <Loader2 className="h-8 w-8 animate-spin text-zinc-950 dark:text-zinc-50 mb-2" />
                    <span>Loading rules...</span>
                  </div>
                ) : (rules || []).length === 0 ? (
                  <div className="text-center py-16 text-zinc-400 dark:text-zinc-500">
                    <Bell className="h-12 w-12 mx-auto stroke-1 opacity-50 mb-3" />
                    No reminder rules yet. Add one in the panel on the right.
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

          {/* Add rule form */}
          <div>
            <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-lg font-bold">New Reminder</CardTitle>
                <CardDescription>Bind a timing notification to a calendar event.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateRule} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="eventSelect"
                      className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                    >
                      Target Event
                    </Label>
                    <select
                      id="eventSelect"
                      value={newEventId}
                      onChange={(e) => setNewEventId(e.target.value)}
                      required
                      className="w-full h-11 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none"
                    >
                      <option value="">-- Choose Event --</option>
                      {unlinkedEvents.map((ev) => (
                        <option key={ev.id ?? ""} value={ev.id ?? ""}>
                          {ev.summary ?? "No Title"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="newChannel"
                      className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                    >
                      Dispatch Channel
                    </Label>
                    <select
                      id="newChannel"
                      value={newChannel}
                      onChange={(e) => setNewChannel(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none"
                    >
                      <option value="both">Both (Web & WhatsApp)</option>
                      <option value="whatsapp">WhatsApp Only</option>
                      <option value="web">Web Dashboard Only</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="newMinutes"
                      className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                    >
                      Remind Before
                    </Label>
                    <select
                      id="newMinutes"
                      value={newMinutes}
                      onChange={(e) => setNewMinutes(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none"
                    >
                      <option value="5">5 minutes</option>
                      <option value="10">10 minutes</option>
                      <option value="15">15 minutes</option>
                      <option value="30">30 minutes</option>
                      <option value="60">1 hour</option>
                    </select>
                  </div>

                  {createError && <p className="text-sm text-red-500 font-medium">{createError}</p>}

                  <Button
                    type="submit"
                    disabled={createRuleMutation.isPending || !newEventId}
                    className="w-full mt-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer active:scale-[0.98] transition-all"
                  >
                    {createRuleMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Schedule Reminder"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
