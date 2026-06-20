import { EVENT_FORMAT_HELP } from "./parse-formats";

/** Link codes are 6-char hex from crypto.randomBytes(3).toString("hex") */
export const LINK_CODE_RE = /^[0-9A-Fa-f]{6}$/;

export const LINK_CODE_HINT =
  "Send the *6-character code* from your Timely dashboard (e.g. `A1B2C3`).";

export function onboardingUnlinked(): string {
  return (
    "👋 *Welcome to Timely*\n\n" +
    "Connect WhatsApp to view and manage your calendar and tasks.\n\n" +
    "*To link:*\n" +
    "1. Open Timely → *Connect WA*\n" +
    "2. Enter your phone number\n" +
    "3. Send the 6-character code here\n\n" +
    LINK_CODE_HINT
  );
}

export function onboardingLinked(): string {
  return (
    "✅ *You're connected to Timely!*\n\n" +
    "Send *help* for all commands, or try:\n" +
    "• *today* — events + tasks for today\n" +
    "• *todo Buy milk* — add a task\n" +
    "• *event* — add a calendar event _(format guide)_"
  );
}

export function fullHelp(): string {
  return (
    "ℹ️ *Timely — WhatsApp commands*\n\n" +
    "*View (events + tasks combined)*\n" +
    "• *today* — today's agenda\n" +
    "• *upcoming* — next 7 days _(or `upcoming 30` for 30 days)_\n" +
    "• *search water* — find events & tasks\n" +
    "• *more* / *view more* — next page after a list\n\n" +
    "*Add*\n" +
    "• *event …* — calendar event\n" +
    "• *todo …* / *note …* — add a task\n\n" +
    "*Manage*\n" +
    "• *done milk* — mark a task done _(reply 1–5)_\n" +
    "• *delete todo milk* — remove a task _(reply 1–5)_\n" +
    "• *delete event sync* — remove an event _(reply 1–5)_\n\n" +
    "*Examples*\n" +
    "`today`\n" +
    "`upcoming 14`\n" +
    "`search team`\n" +
    "`todo Call dentist`\n" +
    "`event Standup | 20/06/2026 | 10:00 | 11:00 | Zoom`\n" +
    "`event Team sync tomorrow at 3pm`\n" +
    "`delete todo milk` → then reply `1`\n\n" +
    "*Event format*\n" +
    "`event Title | DD/MM/YYYY | HH:MM | end | notes`\n" +
    "• Title, date, start time — *required*\n" +
    "• End time, notes — *optional*\n" +
    "• Or use quick text: `event Meeting tomorrow at 9am`\n\n" +
    "*Lists*\n" +
    "• Shows 10 items per message\n" +
    "• Send *more* when you see “next page”\n" +
    "• After delete/done search, reply with the number shown"
  );
}

export function linkCodeInvalid(): string {
  return (
    "❌ *Invalid or expired code.*\n\n" +
    "Generate a fresh code in Timely → *Connect WA*.\n" +
    LINK_CODE_HINT
  );
}

export function linkCodeWrongPhone(): string {
  return (
    "❌ This code was issued for a *different phone number*.\n\n" +
    "Generate a new code with the correct number in the dashboard."
  );
}

export function todayEmpty(): string {
  return (
    "☀️ *Nothing for today.*\n\n" +
    "No calendar events or open tasks.\n\n" +
    "• *todo Buy milk* — add a task\n" +
    "• *event Standup tomorrow at 10am* — add to calendar\n" +
    "• *upcoming* — see the next 7 days"
  );
}

export function upcomingEmpty(days: number): string {
  return (
    `📆 *Nothing in the next ${days} days.*\n\n` +
    "• *todo …* / *note …* — add a task\n" +
    "• *event* — add to calendar _(send alone for format)_\n" +
    "• *today* — check today again"
  );
}

export function searchEmpty(query: string): string {
  return (
    `🔍 *No results for "${query}".*\n\n` + "Try another keyword, or send *today* / *upcoming*."
  );
}

export function searchPrompt(): string {
  return "🔍 *Search events & tasks*\n\n" + "Example: `search water` or `search meeting`";
}

export function deleteTodoUsage(): string {
  return "Usage: `delete todo milk` — finds up to 5 matches, then reply with a number.";
}

export function deleteEventUsage(): string {
  return "Usage: `delete event team sync` — finds up to 5 matches, then reply with a number.";
}

export function doneUsage(): string {
  return "Usage: `done milk` — finds up to 5 tasks, then reply with a number.";
}

export function todoUsage(kind: "todo" | "note"): string {
  return kind === "note"
    ? "📝 *Add a note*\n\nExample: `note Call dentist`"
    : "📋 *Add a task*\n\nExample: `todo Buy groceries`";
}

export function pickNotFound(
  action: "delete_todo" | "delete_event" | "done",
  query: string
): string {
  const noun = action === "delete_event" ? "events" : "tasks";
  const cmd =
    action === "done" ? "done" : action === "delete_todo" ? "delete todo" : "delete event";
  return `❌ No ${noun} matching "${query}". Try *${cmd}* with another keyword.`;
}

export function pickInvalidNumber(max: number): string {
  return `❌ Reply with a number from *1* to *${max}*.`;
}

export function pagerEnd(): string {
  return "📄 *End of list.* Send *today*, *upcoming*, or *search* to start a new list.";
}

export function pagerNone(): string {
  return "📄 No list to continue. Send *today*, *upcoming*, or *search keyword* first.";
}

export function unknownCommand(): string {
  return "🤔 I didn't recognize that. Send *help* for all commands.";
}

export { EVENT_FORMAT_HELP };
