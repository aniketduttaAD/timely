import type { WASocket, WAMessageKey, WAMessageUpdate } from "@whiskeysockets/baileys";
import { WAMessageStatus } from "@whiskeysockets/baileys";
import { areJidsSameUser } from "@whiskeysockets/baileys/lib/WABinary/jid-utils.js";
import { getConnectionStatus, getWhatsAppBotPhone, getWhatsAppSocket } from "./state";
import { contactHasPeerTcToken, issueOurTrustToken } from "./tc-token";

const ACK_TIMEOUT_MS = 20_000;
const RETRY_AFTER_463_MS = 3_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toPnJid(digits: string): string {
  return `${digits}@s.whatsapp.net`;
}

async function messageKeysMatch(
  sock: WASocket,
  a: WAMessageKey,
  b: WAMessageKey
): Promise<boolean> {
  if (a.id !== b.id || !a.remoteJid || !b.remoteJid) return false;
  if (a.remoteJid === b.remoteJid) return true;
  if (areJidsSameUser(a.remoteJid, b.remoteJid)) return true;

  const { getPNForLID, getLIDForPN } = sock.signalRepository.lidMapping;
  if (a.remoteJid.endsWith("@lid")) {
    const pn = await getPNForLID(a.remoteJid);
    if (pn && (pn === b.remoteJid || areJidsSameUser(pn, b.remoteJid))) return true;
  }
  if (b.remoteJid.endsWith("@lid")) {
    const pn = await getPNForLID(b.remoteJid);
    if (pn && (pn === a.remoteJid || areJidsSameUser(pn, a.remoteJid))) return true;
  }
  if (a.remoteJid.endsWith("@s.whatsapp.net")) {
    const lid = await getLIDForPN(a.remoteJid);
    if (lid && (lid === b.remoteJid || areJidsSameUser(lid, b.remoteJid))) return true;
  }
  if (b.remoteJid.endsWith("@s.whatsapp.net")) {
    const lid = await getLIDForPN(b.remoteJid);
    if (lid && (lid === a.remoteJid || areJidsSameUser(lid, a.remoteJid))) return true;
  }

  return false;
}

function waitForMessageResult(
  sock: WASocket,
  key: WAMessageKey,
  timeoutMs: number
): Promise<"delivered" | "error" | "timeout"> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve("timeout");
    }, timeoutMs);

    const handler = (updates: WAMessageUpdate[]) => {
      void (async () => {
        for (const { key: updateKey, update } of updates) {
          if (!updateKey || !(await messageKeysMatch(sock, updateKey, key))) continue;

          if (update.status === WAMessageStatus.ERROR) {
            cleanup();
            const errCode = update.messageStubParameters?.[0];
            console.error(
              `[sendWhatsAppMessage] Delivery error ${errCode ?? "unknown"}:`,
              update.messageStubParameters
            );
            resolve("error");
            return;
          }

          if (
            update.status === WAMessageStatus.SERVER_ACK ||
            update.status === WAMessageStatus.DELIVERY_ACK ||
            update.status === WAMessageStatus.READ
          ) {
            cleanup();
            resolve("delivered");
            return;
          }
        }
      })();
    };

    const cleanup = () => {
      clearTimeout(timer);
      sock.ev.off("messages.update", handler);
    };

    sock.ev.on("messages.update", handler);
  });
}

async function deliverMessage(
  sock: WASocket,
  chatId: string,
  text: string
): Promise<"delivered" | "error" | "timeout"> {
  const sent = await sock.sendMessage(chatId, { text });
  const key = sent?.key;
  if (!key?.id) {
    console.error("[sendWhatsAppMessage] sendMessage returned no message key");
    return "error";
  }
  return waitForMessageResult(sock, key, ACK_TIMEOUT_MS);
}

/**
 * Resolve JID for outbound sends.
 * Prefer @lid when WhatsApp has a mapping so Baileys retry cache and E2EE sessions
 * stay aligned with the recipient's addressing mode.
 */
