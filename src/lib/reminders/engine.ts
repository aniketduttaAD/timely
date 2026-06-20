import { db } from "../db";
import { users, reminderRules, sentReminders, whatsappLinks } from "../db/schema";
import { eq, and } from "drizzle-orm";
import { listEvents } from "../google/calendar";
import {
  sendWhatsAppMessage,
  canReceiveOutboundReminders,
  repairMergedDeviceSuffix,
} from "../whatsapp/service";
import { getWhatsAppBotPhone } from "../whatsapp/state";
import { sendWebPushToUser } from "../push/service";

/**
 * Runs the background reminder engine.
 * Iterates through all users, retrieves their upcoming events, checks for active reminder rules,
 * dedupes them against the sent_reminders log, and dispatches alerts via WhatsApp/Web.
 */
export async function runReminderEngine(): Promise<void> {
  // Only iterate users who have at least one enabled reminder rule.
  // This avoids a full `SELECT * FROM user` scan every minute.
  const activeUserRows = await db
    .selectDistinct({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .innerJoin(
      reminderRules,
      and(eq(reminderRules.userId, users.id), eq(reminderRules.enabled, true))
    );

  const now = new Date();
  const sixtyMinutesLater = new Date(now.getTime() + 60 * 60 * 1000);

  if (activeUserRows.length === 0) return;

  console.log(
    `[Reminder Engine] Tick at ${now.toISOString()}, checking ${activeUserRows.length} user(s) with active rules`
  );

  for (const user of activeUserRows) {
    try {
      const events = await listEvents(user.id, now, sixtyMinutesLater);
      console.log(`[Reminder Engine] User ${user.id}: ${events.length} event(s) in next 60 min`);

      if (events.length === 0) continue;

      const rules = await db
        .select()
        .from(reminderRules)
        .where(and(eq(reminderRules.userId, user.id), eq(reminderRules.enabled, true)));

      if (rules.length === 0) {
        console.log(`[Reminder Engine] User ${user.id}: no active reminder rules`);
        continue;
      }

      const rulesMap = new Map(rules.map((rule) => [rule.eventId, rule]));

      for (const event of events) {
        if (!event.id) continue;

        const rule = rulesMap.get(event.id);
        if (!rule) continue;

        const startStr = event.start?.dateTime || event.start?.date;
        if (!startStr) continue;

        const startTime = new Date(startStr);
        const triggerTime = new Date(startTime.getTime() - rule.remindBeforeMinutes * 60 * 1000);

        if (now < triggerTime) {
          console.log(
            `[Reminder Engine] "${event.summary}" not due yet (triggers ${triggerTime.toISOString()})`
          );
          continue;
        }

        if (now >= startTime) {
          console.log(
            `[Reminder Engine] "${event.summary}" already started at ${startTime.toISOString()}`
          );
          continue;
        }

        const alreadySent = await db
          .select()
          .from(sentReminders)
          .where(and(eq(sentReminders.userId, user.id), eq(sentReminders.eventId, event.id)))
          .limit(1);

        if (alreadySent.length > 0) {
          const remindedAt = alreadySent[0].remindedAt;
          // Skip only if we already sent for this reminder window (same schedule)
          if (remindedAt >= triggerTime && remindedAt < startTime) {
            console.log(
              `[Reminder Engine] "${event.summary}" already notified at ${remindedAt.toISOString()}, skipping`
            );
            continue;
          }
          // Stale entry (event rescheduled or rule recreated before fix) — clear and retry
          await db
            .delete(sentReminders)
            .where(and(eq(sentReminders.userId, user.id), eq(sentReminders.eventId, event.id)));
          console.log(
            `[Reminder Engine] Cleared stale sent record for "${event.summary}", retrying dispatch`
          );
        }

        const wantsWhatsApp = rule.channel === "whatsapp" || rule.channel === "both";
        const wantsWeb = rule.channel === "web" || rule.channel === "both";
        let whatsappSent = false;
        let webSent = false;

        if (wantsWhatsApp) {
          console.log(`[Reminder Engine] WhatsApp dispatch for user ${user.id}`);
          const links = await db
            .select()
            .from(whatsappLinks)
            .where(eq(whatsappLinks.userId, user.id))
            .limit(1);

          const userLink = links[0];
          if (userLink?.whatsappPhoneNumber) {
            const phone = repairMergedDeviceSuffix(userLink.whatsappPhoneNumber);
            const remindersReady = await canReceiveOutboundReminders(phone);
            if (!remindersReady) {
              const botPhone = getWhatsAppBotPhone();
              console.warn(
                `[Reminder Engine] User ${user.id} linked +${phone} but reminders not active — ` +
                  `must message bot first${botPhone ? ` (+${botPhone})` : ""} with !link or any text`
              );
            } else {
              const message = `📅 *${event.summary}* is starting in ${rule.remindBeforeMinutes} minutes!`;
              console.log(`[Reminder Engine] Sending to +${phone}`);
              whatsappSent = await sendWhatsAppMessage(phone, message);
              console.log(`[Reminder Engine] WhatsApp result: ${whatsappSent}`);
            }
          } else {
            console.warn(`[Reminder Engine] User ${user.id} has no linked WhatsApp number`);
          }
        }

        if (wantsWeb) {
          console.log(`[Reminder Engine] Web push dispatch for user ${user.id}`);
          webSent = await sendWebPushToUser(user.id, {
            title: `📅 ${event.summary}`,
            body: `Starting in ${rule.remindBeforeMinutes} minutes`,
            data: { eventId: event.id },
          });
          console.log(`[Reminder Engine] Web push result: ${webSent}`);
        }

        // Mark sent when at least one requested channel succeeded.
        const shouldMarkSent =
          (rule.channel === "web" && webSent) ||
          (rule.channel === "whatsapp" && whatsappSent) ||
          (rule.channel === "both" && (whatsappSent || webSent));

        if (shouldMarkSent) {
          await db.insert(sentReminders).values({
            userId: user.id,
            eventId: event.id,
            remindedAt: new Date(),
          });
          console.log(`[Reminder Engine] Marked "${event.summary}" as sent`);
        } else {
          if (wantsWhatsApp && !whatsappSent) {
            console.warn(
              `[Reminder Engine] WhatsApp failed for "${event.summary}" — will retry next tick`
            );
          }
          if (wantsWeb && !webSent) {
            console.warn(
              `[Reminder Engine] Web push failed for "${event.summary}" — will retry next tick`
            );
          }
        }
      }
    } catch (err) {
      console.error(`Error running reminder engine for user ${user.id}:`, err);
    }
  }
}
