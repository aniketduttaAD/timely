import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { linkCodes } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import crypto from "crypto";

/**
 * POST /api/whatsapp/link
 * Session-guarded route that generates a 6-character alphanumeric code
 * used to link a user's WhatsApp account. The code expires in 10 minutes.
 */
export async function POST() {
  try {
    // 1. Enforce active authentication
    const user = await requireUser();
    if (!user.id) {
      return NextResponse.json({ error: "Invalid user session" }, { status: 401 });
    }

    // 2. Rate limit: 5 code generations per user per minute
    const rl = checkRateLimit(`${user.id}:whatsapp-link`, 5, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again in a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil((rl.resetMs - Date.now()) / 1000)) },
        }
      );
    }

    // 3. Generate a readable 6-character pairing code
    // We get a random hex string of length 6
    const code = crypto.randomBytes(3).toString("hex").toUpperCase();

    // 4. Set expiration (3 minute TTL)
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000);

    // 5. Save to link_codes table
    await db.insert(linkCodes).values({
      userId: user.id,
      code,
      expiresAt,
    });

    return NextResponse.json({ code, expiresAt });
  } catch (error) {
    console.error("Failed to generate linking code:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
