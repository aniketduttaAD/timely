import type { WASocket, WAMessage } from "@whiskeysockets/baileys";
import { handleWhatsAppMessage } from "./commands";

function extractPlainText(msg: WAMessage): string | null {
  const m = msg.message;
  if (!m) return null;

  if (typeof m.conversation === "string" && m.conversation.trim()) {
    return m.conversation.trim();
  }

  const extended = m.extendedTextMessage?.text;
  if (extended?.trim()) return extended.trim();

  return null;
}

/**
 * Wire Baileys message events into Timely command routing.
 */
export function registerWhatsAppEvents(sock: WASocket): void {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const chatId = msg.key.remoteJid;
      if (!chatId || chatId.endsWith("@g.us")) continue;

      const text = extractPlainText(msg);
      if (!text) continue;

      handleWhatsAppMessage(chatId, text).catch((err) => {
        console.error("[WhatsApp] Error handling message:", err);
      });
    }
  });
}
