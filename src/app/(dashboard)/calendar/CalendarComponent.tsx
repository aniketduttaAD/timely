"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import {
  getEventsAction,
  createEventAction,
  updateEventAction,
  deleteEventAction,
} from "@/app/actions/calendar";
import {
  createReminderRuleAction,
  getReminderRulesAction,
  deleteReminderRuleAction,
} from "@/app/actions/reminders";
import {
  getTodosAction,
  createTodoAction,
  toggleTodoAction,
  deleteTodoAction,
} from "@/app/actions/todos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import {
  Loader2,
  Plus,
  CalendarDays,
  Trash2,
  Bell,
  MapPin,
  AlignLeft,
  Clock,
  CheckSquare,
  Check,
} from "lucide-react";
import { Separator } from "@/components/ui/separator";
import {
  DateTimePicker,
  parseDateTimeLocalString,
  toDateTimeLocalString,
} from "@/components/datetime-picker";

type CalendarEventItem = {
  id: string;
  title: string;
  start: string | Date;
  end?: string | Date;
  allDay?: boolean;
  extendedProps: {
    location?: string | null;
    description?: string | null;
    extendedProperties?: unknown;
  };
};

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildEventCountMap(events: CalendarEventItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const ev of events) {
    const start = startOfDay(new Date(ev.start));
    let end = ev.end ? new Date(ev.end) : new Date(ev.start);
    if (ev.allDay && ev.end) {
      end = new Date(end);
      end.setDate(end.getDate() - 1);
    }
    end = startOfDay(end);
    const cursor = new Date(start);
    while (cursor <= end) {
      const key = dateKey(cursor);
      map.set(key, (map.get(key) ?? 0) + 1);
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return map;
}

function eventsOnDay(events: CalendarEventItem[], day: Date): CalendarEventItem[] {
  const dayStart = startOfDay(day);
  const dayEnd = endOfDay(day);
  return events
    .filter((ev) => {
      const start = new Date(ev.start);
      let end = ev.end ? new Date(ev.end) : start;
      if (ev.allDay && ev.end) {
        end = new Date(end);
        end.setMilliseconds(end.getMilliseconds() - 1);
      }
      return start <= dayEnd && end >= dayStart;
    })
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}

function formatDayHeading(d: Date): string {
  return d.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatEventTime(ev: CalendarEventItem): string {
  if (ev.allDay) return "All day";
  return new Date(ev.start).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function defaultStartForDay(day: Date): Date {
  const start = new Date(day);
  const now = new Date();
  if (dateKey(start) === dateKey(now)) {
    start.setHours(now.getHours(), now.getMinutes(), 0, 0);
  } else {
    start.setHours(9, 0, 0, 0);
  }
  return start;
}

function mountDayCountBadge(frame: HTMLElement, count: number, compact = false) {
  frame.querySelectorAll(".fc-custom-day-count-wrap, .fc-custom-day-count").forEach((el) => {
    el.remove();
  });

  const wrap = document.createElement("div");
  wrap.className = "fc-custom-day-count-wrap";

  const badge = document.createElement("div");
  badge.className =
    count > 0 ? "fc-custom-day-count" : "fc-custom-day-count fc-custom-day-count--empty";
  if (count > 0) {
    badge.textContent = compact ? String(count) : `${count} event${count !== 1 ? "s" : ""}`;
  }
  badge.setAttribute("aria-hidden", count === 0 ? "true" : "false");
  if (count > 0) {
    badge.setAttribute("aria-label", `${count} event${count !== 1 ? "s" : ""}`);
  }

  wrap.appendChild(badge);
  frame.appendChild(wrap);
}

function refreshMonthDayBadges(eventCountByDay: Map<string, number>, compact = false) {
  document
    .querySelectorAll(".custom-fullcalendar .fc-dayGridMonth-view .fc-daygrid-day[data-date]")
    .forEach((cell) => {
      const dateStr = cell.getAttribute("data-date");
      if (!dateStr) return;
      const frame = cell.querySelector(".fc-daygrid-day-frame") as HTMLElement | null;
      if (!frame) return;
      const count = eventCountByDay.get(dateStr) ?? 0;
      mountDayCountBadge(frame, count, compact);
    });
}

type CalendarComponentProps = {
  onEventCountChange?: (count: number) => void;
};

export default function CalendarComponent({ onEventCountChange }: CalendarComponentProps) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Form states
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");

  // Reminder states
  const [enableReminder, setEnableReminder] = useState(false);
  const [channel, setChannel] = useState("both");
  const [remindBefore, setRemindBefore] = useState("15");
  const [formError, setFormError] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [daySheetOpen, setDaySheetOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);

  const parseDateTimeLocal = (value: string): Date => {
    const [datePart, timePart] = value.split("T");
    const [year, month, day] = datePart.split("-").map(Number);
    const [hours, minutes] = timePart.split(":").map(Number);
    return new Date(year, month - 1, day, hours, minutes);
  };

  const formatToDateTimeLocal = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (!value) return;
    const start = parseDateTimeLocal(value);
    const end = endDate ? parseDateTimeLocal(endDate) : null;
    if (!end || end <= start) {
      setEndDate(formatToDateTimeLocal(new Date(start.getTime() + 60 * 60 * 1000)));
    }
  };

  const { data: eventsData, isLoading: eventsLoading } = useQuery({
    queryKey: ["events"],
    queryFn: async () => {
      const start = new Date();
      start.setDate(start.getDate() - 30);
      const end = new Date();
      end.setDate(end.getDate() + 30);
      const res = await getEventsAction(start.toISOString(), end.toISOString());
      if (res.success) return res.events;
      throw new Error(res.error);
    },
  });

  const { data: rulesData } = useQuery({
    queryKey: ["reminder-rules"],
    queryFn: async () => {
      const res = await getReminderRulesAction();
      if (res.success) return res.rules;
      return [];
    },
  });

  const eventIdForTodos = selectedEvent?.id as string | undefined;

  const { data: linkedTodos } = useQuery({
    queryKey: ["event-todos", eventIdForTodos],
    queryFn: async () => {
      if (!eventIdForTodos) return [];
      const res = await getTodosAction({ filter: "all", eventId: eventIdForTodos });
      if (res.success) return res.todos;
      return [];
    },
    enabled: !!eventIdForTodos,
  });

  const invalidateTodos = () => {
    queryClient.invalidateQueries({ queryKey: ["event-todos"] });
    queryClient.invalidateQueries({ queryKey: ["todos"] });
    queryClient.invalidateQueries({ queryKey: ["today-todos"] });
  };

  const addTaskMutation = useMutation({
    mutationFn: async (data: { title: string; eventId: string; dueDate?: string }) => {
      const res = await createTodoAction({
        title: data.title,
        googleEventId: data.eventId,
        dueDate: data.dueDate ?? null,
      });
      if (!res.success) throw new Error(res.error);
      return res;
    },
    onSuccess: () => {
      setNewTaskTitle("");
      invalidateTodos();
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: toggleTodoAction,
    onSuccess: () => invalidateTodos(),
  });

  const deleteTaskMutation = useMutation({
    mutationFn: deleteTodoAction,
    onSuccess: () => invalidateTodos(),
  });

  const createMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await createEventAction(payload);
      if (!res.success) throw new Error(res.error || "Failed to create event");
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["reminder-rules"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { eventId: string; event: Record<string, unknown> }) => {
      const res = await updateEventAction(data.eventId, data.event);
      if (!res.success) throw new Error(res.error || "Failed to update event");
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["reminder-rules"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteEventAction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["reminder-rules"] });
      setIsOpen(false);
      resetForm();
    },
  });

  const resetForm = () => {
    setSelectedEvent(null);
    setTitle("");
    setStartDate("");
    setEndDate("");
    setLocation("");
    setDescription("");
    setEnableReminder(false);
    setChannel("both");
    setRemindBefore("15");
    setFormError("");
    setNewTaskTitle("");
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleDateClick = (arg: any) => {
    if (arg.view.type === "dayGridMonth") {
      setSelectedDay(new Date(arg.date));
      setDaySheetOpen(true);
      return;
    }

    resetForm();
    const start = new Date(arg.date);
    setStartDate(formatToDateTimeLocal(start));
    setEndDate(formatToDateTimeLocal(new Date(start.getTime() + 60 * 60 * 1000)));
    setIsOpen(true);
  };

  const openEditorFromEvent = useCallback(
    (ev: CalendarEventItem) => {
      resetForm();
      const start = new Date(ev.start);
      const end = ev.end ? new Date(ev.end) : new Date(start.getTime() + 60 * 60 * 1000);

      setSelectedEvent({
        id: ev.id,
        title: ev.title,
        start,
        end: ev.end ? end : null,
        extendedProps: ev.extendedProps,
      });
      setTitle(ev.title);
      setStartDate(formatToDateTimeLocal(start));
      setEndDate(formatToDateTimeLocal(end));
      setLocation(ev.extendedProps?.location || "");
      setDescription(ev.extendedProps?.description || "");

      const activeRule = rulesData?.find((r) => r.eventId === ev.id);
      if (activeRule) {
        setEnableReminder(true);
        setChannel(activeRule.channel);
        setRemindBefore(String(activeRule.remindBeforeMinutes));
      }
      setIsOpen(true);
    },
    [rulesData]
  );

  const openCreateForDay = (day: Date) => {
    setDaySheetOpen(false);
    resetForm();
    const start = defaultStartForDay(day);
    setStartDate(formatToDateTimeLocal(start));
    setEndDate(formatToDateTimeLocal(new Date(start.getTime() + 60 * 60 * 1000)));
    setIsOpen(true);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleEventClick = (arg: any) => {
    const event = arg.event;
    openEditorFromEvent({
      id: event.id,
      title: event.title || "",
      start: event.start,
      end: event.end,
      allDay: event.allDay,
      extendedProps: event.extendedProps ?? {},
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!title || !startDate || !endDate) return;

    const start = parseDateTimeLocal(startDate);
    const end = parseDateTimeLocal(endDate);

    if (end <= start) {
      setFormError("End time must be after start time.");
      return;
    }

    const eventPayload: Record<string, unknown> = {
      summary: title,
      location,
      description,
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
    };

    try {
      let targetEventId = "";

      if (selectedEvent) {
        targetEventId = selectedEvent.id;
        await updateMutation.mutateAsync({ eventId: targetEventId, event: eventPayload });
      } else {
        const res = await createMutation.mutateAsync(eventPayload);
        targetEventId = res.event?.id ?? "";
      }

      if (targetEventId) {
        const existingRule = rulesData?.find((r) => r.eventId === targetEventId);
        if (existingRule) await deleteReminderRuleAction(existingRule.id);

        if (enableReminder) {
          const ruleRes = await createReminderRuleAction({
            eventId: targetEventId,
            channel,
            remindBeforeMinutes: Number(remindBefore),
            enabled: true,
          });
          if (!ruleRes.success) throw new Error(ruleRes.error || "Failed to save reminder rule");
        }
      }

      setIsOpen(false);
      resetForm();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save event. Please try again.");
    }
  };

  const handleDelete = () => {
    if (selectedEvent) deleteMutation.mutate(selectedEvent.id);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const calendarEvents: CalendarEventItem[] = (eventsData || []).map((e: any) => ({
    id: e.id,
    title: e.summary || "No Title",
    start: e.start?.dateTime || e.start?.date,
    end: e.end?.dateTime || e.end?.date,
    allDay: !e.start?.dateTime && !!e.start?.date,
    extendedProps: {
      location: e.location,
      description: e.description,
      extendedProperties: e.extendedProperties,
    },
  }));

  const eventCountByDay = useMemo(() => buildEventCountMap(calendarEvents), [calendarEvents]);

  const selectedDayEvents = useMemo(
    () => (selectedDay ? eventsOnDay(calendarEvents, selectedDay) : []),
    [calendarEvents, selectedDay]
  );

  const refreshDayBadges = useCallback(() => {
    refreshMonthDayBadges(eventCountByDay, isMobile);
  }, [eventCountByDay, isMobile]);

  useEffect(() => {
    refreshDayBadges();
  }, [refreshDayBadges]);

  useEffect(() => {
    if (!eventsLoading) {
      onEventCountChange?.(calendarEvents.length);
    }
  }, [calendarEvents.length, eventsLoading, onEventCountChange]);

  const openNewEvent = () => {
    resetForm();
    setStartDate(formatToDateTimeLocal(new Date()));
    setEndDate(formatToDateTimeLocal(new Date(Date.now() + 60 * 60 * 1000)));
    setIsOpen(true);
  };

  const headerToolbar = isMobile
    ? { left: "title", center: "prev,next", right: "dayGridMonth,listWeek" }
    : {
        left: "title",
        center: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
        right: "prev,next today addEvent",
      };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-2 sm:gap-3">
      {isMobile && (
        <Button
          type="button"
          onClick={openNewEvent}
          className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer active:scale-[0.98] transition-all shadow-sm flex items-center justify-center gap-2 text-sm"
        >
          <Plus className="h-5 w-5" />
          New Event
        </Button>
      )}

      <div className="min-h-0 bg-white/70 dark:bg-zinc-900/70 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl sm:rounded-3xl overflow-hidden backdrop-blur-xl shadow-sm flex flex-col mb-2 md:mb-0 md:flex-1 md:min-h-[520px]">
        <div className="relative px-3 py-3 sm:px-5 sm:py-5 md:px-6 md:py-6 custom-fullcalendar">
          {eventsLoading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60 dark:bg-zinc-900/60 backdrop-blur-sm rounded-2xl">
              <Loader2 className="h-7 w-7 animate-spin text-zinc-400" />
            </div>
          )}
          <FullCalendar
            key={isMobile ? "mobile" : "desktop"}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            events={calendarEvents}
            headerToolbar={headerToolbar}
            buttonText={{
              today: "Today",
              month: "Month",
              week: "Week",
              day: "Day",
              list: "List",
            }}
            customButtons={
              isMobile
                ? undefined
                : {
                    addEvent: {
                      text: "New Event",
                      click: openNewEvent,
                    },
                  }
            }
            editable={false}
            selectable={true}
            selectMirror={true}
            dayMaxEvents={isMobile ? 2 : 4}
            moreLinkClick="popover"
            fixedWeekCount={true}
            showNonCurrentDates={true}
            dateClick={handleDateClick}
            eventClick={handleEventClick}
            datesSet={refreshDayBadges}
            eventsSet={refreshDayBadges}
            height="auto"
            contentHeight="auto"
            eventDisplay="block"
            eventTimeFormat={{ hour: "2-digit", minute: "2-digit", meridiem: "short" }}
            nowIndicator={true}
          />
        </div>
      </div>

      {/* Day picker sheet — month view day click */}
      <Sheet open={daySheetOpen} onOpenChange={setDaySheetOpen}>
        <SheetContent
          side={isMobile ? "bottom" : "right"}
          className={
            isMobile
              ? "max-h-[85svh] rounded-t-3xl border-t border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl p-5 overflow-y-auto flex flex-col gap-4"
              : "w-full max-w-sm rounded-l-3xl border-l border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl p-6 overflow-y-auto flex flex-col gap-4 inset-y-0 right-0 h-full"
          }
        >
          {isMobile && (
            <div className="flex justify-center -mt-1 mb-1">
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-600" />
            </div>
          )}

          <SheetHeader className="p-0">
            <SheetTitle className="text-lg font-bold">
              {selectedDay ? formatDayHeading(selectedDay) : "Day"}
            </SheetTitle>
            <SheetDescription className="text-zinc-500 dark:text-zinc-400 text-sm">
              {selectedDayEvents.length === 0
                ? "No events scheduled. Create one or pick another day."
                : `${selectedDayEvents.length} event${selectedDayEvents.length !== 1 ? "s" : ""} — tap to view details`}
            </SheetDescription>
          </SheetHeader>

          <Button
            type="button"
            onClick={() => selectedDay && openCreateForDay(selectedDay)}
            className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer flex items-center justify-center gap-2"
          >
            <Plus className="h-4 w-4" />
            New Event on This Day
          </Button>

          {selectedDayEvents.length > 0 && (
            <div className="space-y-2">
              {selectedDayEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setDaySheetOpen(false);
                    openEditorFromEvent(ev);
                  }}
                  className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/40 hover:border-zinc-200 dark:hover:border-zinc-700 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer text-left"
                >
                  <span className="shrink-0 mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-[10px] font-bold leading-none text-center px-1">
                    {ev.allDay ? "All" : formatEventTime(ev)}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                      {ev.title}
                    </span>
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {ev.allDay ? "All day" : formatEventTime(ev)}
                      {ev.extendedProps?.location ? ` · ${ev.extendedProps.location}` : ""}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Event sheet */}
      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) resetForm();
          setIsOpen(open);
        }}
      >
        <SheetContent
          side={isMobile ? "bottom" : "right"}
          className={
            isMobile
              ? "max-h-[92svh] rounded-t-3xl border-t border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl p-5 overflow-y-auto flex flex-col gap-5"
              : "w-full max-w-md rounded-l-3xl border-l border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl p-6 overflow-y-auto flex flex-col gap-5 inset-y-0 right-0 h-full"
          }
        >
          {/* Drag handle on mobile */}
          {isMobile && (
            <div className="flex justify-center -mt-1 mb-1">
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-600" />
            </div>
          )}

          <SheetHeader className="p-0">
            <SheetTitle className="text-lg font-bold flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                <CalendarDays className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
              </span>
              {selectedEvent ? "Edit Event" : "New Event"}
            </SheetTitle>
            <SheetDescription className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5">
              {selectedEvent
                ? "Update event details or configure a notification."
                : "Add an event to your Google Calendar."}
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSubmit} className="flex-1 flex flex-col gap-5">
            <div className="space-y-4">
              {/* Title */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="title"
                  className="text-xs font-bold uppercase tracking-wider text-zinc-400"
                >
                  Title
                </Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Team Sync"
                  required
                  className="h-11 rounded-xl border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/50"
                />
              </div>

              {/* Time row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Start
                  </Label>
                  <DateTimePicker
                    value={startDate ? parseDateTimeLocalString(startDate) : null}
                    onChange={(d) => {
                      if (d) handleStartDateChange(toDateTimeLocalString(d));
                    }}
                    placeholder="Start date & time"
                    className="w-full justify-start"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> End
                  </Label>
                  <DateTimePicker
                    value={endDate ? parseDateTimeLocalString(endDate) : null}
                    onChange={(d) => {
                      if (d) setEndDate(toDateTimeLocalString(d));
                    }}
                    placeholder="End date & time"
                    className="w-full justify-start"
                  />
                </div>
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="location"
                  className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1"
                >
                  <MapPin className="h-3 w-3" /> Location
                  <span className="normal-case font-normal text-zinc-400 ml-1">(optional)</span>
                </Label>
                <Input
                  id="location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Room 4B or Google Meet link"
                  className="h-11 rounded-xl border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/50"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="description"
                  className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1"
                >
                  <AlignLeft className="h-3 w-3" /> Notes
                  <span className="normal-case font-normal text-zinc-400 ml-1">(optional)</span>
                </Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda, links, or anything useful..."
                  className="rounded-xl border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/50 min-h-[80px] resize-none"
                />
              </div>

              <Separator className="bg-zinc-100 dark:bg-zinc-800" />

              {/* Reminder toggle */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10">
                      <Bell className="h-3.5 w-3.5 text-blue-500" />
                    </span>
                    <Label
                      htmlFor="enableReminder"
                      className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                    >
                      Reminder
                    </Label>
                  </div>
                  <button
                    id="enableReminder"
                    type="button"
                    role="switch"
                    aria-checked={enableReminder}
                    onClick={() => setEnableReminder(!enableReminder)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:ring-offset-2 ${
                      enableReminder ? "bg-emerald-500" : "bg-zinc-200 dark:bg-zinc-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                        enableReminder ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {enableReminder && (
                  <div className="p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/40 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="channel"
                          className="text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                        >
                          Channel
                        </Label>
                        <select
                          id="channel"
                          value={channel}
                          onChange={(e) => setChannel(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-none cursor-pointer"
                        >
                          <option value="both">Web & WhatsApp</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="web">Web Only</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="remindBefore"
                          className="text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                        >
                          Timing
                        </Label>
                        <select
                          id="remindBefore"
                          value={remindBefore}
                          onChange={(e) => setRemindBefore(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-none cursor-pointer"
                        >
                          <option value="5">5 min before</option>
                          <option value="10">10 min before</option>
                          <option value="15">15 min before</option>
                          <option value="30">30 min before</option>
                          <option value="60">1 hr before</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {selectedEvent && (
                <>
                  <Separator className="bg-zinc-100 dark:bg-zinc-800" />
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10">
                        <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                      </span>
                      <Label className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                        Linked Tasks
                      </Label>
                    </div>

                    {(linkedTodos || []).length === 0 ? (
                      <p className="text-xs text-zinc-400 pl-9">No tasks linked to this event.</p>
                    ) : (
                      <div className="space-y-2 pl-1">
                        {(linkedTodos || []).map((todo) => (
                          <div
                            key={todo.id}
                            className="flex items-center gap-2 p-2 rounded-lg border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40"
                          >
                            <button
                              type="button"
                              onClick={() => toggleTaskMutation.mutate(todo.id)}
                              className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border-2 cursor-pointer ${
                                todo.completed
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : "border-zinc-300 dark:border-zinc-600"
                              }`}
                            >
                              {todo.completed && <Check className="h-2.5 w-2.5" />}
                            </button>
                            <span
                              className={`text-xs flex-1 truncate ${
                                todo.completed
                                  ? "line-through text-zinc-400"
                                  : "text-zinc-800 dark:text-zinc-200"
                              }`}
                            >
                              {todo.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteTaskMutation.mutate(todo.id)}
                              className="p-1 text-red-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Input
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Add a task for this event..."
                        className="h-9 text-xs rounded-xl border-zinc-200 dark:border-zinc-800"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={!newTaskTitle.trim() || addTaskMutation.isPending}
                        onClick={() => {
                          const due =
                            selectedEvent?.start instanceof Date
                              ? selectedEvent.start.toISOString()
                              : undefined;
                          addTaskMutation.mutate({
                            title: newTaskTitle.trim(),
                            eventId: selectedEvent.id,
                            dueDate: due,
                          });
                        }}
                        className="h-9 rounded-xl cursor-pointer shrink-0"
                      >
                        {addTaskMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {formError && (
              <p className="text-sm text-red-500 font-medium bg-red-50 dark:bg-red-950/20 px-3 py-2 rounded-xl">
                {formError}
              </p>
            )}

            <SheetFooter className="p-0 mt-auto pt-2 flex flex-col gap-2">
              <Button
                type="submit"
                disabled={isPending}
                className="w-full rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer active:scale-[0.98] transition-all h-11"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : selectedEvent ? (
                  "Save Changes"
                ) : (
                  "Create Event"
                )}
              </Button>

              <div className="flex gap-2">
                <SheetClose
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1 rounded-xl border-zinc-200 dark:border-zinc-800 font-medium cursor-pointer h-10"
                    >
                      Cancel
                    </Button>
                  }
                />
                {selectedEvent && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDelete}
                    disabled={deleteMutation.isPending}
                    className="flex-1 rounded-xl border-red-200 dark:border-red-900/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 font-medium cursor-pointer h-10"
                  >
                    {deleteMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </>
                    )}
                  </Button>
                )}
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
