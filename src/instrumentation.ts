/**
 * Boot the in-process reminder scheduler when the Next.js server starts.
 * Node.js runtime only — avoids Edge bundling issues with crypto/db modules.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;

  const { startReminderScheduler } = await import("@/lib/reminders/scheduler");
  startReminderScheduler();

  if (process.env.DISABLE_WHATSAPP_CLIENT !== "true") {
    const { startWhatsAppClient } = await import("@/lib/whatsapp/client");
    startWhatsAppClient().catch((err) => {
      console.error("[WhatsApp] Failed to start client:", err);
    });
  }
}
