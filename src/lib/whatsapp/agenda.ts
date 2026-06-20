import { db } from "../db";
import { todos } from "../db/schema";
import { and, eq, desc, like, or, isNull, gte, lte } from "drizzle-orm";
import { listEvents, getCalendarClient } from "../google/calendar";
import type { calendar_v3 } from "googleapis";
import { PAGE_SIZE } from "./session";

export type AgendaEvent = {
  id: string;
  title: string;
  start?: string | null;
  notes?: string | null;
};

export type AgendaTodo = {
  id: string;
  title: string;
  description?: string | null;
  dueDate?: Date | null;
};

export type AgendaBundle = {
  events: AgendaEvent[];
  tasks: AgendaTodo[];
};

export type UnifiedAgendaItem = {
  kind: "event" | "task";
  id: string;
  title: string;
  sortKey: number;
  when: string;
  details?: string | null;
};

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() + 1);
  return x;
}

function mapEvents(items: calendar_v3.Schema$Event[]): AgendaEvent[] {
  return items
    .filter((e) => e.id)
    .map((e) => ({
      id: e.id!,
      title: e.summary || "Untitled",
      start: e.start?.dateTime ?? e.start?.date ?? null,
      notes: e.description?.trim() || null,
    }));
}

function mapTodos(
  rows: {
    id: string;
    title: string;
    description: string | null;
    dueDate: Date | null;
    googleEventId: string | null;
  }[],
  excludeEventIds?: Set<string>
): AgendaTodo[] {
  return rows
    .filter((t) => !t.googleEventId || !excludeEventIds?.has(t.googleEventId))
    .map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      dueDate: t.dueDate,
    }));
}

