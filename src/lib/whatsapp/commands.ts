import { db } from "../db";
import { whatsappLinks, linkCodes, reminderRules, todos } from "../db/schema";
import { eq, and, gt, desc, like, or } from "drizzle-orm";
import {
  sendWhatsAppMessage,
  whatsappIdsMatch,
  normalizeWhatsAppDigits,
  repairMergedDeviceSuffix,
} from "./service";
import { createEvent, getCalendarClient, deleteEvent } from "../google/calendar";
import {
  EVENT_FORMAT_HELP,
  formatFieldError,
  parsePipeEventBody,
  parseQuickScheduleBody,
} from "./parse-formats";
import {
  fetchTodayAgenda,
  fetchUpcomingAgenda,
  searchAgenda,
  mergeAgendaItems,
  formatAgendaPage,
  formatPickList,
} from "./agenda";
import {
  LINK_CODE_RE,
  deleteEventUsage,
  deleteTodoUsage,
  doneUsage,
  fullHelp,
  linkCodeInvalid,
  linkCodeWrongPhone,
  onboardingLinked,
  onboardingUnlinked,
  pagerEnd,
  pagerNone,
  pickInvalidNumber,
  pickNotFound,
  searchEmpty,
  searchPrompt,
  todayEmpty,
  todoUsage,
  upcomingEmpty,
  unknownCommand,
} from "./copy";
import {
  PICK_SIZE,
  advancePager,
  clearPendingPick,
  getPager,
  getPendingPick,
  isMoreCommand,
  isPickReply,
  resolvePick,
  setPager,
  setPendingPick,
} from "./session";

const REPLY = { isReply: true as const };

const UPCOMING_DAYS_MAX = 90;
const UPCOMING_DAYS_DEFAULT = 7;

const RESERVED_WORDS = new Set([
  "search",
  "delete",
  "help",
  "today",
  "hello",
  "event",
  "done",
  "note",
  "task",
  "more",
  "start",
]);

function looksLikeLinkCode(msg: string): boolean {
  if (!LINK_CODE_RE.test(msg)) return false;
  if (RESERVED_WORDS.has(msg.toLowerCase())) return false;
  return true;
}

function parseExplicitLinkCode(msg: string): string | null {
  const explicit = msg.match(/^(?:!link|\/link)\s+([0-9A-Fa-f]{6})$/i);
  return explicit ? explicit[1].toUpperCase() : null;
}

function parseCommand(msg: string): { cmd: string; args: string } {
  const trimmed = msg.trim();
  const lower = trimmed.toLowerCase();

  const prefixes = ["delete event", "delete todo", "del todo", "view more"] as const;

  for (const prefix of prefixes) {
    if (lower === prefix) return { cmd: prefix, args: "" };
    if (lower.startsWith(`${prefix} `)) {
      return { cmd: prefix, args: trimmed.slice(prefix.length).trim() };
    }
  }

  const first = lower.split(/\s+/)[0] ?? "";
  const firstLen = trimmed.indexOf(" ");
  return {
    cmd: first,
    args: firstLen === -1 ? "" : trimmed.slice(firstLen).trim(),
  };
}

function parseUpcomingDays(args: string): number {
  if (!args.trim()) return UPCOMING_DAYS_DEFAULT;
  const n = parseInt(args.trim(), 10);
  if (!Number.isFinite(n) || n < 1) return UPCOMING_DAYS_DEFAULT;
  return Math.min(n, UPCOMING_DAYS_MAX);
}

function tryNaturalLanguageEvent(args: string) {
  const cleaned = args.replace(/^(to\s+)/i, "").trim();
  if (!cleaned) return null;
  const nl = parseQuickScheduleBody(cleaned);
  return {
    title: nl.title,
    start: nl.start,
    end: nl.end,
    notes: null as string | null,
  };
}

async function phoneKey(fromPhoneNumber: string): Promise<string> {
  return repairMergedDeviceSuffix(await normalizeWhatsAppDigits(fromPhoneNumber));
}

async function deleteReminderRulesForEvent(userId: string, eventId: string) {
  await db
    .delete(reminderRules)
    .where(and(eq(reminderRules.userId, userId), eq(reminderRules.eventId, eventId)));
}

