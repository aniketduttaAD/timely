export type FieldError = "format" | "title" | "date" | "time" | "notes" | "remind_before";

export type ParsedScheduledItem = {
  title: string;
  start: Date;
  end: Date;
  notes: string | null;
  minutesBefore?: number;
};

export type ParseFailure = {
  ok: false;
  field: FieldError;
  message: string;
  example: string;
};

export type ParseSuccess = {
  ok: true;
  data: ParsedScheduledItem;
};

export type ParseResult = ParseSuccess | ParseFailure;

export const EVENT_FORMAT_HELP =
  "📅 *Add a calendar event*\n\n" +
  "*Structured format* (use | separators):\n" +
  "`event Title | DD/MM/YYYY | HH:MM | HH:MM | notes`\n\n" +
  "• *Title* — required\n" +
  "• *Date* — DD/MM/YYYY (e.g. 20/06/2026)\n" +
  "• *Start* — HH:MM 24-hour (e.g. 14:30)\n" +
  "• *End* — optional (default +1 hour)\n" +
  "• *Notes* — optional\n\n" +
  "Example:\n" +
  "`event Team sync | 20/06/2026 | 14:30 | 15:30 | Zoom link`\n\n" +
  "*Quick format:*\n" +
  "`event Team standup tomorrow at 3pm`";

export const REMIND_FORMAT_HELP =
  "🔔 *Add event + WhatsApp reminder*\n\n" +
  "*Structured format* (use | separators):\n" +
  "`remind Title | DD/MM/YYYY | HH:MM | minutes_before | notes`\n\n" +
  "• *Title* — required\n" +
  "• *Date* — DD/MM/YYYY\n" +
  "• *Time* — HH:MM 24-hour\n" +
  "• *Minutes before* — e.g. 15\n" +
  "• *Notes* — optional\n\n" +
  "Example:\n" +
  "`remind Interview | 21/06/2026 | 09:00 | 30 | Bring resume`\n\n" +
  "*Quick format:*\n" +
  "`remind Drink water at 9am` or `remind Call mom tomorrow at 6pm`";

export const UPDATE_EVENT_FORMAT_HELP =
  "✏️ *Update event format*:\n" +
  "`update event search term | Title | DD/MM/YYYY | HH:MM | HH:MM | notes`\n\n" +
  "Use a word from the event name, or the list number from *search*.\n\n" +
  "Example:\n" +
  "`update event team sync | Team standup | 20/06/2026 | 15:00 | 15:30 | Room A`";

const TIME_RE = /^(\d{1,2}):(\d{2})$/;
const DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function failure(field: FieldError, message: string, example: string): ParseFailure {
  return { ok: false, field, message, example };
}