export async function resolveOutboundChatId(
  phoneOrChatId: string,
  sockOverride?: WASocket | null
): Promise<string | null> {
  const sock = sockOverride ?? getWhatsAppSocket();
  if (!sock) {
    console.warn("[resolveOutboundChatId] No WhatsApp socket available");
    return null;
  }

  const input = phoneOrChatId.trim();
  if (!input) return null;

  if (input.includes("@")) {
    const resolved = await preferLidWhenMapped(sock, input);
    console.log(`[resolveOutboundChatId] ${input} → ${resolved}`);
    return resolved;
  }

  const digits = normalizePhoneDigits(input);
  if (!digits) return null;

  const pnJid = toPnJid(digits);

  try {
    const results = await sock.onWhatsApp(pnJid);
    const exists = results?.[0];
    if (!exists?.exists) {
      console.warn(`[resolveOutboundChatId] Number ${digits} not registered on WhatsApp`);
      return null;
    }

    const pnResolved = exists.jid ?? pnJid;
    const resolved = await preferLidWhenMapped(sock, pnResolved);
    console.log(`[resolveOutboundChatId] ${digits} → ${resolved}`);
    return resolved;
  } catch (err) {
    console.error("[resolveOutboundChatId] Error:", err);
    return preferLidWhenMapped(sock, pnJid);
  }
}

async function preferLidWhenMapped(sock: WASocket, jid: string): Promise<string> {
  if (jid.endsWith("@lid")) return jid;

  if (jid.endsWith("@s.whatsapp.net") || jid.endsWith("@c.us")) {
    const lid = await sock.signalRepository.lidMapping.getLIDForPN(jid);
    if (lid) return lid;
  }

  return jid;
}

/** Whether bot-initiated reminders can reach this contact (peer tctoken present). */
export async function canReceiveOutboundReminders(
  phoneOrChatId: string,
  sockOverride?: WASocket | null
): Promise<boolean> {
  const sock = sockOverride ?? getWhatsAppSocket();
  if (!sock || getConnectionStatus() !== "open") return false;

  const chatId = await resolveOutboundChatId(phoneOrChatId, sock);
  if (!chatId) return false;

  return contactHasPeerTcToken(sock, chatId);
}

/**
 * Sends a text message and waits for server ack.
 * Replies (after inbound messages) skip the cold-outbound gate.
 */
export async function sendWhatsAppMessage(
  toPhoneNumber: string,
  text: string,
  options?: { isReply?: boolean }
): Promise<boolean> {
  const sock = getWhatsAppSocket();
  if (!sock || getConnectionStatus() !== "open") {
    console.error("[sendWhatsAppMessage] WhatsApp client not connected");
    return false;
  }

  const isReply = options?.isReply ?? false;

  const chatId = await resolveOutboundChatId(toPhoneNumber, sock);
  if (!chatId) {
    console.error(`[sendWhatsAppMessage] Could not resolve chatId for "${toPhoneNumber}"`);
    return false;
  }

  const hasPeerToken = await contactHasPeerTcToken(sock, chatId);

  if (!isReply && !hasPeerToken) {
    const botPhone = getWhatsAppBotPhone();
    console.warn(
      `[sendWhatsAppMessage] No peer trust token for "${toPhoneNumber}" — ` +
        `user must message the bot first${botPhone ? ` (+${botPhone})` : ""} with !link or any text`
    );
    return false;
  }

  console.log(`[sendWhatsAppMessage] Sending to chatId="${chatId}" (input="${toPhoneNumber}")`);

  try {
    if (!hasPeerToken) {
      await issueOurTrustToken(sock, chatId).catch((err) => {
        console.warn("[sendWhatsAppMessage] Trust token pre-issue failed:", err);
      });
    }

    let result = await deliverMessage(sock, chatId, text);

    if (result === "error") {
      console.log("[sendWhatsAppMessage] Retrying after 463 recovery wait...");
      await sleep(RETRY_AFTER_463_MS);
      await issueOurTrustToken(sock, chatId).catch(() => undefined);
      result = await deliverMessage(sock, chatId, text);
    }

    if (result === "delivered") return true;

    if (result === "error") {
      console.error(
        "[sendWhatsAppMessage] Not delivered — send any message to the bot from this phone to activate reminders"
      );
    } else {
      console.warn("[sendWhatsAppMessage] No delivery ack before timeout — treating as failure");
    }
    return false;
  } catch (error) {
    console.error("[sendWhatsAppMessage] Failed:", error);
    return false;
  }
}

