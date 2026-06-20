"use server";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { whatsappLinks, linkCodes } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import {
  canReceiveOutboundReminders,
  normalizePhoneDigits,
  repairMergedDeviceSuffix,
} from "@/lib/whatsapp/service";
import { getWhatsAppBotPhone } from "@/lib/whatsapp/state";

export async function getWhatsAppLinkAction() {
  try {
    const user = await requireUser();
    const links = await db
      .select()
      .from(whatsappLinks)
      .where(eq(whatsappLinks.userId, user.id!))
      .limit(1);

    const link = links[0] || null;
    const botPhone = getWhatsAppBotPhone();
    const phone = link?.whatsappPhoneNumber
      ? repairMergedDeviceSuffix(link.whatsappPhoneNumber)
      : null;

    // Check outbound reminder readiness separately — never let it block the linked status
    let remindersReady = false;
    if (phone) {
      try {
        remindersReady = await canReceiveOutboundReminders(phone);
      } catch {
        // Socket not ready or network error — not critical, just means reminders aren't confirmed yet
      }
    }

    return {
      success: true,
      link: link && phone ? { ...link, whatsappPhoneNumber: phone } : link,
      botPhone,
      remindersReady,
    };
  } catch (error: unknown) {
    console.error("Server Action getWhatsAppLinkAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch WhatsApp link state",
    };
  }
}

/**
 * Generates a 6-char pairing code tied to a specific phone number.
 * The bot will only accept this code if it arrives from that exact number.
 */
export async function requestPhoneLinkCodeAction(rawPhone: string) {
  try {
    const user = await requireUser();

    const digits = normalizePhoneDigits(rawPhone);
    if (digits.length < 7) {
      return {
        success: false as const,
        error: "Please enter a valid phone number with country code.",
      };
    }

    const code = crypto.randomBytes(3).toString("hex").toUpperCase();
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000);

    // Replace any existing codes for this user
    await db.delete(linkCodes).where(eq(linkCodes.userId, user.id!));

    await db.insert(linkCodes).values({
      userId: user.id!,
      code,
      expiresAt,
      phoneNumber: digits,
      status: "pending",
    });

    return {
      success: true as const,
      code,
      expiresAt,
      botPhone: getWhatsAppBotPhone(),
    };
  } catch (error: unknown) {
    console.error("Server Action requestPhoneLinkCodeAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to generate pairing code",
    };
  }
}

export async function unlinkWhatsAppAction() {
  try {
    const user = await requireUser();

    await db.delete(whatsappLinks).where(eq(whatsappLinks.userId, user.id!));

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error: unknown) {
    console.error("Server Action unlinkWhatsAppAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to unlink WhatsApp number",
    };
  }
}
