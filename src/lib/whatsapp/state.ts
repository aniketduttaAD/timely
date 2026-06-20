import type { WASocket } from "@whiskeysockets/baileys";

export type WhatsAppConnectionStatus = "disconnected" | "connecting" | "open";

const globalForWhatsApp = globalThis as typeof globalThis & {
  __timelyWhatsAppStarted?: boolean;
  __timelyWhatsAppSocket?: WASocket | null;
  __timelyWhatsAppStatus?: WhatsAppConnectionStatus;
  __timelyWhatsAppBotPhone?: string | null;
};

export function getConnectionStatus(): WhatsAppConnectionStatus {
  return globalForWhatsApp.__timelyWhatsAppStatus ?? "disconnected";
}

export function setConnectionStatus(status: WhatsAppConnectionStatus): void {
  globalForWhatsApp.__timelyWhatsAppStatus = status;
}

export function getWhatsAppSocket(): WASocket | null {
  return globalForWhatsApp.__timelyWhatsAppSocket ?? null;
}

export function setWhatsAppSocket(sock: WASocket | null): void {
  globalForWhatsApp.__timelyWhatsAppSocket = sock;
}

export function isWhatsAppStarted(): boolean {
  return !!globalForWhatsApp.__timelyWhatsAppStarted;
}

export function markWhatsAppStarted(): void {
  globalForWhatsApp.__timelyWhatsAppStarted = true;
}

export function setWhatsAppBotPhone(phone: string | null): void {
  globalForWhatsApp.__timelyWhatsAppBotPhone = phone;
}

export function getWhatsAppBotPhone(): string | null {
  return globalForWhatsApp.__timelyWhatsAppBotPhone ?? null;
}