/**
 * Resolve and validate a WhatsApp identifier. Returns normalized phone digits for storage.
 */
export async function resolveChatId(
  phoneOrChatId: string,
  sockOverride?: WASocket | null
): Promise<string | null> {
  const sock = sockOverride ?? getWhatsAppSocket();
  if (!sock) {
    console.warn("[resolveChatId] No WhatsApp socket available");
    return null;
  }

  const digits = await normalizeWhatsAppDigits(phoneOrChatId, sock);
  if (!digits) return null;

  const pnJid = toPnJid(digits);

  try {
    const results = await sock.onWhatsApp(pnJid);
    const exists = results?.[0];
    if (!exists?.exists) {
      console.warn(`[resolveChatId] Number ${digits} not registered on WhatsApp`);
      return null;
    }

    console.log(`[resolveChatId] ${phoneOrChatId} → ${digits}`);
    return digits;
  } catch (err) {
    console.error("[resolveChatId] Error:", err);
    return digits;
  }
}

/** Extract comparable phone digits from a number, PN JID, or LID (resolves LID → PN when possible). */
export async function normalizeWhatsAppDigits(
  value: string,
  sockOverride?: WASocket | null
): Promise<string> {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const sock = sockOverride ?? getWhatsAppSocket();

  if (trimmed.includes("@")) {
    if (trimmed.endsWith("@lid") && sock) {
      const pn = await sock.signalRepository.lidMapping.getPNForLID(trimmed);
      if (pn) return whatsappDigits(pn);
    }
    if (trimmed.endsWith("@s.whatsapp.net") || trimmed.endsWith("@c.us")) {
      return whatsappDigits(trimmed);
    }
    return whatsappDigits(trimmed);
  }

  return trimmed.replace(/^\+/, "").replace(/\D/g, "");
}

/** Extract phone digits from a number, PN JID (`918…:0@s.whatsapp.net`), or LID user part. */
export function whatsappDigits(value: string): string {
  const trimmed = value.trim().replace(/^\+/, "");
  // JID user part is `phone` or `phone:device` — never merge device into the number
  const userPart = trimmed.split("@")[0] ?? trimmed;
  const phonePart = userPart.split(":")[0] ?? userPart;
  return phonePart.replace(/\D/g, "");
}

/** Normalize user-entered phone digits (adds common country codes when omitted). */
export function normalizePhoneDigits(raw: string): string {
  let digits = repairMergedDeviceSuffix(raw.replace(/^\+/, "").replace(/\D/g, ""));
  if (!digits) return "";

  // 10-digit Indian mobile without country code → prepend 91
  if (/^[6-9]\d{9}$/.test(digits)) {
    digits = `91${digits}`;
  }

  return digits;
}

/** Undo legacy bug where `:0` device suffix was merged into stored digits (…9160 → …916). */
export function repairMergedDeviceSuffix(digits: string): string {
  const d = digits.replace(/\D/g, "");
  if (/^91\d{10}0$/.test(d)) return d.slice(0, -1);
  return d;
}

/** Returns true if two WhatsApp identifiers refer to the same contact. */
export async function whatsappIdsMatch(
  a: string,
  b: string,
  sockOverride?: WASocket | null
): Promise<boolean> {
  const sock = sockOverride ?? getWhatsAppSocket();
  const da = sock ? await normalizeWhatsAppDigits(a, sock) : whatsappDigits(a);
  const db = sock ? await normalizeWhatsAppDigits(b, sock) : whatsappDigits(b);
  return da.length > 0 && da === db;
}