function parseDatePart(raw: string): Date | null {
  const m = raw.trim().match(DATE_RE);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const year = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

function parseTimePart(raw: string): { hours: number; minutes: number } | null {
  const m = raw.trim().match(TIME_RE);
  if (!m) return null;
  const hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

function isTimePart(raw: string): boolean {
  return TIME_RE.test(raw.trim());
}

function combineDateAndTime(date: Date, time: { hours: number; minutes: number }): Date {
  const d = new Date(date);
  d.setHours(time.hours, time.minutes, 0, 0);
  return d;
}

function validateNotes(notes: string | null): string | null {
  if (!notes) return null;
  if (notes.length > 500) return null;
  return notes;
}

export function formatFieldError(field: FieldError, detail: string, example: string): string {
  const labels: Record<FieldError, string> = {
    format: "Format error",
    title: "Title error",
    date: "Date error",
    time: "Time error",
    notes: "Notes error",
    remind_before: "Reminder timing error",
  };
  return `❌ *${labels[field]}*\n${detail}\n\n` + `Resend using this format:\n${example}`;
}

export function parsePipeEventBody(input: string, kind: "event" | "remind"): ParseResult {
  const parts = input
    .split("|")
    .map((p) => p.trim())
    .filter((p, i, arr) => !(p === "" && i === arr.length - 1));

  const example =
    kind === "event"
      ? "event Team sync | 20/06/2026 | 14:30 | 15:30 | optional notes"
      : "remind Interview | 21/06/2026 | 09:00 | 15 | optional notes";

  const minParts = kind === "event" ? 3 : 4;
  if (parts.length < minParts) {
    return failure("format", `Expected at least ${minParts} parts separated by |`, example);
  }

  const title = parts[0];
  if (!title) {
    return failure("title", "Title cannot be empty.", example);
  }
  if (title.length > 200) {
    return failure("title", "Title is too long (max 200 characters).", example);
  }

  const datePart = parseDatePart(parts[1]);
  if (!datePart) {
    return failure("date", "Use DD/MM/YYYY (example: 20/06/2026).", example);
  }

  const startTime = parseTimePart(parts[2]);
  if (!startTime) {
    return failure("time", "Use HH:MM in 24-hour format (example: 14:30).", example);
  }

  const start = combineDateAndTime(datePart, startTime);
  let end = new Date(start.getTime() + 60 * 60 * 1000);
  let notes: string | null = null;
  let minutesBefore = 15;

  if (kind === "event") {
    if (parts[3]) {
      if (isTimePart(parts[3])) {
        const endTime = parseTimePart(parts[3]);
        if (!endTime) {
          return failure("time", "End time must be HH:MM (example: 15:30).", example);
        }
        end = combineDateAndTime(datePart, endTime);
        if (end <= start) {
          return failure("time", "End time must be after start time.", example);
        }
        notes = validateNotes(parts.slice(4).join(" | ").trim() || null);
      } else {
        notes = validateNotes(parts.slice(3).join(" | ").trim() || null);
      }
    }
  } else {
    const minsRaw = parts[3];
    const mins = parseInt(minsRaw, 10);
    if (!Number.isFinite(mins) || mins < 0 || mins > 7 * 24 * 60) {
      return failure("remind_before", "Minutes before must be a number (example: 15).", example);
    }
    minutesBefore = mins;
    notes = validateNotes(parts.slice(4).join(" | ").trim() || null);
  }

  if (notes === null && parts.some((p, i) => i >= (kind === "event" ? 3 : 4) && p.length > 500)) {
    return failure("notes", "Notes are too long (max 500 characters).", example);
  }

  return {
    ok: true,
    data: { title, start, end, notes, minutesBefore },
  };
}

/** Parses quick-format event/remind bodies (e.g. "Team standup tomorrow at 3pm"). */
export function parseQuickScheduleBody(input: string) {
  const now = new Date();
  const start = new Date(now);
  const durationMinutes = 30;
  let minutesBefore = 15;
  let text = input.trim();

  const inRegex = /\bin\s+(\d+)\s*(minute|min|hour|hr|day|d)s?\b/i;
  const inMatch = text.match(inRegex);
  if (inMatch) {
    const num = parseInt(inMatch[1], 10);
    const unit = inMatch[2].toLowerCase();
    if (unit.startsWith("min")) start.setMinutes(start.getMinutes() + num);
    else if (unit.startsWith("hou") || unit.startsWith("hr"))
      start.setHours(start.getHours() + num);
    else if (unit.startsWith("day") || unit.startsWith("d")) start.setDate(start.getDate() + num);
    text = text.replace(inRegex, "").replace(/\s+/g, " ").trim();
  }

  const tomorrowRegex = /\btomorrow\b/i;
  if (tomorrowRegex.test(text)) {
    start.setDate(start.getDate() + 1);
    text = text.replace(tomorrowRegex, "").replace(/\s+/g, " ").trim();
  }

  const atRegex = /\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  const atMatch = text.match(atRegex);
  if (atMatch) {
    let hours = parseInt(atMatch[1], 10);
    const minutes = atMatch[2] ? parseInt(atMatch[2], 10) : 0;
    const ampm = atMatch[3] ? atMatch[3].toLowerCase() : null;
    if (ampm === "pm" && hours < 12) hours += 12;
    if (ampm === "am" && hours === 12) hours = 0;
    start.setHours(hours, minutes, 0, 0);
    text = text.replace(atRegex, "").replace(/\s+/g, " ").trim();
  }

  const beforeRegex = /\b(\d+)\s*(m|minute|min|h|hour|hr)s?\s+before\b/i;
  const beforeMatch = text.match(beforeRegex);
  if (beforeMatch) {
    const num = parseInt(beforeMatch[1], 10);
    const unit = beforeMatch[2].toLowerCase();
    minutesBefore = unit.startsWith("m") ? num : num * 60;
    text = text.replace(beforeRegex, "").replace(/\s+/g, " ").trim();
  }

  if (start < now && !inMatch && !tomorrowRegex.test(input)) {
    start.setDate(start.getDate() + 1);
  }

  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  return { title: text || "Quick Task", start, end, minutesBefore };
}