function buildEventPayload(data: { title: string; start: Date; end: Date; notes: string | null }) {
  return {
    summary: data.title,
    description: data.notes ?? undefined,
    start: { dateTime: data.start.toISOString() },
    end: { dateTime: data.end.toISOString() },
  };
}

function formatEventWhen(startIso?: string | null): string {
  if (!startIso) return "All day";
  return new Date(startIso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function sendAgendaFirstPage(
  fromPhoneNumber: string,
  key: string,
  label: string,
  kind: "today" | "upcoming" | "search",
  items: ReturnType<typeof mergeAgendaItems>,
  meta?: { days?: number; query?: string }
) {
  setPager(key, { kind, items, page: 0, label, meta });
  const { text } = formatAgendaPage(label, items, 0);
  await sendWhatsAppMessage(fromPhoneNumber, text, REPLY);
}

async function handlePendingPick(
  fromPhoneNumber: string,
  userId: string,
  key: string,
  pickIndex: number
): Promise<boolean> {
  const pick = getPendingPick(key);
  if (!pick) return false;

  const option = resolvePick(key, pickIndex);
  if (!option) {
    await sendWhatsAppMessage(fromPhoneNumber, pickInvalidNumber(pick.options.length), REPLY);
    return true;
  }

  clearPendingPick(key);

  if (pick.action === "done") {
    const [updated] = await db
      .update(todos)
      .set({ completed: true, completedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(todos.id, option.id), eq(todos.userId, userId)))
      .returning();
    await sendWhatsAppMessage(
      fromPhoneNumber,
      `✅ Done: *${updated?.title ?? option.title}*`,
      REPLY
    );
    return true;
  }

  if (pick.action === "delete_todo") {
    const [deleted] = await db
      .delete(todos)
      .where(and(eq(todos.id, option.id), eq(todos.userId, userId)))
      .returning();
    await sendWhatsAppMessage(
      fromPhoneNumber,
      `🗑 Deleted task: *${deleted?.title ?? option.title}*`,
      REPLY
    );
    return true;
  }

  try {
    await deleteReminderRulesForEvent(userId, option.id);
    await deleteEvent(userId, option.id);
    await sendWhatsAppMessage(fromPhoneNumber, `🗑 Deleted event: *${option.title}*`, REPLY);
  } catch {
    await sendWhatsAppMessage(fromPhoneNumber, "❌ Event not found.", REPLY);
  }
  return true;
}

async function startTodoPick(
  fromPhoneNumber: string,
  key: string,
  userId: string,
  action: "delete_todo" | "done",
  query: string
) {
  const rows = await db
    .select()
    .from(todos)
    .where(
      and(
        eq(todos.userId, userId),
        eq(todos.completed, false),
        or(like(todos.title, `%${query}%`), like(todos.description, `%${query}%`))
      )
    )
    .orderBy(desc(todos.createdAt))
    .limit(PICK_SIZE);

  if (rows.length === 0) {
    await sendWhatsAppMessage(fromPhoneNumber, pickNotFound(action, query), REPLY);
    return;
  }

  const options = rows.map((r) => ({ id: r.id, title: r.title, kind: "task" as const }));
  setPendingPick(key, { action, options });
  await sendWhatsAppMessage(fromPhoneNumber, formatPickList(action, options), REPLY);
}

async function startEventDeletePick(
  fromPhoneNumber: string,
  key: string,
  userId: string,
  query: string
) {
  const calendar = await getCalendarClient(userId);
  const res = await calendar.events.list({
    calendarId: "primary",
    q: query,
    maxResults: PICK_SIZE,
    singleEvents: true,
    orderBy: "startTime",
  });

  const hits = res.data.items?.filter((e) => e.id) ?? [];
  if (hits.length === 0) {
    await sendWhatsAppMessage(fromPhoneNumber, pickNotFound("delete_event", query), REPLY);
    return;
  }

  const options = hits.map((e) => ({
    id: e.id!,
    title: e.summary || "Untitled",
    kind: "event" as const,
  }));

  setPendingPick(key, { action: "delete_event", options });
  await sendWhatsAppMessage(fromPhoneNumber, formatPickList("delete_event", options), REPLY);
}

/**
 * Routes and handles incoming WhatsApp message commands.
 */
export async function handleWhatsAppMessage(fromPhoneNumber: string, text: string): Promise<void> {
  const cleanMsg = text.trim();

  const allLinks = await db.select().from(whatsappLinks);
  const matchedLinks: typeof allLinks = [];
  for (const link of allLinks) {
    if (await whatsappIdsMatch(link.whatsappPhoneNumber, fromPhoneNumber)) {
      matchedLinks.push(link);
    }
  }

  const isLinked = matchedLinks.length > 0;

  const explicitCode = parseExplicitLinkCode(cleanMsg);
  const bareCode =
    !isLinked && !explicitCode && looksLikeLinkCode(cleanMsg) ? cleanMsg.toUpperCase() : null;
  const linkCode = explicitCode ?? bareCode;

  if (linkCode) {
    const matchingCodes = await db
      .select()
      .from(linkCodes)
      .where(and(eq(linkCodes.code, linkCode), gt(linkCodes.expiresAt, new Date())))
      .limit(1);

    const activeCode = matchingCodes[0];
    if (!activeCode) {
      await sendWhatsAppMessage(fromPhoneNumber, linkCodeInvalid(), REPLY);
      return;
    }

    if (activeCode.phoneNumber) {
      const senderDigits = repairMergedDeviceSuffix(await normalizeWhatsAppDigits(fromPhoneNumber));
      const numberMatches = await whatsappIdsMatch(activeCode.phoneNumber, senderDigits);
      if (!numberMatches) {
        await sendWhatsAppMessage(fromPhoneNumber, linkCodeWrongPhone(), REPLY);
        return;
      }
    }

    const phoneDigits = repairMergedDeviceSuffix(await normalizeWhatsAppDigits(fromPhoneNumber));
    if (!phoneDigits) {
      await sendWhatsAppMessage(fromPhoneNumber, "❌ Could not read your WhatsApp number.", REPLY);
      return;
    }

    const sock = (await import("./state")).getWhatsAppSocket();
    if (sock) {
      const pnJid = `${phoneDigits}@s.whatsapp.net`;
      const check = await sock.onWhatsApp(pnJid);
      if (!check?.[0]?.exists) {
        await sendWhatsAppMessage(
          fromPhoneNumber,
          `❌ Could not verify +${phoneDigits} on WhatsApp.`,
          REPLY
        );
        return;
      }
    }

    await db
      .insert(whatsappLinks)
      .values({ userId: activeCode.userId, whatsappPhoneNumber: phoneDigits })
      .onConflictDoUpdate({
        target: whatsappLinks.userId,
        set: { whatsappPhoneNumber: phoneDigits, linkedAt: new Date() },
      });

    await db.delete(linkCodes).where(eq(linkCodes.id, activeCode.id));

    await sendWhatsAppMessage(fromPhoneNumber, onboardingLinked(), REPLY);
    await sendWhatsAppMessage(fromPhoneNumber, fullHelp(), REPLY);
    return;
  }

  if (!isLinked) {
    await sendWhatsAppMessage(fromPhoneNumber, onboardingUnlinked(), REPLY);
    return;
  }

  const userId = matchedLinks[0].userId;
  const key = await phoneKey(fromPhoneNumber);

  const pickIndex = isPickReply(cleanMsg);
  if (pickIndex !== null && getPendingPick(key)) {
    await handlePendingPick(fromPhoneNumber, userId, key, pickIndex);
    return;
  }

  if (isMoreCommand(cleanMsg)) {
    const next = advancePager(key);
    if (!next) {
      const pager = getPager(key);
      await sendWhatsAppMessage(fromPhoneNumber, pager ? pagerEnd() : pagerNone(), REPLY);
      return;
    }
    const { text: body } = formatAgendaPage(next.label, next.items, next.page);
    await sendWhatsAppMessage(fromPhoneNumber, body, REPLY);
    return;
  }

  const { cmd, args } = parseCommand(cleanMsg);

  try {
    if (cmd === "help" || cmd === "hi" || cmd === "hello" || cmd === "start") {
      await sendWhatsAppMessage(fromPhoneNumber, fullHelp(), REPLY);
      return;
    }

    if (cmd === "today") {
      const bundle = await fetchTodayAgenda(userId);
      const items = mergeAgendaItems(bundle);
      if (items.length === 0) {
        await sendWhatsAppMessage(fromPhoneNumber, todayEmpty(), REPLY);
        return;
      }
      await sendAgendaFirstPage(fromPhoneNumber, key, "☀️ Today", "today", items);
      return;
    }

    if (cmd === "upcoming") {
      const days = parseUpcomingDays(args);
      const bundle = await fetchUpcomingAgenda(userId, days);
      const items = mergeAgendaItems(bundle);
      if (items.length === 0) {
        await sendWhatsAppMessage(fromPhoneNumber, upcomingEmpty(days), REPLY);
        return;
      }
      const label = days === 7 ? "📆 Upcoming 7 days" : `📆 Upcoming ${days} days`;
      await sendAgendaFirstPage(fromPhoneNumber, key, label, "upcoming", items, { days });
      return;
    }

    if (cmd === "search") {
      if (!args) {
        await sendWhatsAppMessage(fromPhoneNumber, searchPrompt(), REPLY);
        return;
      }
      const bundle = await searchAgenda(userId, args);
      const items = mergeAgendaItems(bundle);
      if (items.length === 0) {
        await sendWhatsAppMessage(fromPhoneNumber, searchEmpty(args), REPLY);
        return;
      }
      await sendAgendaFirstPage(fromPhoneNumber, key, `🔍 Results for "${args}"`, "search", items, {
        query: args,
      });
      return;
    }

    if (cmd === "event") {
      if (!args) {
        await sendWhatsAppMessage(fromPhoneNumber, EVENT_FORMAT_HELP, REPLY);
        return;
      }

      let eventData: {
        title: string;
        start: Date;
        end: Date;
        notes: string | null;
      } | null = null;

      if (args.includes("|")) {
        const parsed = parsePipeEventBody(args, "event");
        if (!parsed.ok) {
          await sendWhatsAppMessage(
            fromPhoneNumber,
            formatFieldError(parsed.field, parsed.message, parsed.example),
            REPLY
          );
          return;
        }
        eventData = parsed.data;
      } else {
        eventData = tryNaturalLanguageEvent(args);
      }

      if (!eventData) {
        await sendWhatsAppMessage(fromPhoneNumber, EVENT_FORMAT_HELP, REPLY);
        return;
      }

      await createEvent(userId, buildEventPayload(eventData));
      const when = formatEventWhen(eventData.start.toISOString());
      await sendWhatsAppMessage(
        fromPhoneNumber,
        `📅 Created: *${eventData.title}* on *${when}*`,
        REPLY
      );
      return;
    }

    if (cmd === "todo" || cmd === "task" || cmd === "note") {
      if (!args) {
        await sendWhatsAppMessage(
          fromPhoneNumber,
          todoUsage(cmd === "note" ? "note" : "todo"),
          REPLY
        );
        return;
      }

      const title = args.trim();
      if (title.length > 300) {
        await sendWhatsAppMessage(
          fromPhoneNumber,
          "❌ Task text is too long (max 300 characters).",
          REPLY
        );
        return;
      }

      await db.insert(todos).values({
        userId,
        title,
        dueDate: null,
        googleEventId: null,
        updatedAt: new Date(),
      });

      await sendWhatsAppMessage(fromPhoneNumber, `✅ Added: *${title}*`, REPLY);
      return;
    }

    if (cmd === "delete todo" || cmd === "del todo") {
      if (!args) {
        await sendWhatsAppMessage(fromPhoneNumber, deleteTodoUsage(), REPLY);
        return;
      }
      await startTodoPick(fromPhoneNumber, key, userId, "delete_todo", args);
      return;
    }

    if (cmd === "delete event") {
      if (!args) {
        await sendWhatsAppMessage(fromPhoneNumber, deleteEventUsage(), REPLY);
        return;
      }
      await startEventDeletePick(fromPhoneNumber, key, userId, args);
      return;
    }

    if (cmd === "done") {
      if (!args) {
        await sendWhatsAppMessage(fromPhoneNumber, doneUsage(), REPLY);
        return;
      }
      await startTodoPick(fromPhoneNumber, key, userId, "done", args);
      return;
    }

    await sendWhatsAppMessage(fromPhoneNumber, unknownCommand(), REPLY);
  } catch (error) {
    console.error("WhatsApp command error:", error);
    await sendWhatsAppMessage(fromPhoneNumber, "❌ Something went wrong. Please try again.", REPLY);
  }
}

export { parseQuickScheduleBody } from "./parse-formats";
