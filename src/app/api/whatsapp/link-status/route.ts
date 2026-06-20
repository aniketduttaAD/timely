import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { whatsappLinks, linkCodes } from "@/lib/db/schema";
import { eq, and, desc, isNotNull } from "drizzle-orm";

/**
 * GET /api/whatsapp/link-status
 * Polls the current state of a phone-initiated WhatsApp linking attempt.
 * Returns: { status: "confirmed" | "rejected" | "pending" | "expired" | "no_pending" }
 */
export async function GET() {
  try {
    const user = await requireUser();

    // Already linked?
    const links = await db
      .select()
      .from(whatsappLinks)
      .where(eq(whatsappLinks.userId, user.id!))
      .limit(1);

    if (links.length > 0) {
      return NextResponse.json({ status: "confirmed" });
    }

    // Find the most recent phone-initiated code for this user
    const codes = await db
      .select()
      .from(linkCodes)
      .where(and(eq(linkCodes.userId, user.id!), isNotNull(linkCodes.phoneNumber)))
      .orderBy(desc(linkCodes.expiresAt))
      .limit(1);

    if (codes.length === 0) {
      return NextResponse.json({ status: "no_pending" });
    }

    const code = codes[0];

    if (code.status === "rejected") {
      return NextResponse.json({ status: "rejected" });
    }

    if (code.expiresAt < new Date()) {
      return NextResponse.json({ status: "expired" });
    }

    return NextResponse.json({ status: "pending" });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 401 });
  }
}
