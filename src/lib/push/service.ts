import webpush from "web-push";
import { db } from "../db";
import { pushSubscriptions } from "../db/schema";
import { eq } from "drizzle-orm";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function sendWebPushToUser(userId: string, payload: PushPayload): Promise<boolean> {
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));

  if (subs.length === 0) return false;

  const results = await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload)
        );
        return { id: sub.id, ok: true };
      } catch (err: unknown) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 410 || status === 404) {
          // Subscription expired — remove it
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
          console.log(`[WebPush] Removed expired subscription ${sub.id}`);
        } else {
          console.error(`[WebPush] Failed for subscription ${sub.id}:`, err);
        }
        return { id: sub.id, ok: false };
      }
    })
  );

  return results.some((r) => r.status === "fulfilled" && r.value.ok);
}
