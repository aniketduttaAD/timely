import cron from "node-cron";

const globalForScheduler = globalThis as typeof globalThis & {
  __timelyReminderSchedulerStarted?: boolean;
};

async function tick() {
  try {
    console.log("[Reminder Scheduler] Running reminder engine...");
    const { runReminderEngine } = await import("./engine");
    await runReminderEngine();
    console.log("[Reminder Scheduler] Done.");
  } catch (err) {
    console.error("[Reminder Scheduler] Tick failed:", err);
  }
}

/**
 * Starts an in-process cron that runs the reminder engine every minute.
 * Works in dev (`next dev`) and production (`next start`) — no external cron service needed.
 */
export function startReminderScheduler() {
  if (process.env.DISABLE_REMINDER_SCHEDULER === "true") {
    console.log("[Reminder Scheduler] Disabled via DISABLE_REMINDER_SCHEDULER=true");
    return;
  }

  if (globalForScheduler.__timelyReminderSchedulerStarted) return;
  globalForScheduler.__timelyReminderSchedulerStarted = true;

  cron.schedule("* * * * *", tick);

  console.log("[Reminder Scheduler] Started — runs every minute.");

  setTimeout(tick, 5_000);
}
