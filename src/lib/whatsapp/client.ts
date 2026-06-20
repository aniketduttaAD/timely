import makeWASocket, { DisconnectReason } from "@whiskeysockets/baileys";
import { baileysLogger } from "./logger";
import { loadAuthState } from "./auth";
import {
  getConnectionStatus,
  getWhatsAppSocket,
  markWhatsAppStarted,
  setConnectionStatus,
  setWhatsAppSocket,
  isWhatsAppStarted,
  setWhatsAppBotPhone,
} from "./state";

export type { WhatsAppConnectionStatus } from "./state";
export { getConnectionStatus, getWhatsAppSocket, getWhatsAppBotPhone } from "./state";

const logger = baileysLogger;

async function connect(options?: { registerEvents?: boolean }): Promise<void> {
  const { state, saveCreds } = await loadAuthState();

  const sock = makeWASocket({
    auth: state,
    logger,
    printQRInTerminal: false,
  });

  setWhatsAppSocket(sock);
  setConnectionStatus("connecting");

  sock.ev.on("creds.update", saveCreds);

  if (options?.registerEvents !== false) {
    const { registerWhatsAppEvents } = await import("./events");
    registerWhatsAppEvents(sock);
  }

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log("\n[WhatsApp] Scan this QR code with the bot WhatsApp account:\n");
      void import("qrcode-terminal").then(({ default: qrcode }) => {
        qrcode.generate(qr, { small: true });
        console.log("\n");
      });
    }

    if (connection === "open") {
      setConnectionStatus("open");
      const botJid = sock.user?.id ?? "unknown";
      const botPhone = botJid.split("@")[0]?.split(":")[0] ?? null;
      setWhatsAppBotPhone(botPhone);
      console.log(`[WhatsApp] Connected as ${botJid}`);
    }

    if (connection === "close") {
      setConnectionStatus("disconnected");
      setWhatsAppSocket(null);
      setWhatsAppBotPhone(null);

      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)
        ?.output?.statusCode;

      const shouldReconnect =
        statusCode === DisconnectReason.restartRequired ||
        statusCode === DisconnectReason.connectionClosed ||
        statusCode === DisconnectReason.connectionLost ||
        statusCode === DisconnectReason.timedOut;

      if (statusCode === DisconnectReason.loggedOut) {
        console.error(
          "[WhatsApp] Logged out. Delete BAILEYS_AUTH_DIR and restart to scan a new QR code."
        );
        return;
      }

      if (shouldReconnect) {
        const reason =
          statusCode === DisconnectReason.restartRequired
            ? "pairing complete, restarting"
            : `code ${statusCode ?? "unknown"}`;
        console.log(`[WhatsApp] Reconnecting (${reason})...`);
        setTimeout(() => {
          connect(options).catch((err) => console.error("[WhatsApp] Reconnect failed:", err));
        }, 2_000);
      }
    }
  });
}

/**
 * Starts the in-process Baileys WhatsApp client (idempotent).
 */
export async function startWhatsAppClient(options?: { registerEvents?: boolean }): Promise<void> {
  if (process.env.DISABLE_WHATSAPP_CLIENT === "true") {
    console.log("[WhatsApp] Disabled via DISABLE_WHATSAPP_CLIENT=true");
    return;
  }

  if (isWhatsAppStarted()) return;
  markWhatsAppStarted();

  console.log("[WhatsApp] Starting Baileys client...");
  await connect(options);
}

/**
 * Wait until the socket is open or timeout (for probe scripts).
 */
export async function waitForConnection(timeoutMs = 30_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (getConnectionStatus() === "open" && getWhatsAppSocket()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}