function formatWhen(startIso?: string | null): string {
  if (!startIso) return "All day";
  return new Date(startIso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDue(due: Date | null | undefined): string {
  if (!due) return "No date";
  return due.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

function eventSortKey(start?: string | null): number {
  if (!start) return Number.MAX_SAFE_INTEGER - 1;
  const t = new Date(start).getTime();
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER - 1;
}

function taskSortKey(dueDate?: Date | null, undatedFallback?: number): number {
  if (dueDate) return dueDate.getTime();
  return undatedFallback ?? Number.MAX_SAFE_INTEGER;
}

export function mergeAgendaItems(bundle: AgendaBundle): UnifiedAgendaItem[] {
  const undatedKey = Number.MAX_SAFE_INTEGER;
  const items: UnifiedAgendaItem[] = [];

  for (const e of bundle.events) {
    items.push({
      kind: "event",
      id: e.id,
      title: e.title,
      sortKey: eventSortKey(e.start),
      when: formatWhen(e.start),
      details: e.notes ?? null,
    });
  }

  for (const t of bundle.tasks) {
    items.push({
      kind: "task",
      id: t.id,
      title: t.title,
      sortKey: taskSortKey(t.dueDate, undatedKey),
      when: formatDue(t.dueDate),
      details: t.description?.trim() || null,
    });
  }

  return items.sort((a, b) => a.sortKey - b.sortKey || a.title.localeCompare(b.title));
}

export async function fetchTodayAgenda(userId: string): Promise<AgendaBundle> {
  const dayStart = startOfDay(new Date());
  const dayEnd = endOfDay(new Date());

  const [rawEvents, rawTodos] = await Promise.all([
    listEvents(userId, dayStart, dayEnd),
    db
      .select()
      .from(todos)
      .where(
        and(
          eq(todos.userId, userId),
          eq(todos.completed, false),
          or(isNull(todos.dueDate), and(gte(todos.dueDate, dayStart), lte(todos.dueDate, dayEnd)))
        )
      )
      .orderBy(desc(todos.createdAt))
      .limit(100),
  ]);

  const events = mapEvents(rawEvents);
  const eventIds = new Set(events.map((e) => e.id));
  const tasks = mapTodos(rawTodos, eventIds);

  return { events, tasks };
}

export async function fetchUpcomingAgenda(userId: string, days = 7): Promise<AgendaBundle> {
  const rangeStart = new Date();
  const rangeEnd = new Date(rangeStart);
  rangeEnd.setDate(rangeEnd.getDate() + days);

  const [rawEvents, datedTodos, undatedTodos] = await Promise.all([
    listEvents(userId, rangeStart, rangeEnd),
    db
      .select()
      .from(todos)
      .where(
        and(
          eq(todos.userId, userId),
          eq(todos.completed, false),
          gte(todos.dueDate, startOfDay(rangeStart)),
          lte(todos.dueDate, rangeEnd)
        )
      )
      .orderBy(desc(todos.dueDate))
      .limit(100),
    db
      .select()
      .from(todos)
      .where(and(eq(todos.userId, userId), eq(todos.completed, false), isNull(todos.dueDate)))
      .orderBy(desc(todos.createdAt))
      .limit(50),
  ]);

  const events = mapEvents(rawEvents);
  const eventIds = new Set(events.map((e) => e.id));
  const dated = mapTodos(datedTodos, eventIds);
  const undated = mapTodos(undatedTodos, eventIds);
  const tasks = [...dated, ...undated];

  return { events, tasks };
}

export async function searchAgenda(userId: string, query: string): Promise<AgendaBundle> {
  const needle = query.trim();
  const calendar = await getCalendarClient(userId);

  const [eventsRes, matchedTodos] = await Promise.all([
    calendar.events.list({
      calendarId: "primary",
      q: needle,
      maxResults: 50,
      singleEvents: true,
      orderBy: "startTime",
    }),
    db
      .select()
      .from(todos)
      .where(
        and(
          eq(todos.userId, userId),
          eq(todos.completed, false),
          or(like(todos.title, `%${needle}%`), like(todos.description, `%${needle}%`))
        )
      )
      .orderBy(desc(todos.createdAt))
      .limit(50),
  ]);

  const events = mapEvents(eventsRes.data.items || []);
  const eventIds = new Set(events.map((e) => e.id));
  const tasks = mapTodos(matchedTodos, eventIds);

  return { events, tasks };
}

function formatItemLine(item: UnifiedAgendaItem, displayIndex: number): string {
  const tag = item.kind === "event" ? "Event" : "Task";
  let line = `${displayIndex}. *[${tag}]* *${item.when}* — ${item.title}`;
  if (item.details) line += `\n   _${clip(item.details, 100)}_`;
  return line;
}

export function formatAgendaPage(
  label: string,
  items: UnifiedAgendaItem[],
  page: number,
  pageSize = PAGE_SIZE
): { text: string; hasMore: boolean; total: number } {
  const total = items.length;
  const start = page * pageSize;
  const slice = items.slice(start, start + pageSize);
  const end = start + slice.length;
  const hasMore = end < total;

  const parts: string[] = [`*${label}* (${start + 1}–${end} of ${total})`, ""];

  if (slice.length === 0) {
    parts.push("_No items on this page._");
  } else {
    parts.push(slice.map((item, i) => formatItemLine(item, start + i + 1)).join("\n"));
  }

  if (hasMore) {
    parts.push("", "_Send *more* or *view more* for the next page._");
  } else if (total > pageSize) {
    parts.push("", "_End of list._");
  }

  return { text: parts.join("\n"), hasMore, total };
}

export function formatPickList(
  action: "delete_todo" | "delete_event" | "done",
  options: { title: string; kind: "event" | "task" }[]
): string {
  const verb = action === "done" ? "mark done" : action === "delete_todo" ? "delete" : "delete";
  const noun = action === "delete_event" ? "event" : "task";

  const lines = options.map((o, i) => {
    const tag = o.kind === "event" ? "Event" : "Task";
    return `${i + 1}. *[${tag}]* ${o.title}`;
  });

  return (
    `Found ${options.length} matching ${noun}${options.length === 1 ? "" : "s"}. Reply *1*–*${options.length}* to ${verb}:\n\n` +
    lines.join("\n")
  );
}
