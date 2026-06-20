"use server";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { reminderRules, sentReminders } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function getReminderRulesAction() {
  try {
    const user = await requireUser();
    const rules = await db.select().from(reminderRules).where(eq(reminderRules.userId, user.id!));
    return { success: true, rules };
  } catch (error: unknown) {
    console.error("Server Action getReminderRulesAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch reminder rules",
    };
  }
}

export async function createReminderRuleAction(data: {
  eventId: string;
  channel: string;
  remindBeforeMinutes: number;
  recurrenceData?: string;
  enabled?: boolean;
}) {
  try {
    const user = await requireUser();

    const rule = await db.transaction(async (tx) => {
      // One rule per event — replace any existing rules for this event
      await tx
        .delete(reminderRules)
        .where(and(eq(reminderRules.userId, user.id!), eq(reminderRules.eventId, data.eventId)));

      // Allow a fresh WhatsApp dispatch when the rule is (re)created
      await tx
        .delete(sentReminders)
        .where(and(eq(sentReminders.userId, user.id!), eq(sentReminders.eventId, data.eventId)));

      const [inserted] = await tx
        .insert(reminderRules)
        .values({
          userId: user.id!,
          eventId: data.eventId,
          channel: data.channel,
          remindBeforeMinutes: data.remindBeforeMinutes,
          recurrenceData: data.recurrenceData || null,
          enabled: data.enabled !== undefined ? data.enabled : true,
        })
        .returning();

      return inserted;
    });

    revalidatePath("/dashboard");
    revalidatePath("/reminders");
    return { success: true, rule };
  } catch (error: unknown) {
    console.error("Server Action createReminderRuleAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create reminder rule",
    };
  }
}

export async function toggleReminderRuleAction(ruleId: string, enabled: boolean) {
  try {
    const user = await requireUser();
    await db
      .update(reminderRules)
      .set({ enabled })
      .where(and(eq(reminderRules.id, ruleId), eq(reminderRules.userId, user.id!)));

    revalidatePath("/dashboard");
    revalidatePath("/reminders");
    return { success: true };
  } catch (error: unknown) {
    console.error("Server Action toggleReminderRuleAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to toggle reminder rule",
    };
  }
}

export async function deleteReminderRuleAction(ruleId: string) {
  try {
    const user = await requireUser();

    await db.transaction(async (tx) => {
      const [rule] = await tx
        .select()
        .from(reminderRules)
        .where(and(eq(reminderRules.id, ruleId), eq(reminderRules.userId, user.id!)))
        .limit(1);

      await tx
        .delete(reminderRules)
        .where(and(eq(reminderRules.id, ruleId), eq(reminderRules.userId, user.id!)));

      if (rule) {
        await tx
          .delete(sentReminders)
          .where(and(eq(sentReminders.userId, user.id!), eq(sentReminders.eventId, rule.eventId)));
      }
    });

    revalidatePath("/dashboard");
    revalidatePath("/reminders");
    return { success: true };
  } catch (error: unknown) {
    console.error("Server Action deleteReminderRuleAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete reminder rule",
    };
  }
}
