import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getCalendarClient } from "@/lib/google/calendar";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function searchGoogleEvents(userId: string, query: string) {
  const calendar = await getCalendarClient(userId);

  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

  const calendarRes = await calendar.events
    .list({
      calendarId: "primary",
      q: query,
      timeMin: oneYearAgo.toISOString(),
      singleEvents: true,
      maxResults: 10,
    })
    .catch((err) => {
      console.error("Google Calendar search failed:", err);
      return { data: { items: [] } };
    });

  return (calendarRes.data?.items || []).map((event) => ({
    type: "event" as const,
    id: event.id,
    title: event.summary || "No Title",
    start: event.start?.dateTime || event.start?.date,
    end: event.end?.dateTime || event.end?.date,
    location: event.location || null,
    description: event.description || null,
  }));
}

/**
 * GET /api/search?q=<query>
 * Authenticated API route that searches the user's Google Calendar.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rl = checkRateLimit(`${user.id}:search`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again in a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil((rl.resetMs - Date.now()) / 1000)) },
        }
      );
    }

    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || "").slice(0, 200);

    if (!query.trim()) {
      return NextResponse.json({ results: [] });
    }

    const results = await searchGoogleEvents(user.id, query);
    return NextResponse.json({ results });
  } catch (error: unknown) {
    console.error("Search API endpoint error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
