import type { UnifiedAgendaItem } from "./agenda";

export const PAGE_SIZE = 10;
export const PICK_SIZE = 5;

export type PickAction = "delete_todo" | "delete_event" | "done";

export type PickOption = {
  id: string;
  title: string;
  kind: "event" | "task";
};

export type PendingPick = {
  action: PickAction;
  options: PickOption[];
};

export type PagerKind = "today" | "upcoming" | "search";

export type ActivePager = {
  kind: PagerKind;
  items: UnifiedAgendaItem[];
  page: number;
  label: string;
  meta?: { days?: number; query?: string };
};

const pendingPickByPhone = new Map<string, PendingPick>();
const pagerByPhone = new Map<string, ActivePager>();

export function clearSession(phoneKey: string): void {
  pendingPickByPhone.delete(phoneKey);
  pagerByPhone.delete(phoneKey);
}

export function setPendingPick(phoneKey: string, pick: PendingPick): void {
  pagerByPhone.delete(phoneKey);
  pendingPickByPhone.set(phoneKey, pick);
}

export function getPendingPick(phoneKey: string): PendingPick | undefined {
  return pendingPickByPhone.get(phoneKey);
}

export function clearPendingPick(phoneKey: string): void {
  pendingPickByPhone.delete(phoneKey);
}

export function resolvePick(phoneKey: string, index1Based: number): PickOption | null {
  const pick = pendingPickByPhone.get(phoneKey);
  if (!pick) return null;
  const idx = index1Based - 1;
  if (idx < 0 || idx >= pick.options.length) return null;
  return pick.options[idx];
}

export function setPager(phoneKey: string, pager: ActivePager): void {
  pendingPickByPhone.delete(phoneKey);
  pagerByPhone.set(phoneKey, pager);
}

export function getPager(phoneKey: string): ActivePager | undefined {
  return pagerByPhone.get(phoneKey);
}

/** Advance to next page; returns updated pager or null if no pager / already at end. */
export function advancePager(phoneKey: string): ActivePager | null {
  const pager = pagerByPhone.get(phoneKey);
  if (!pager) return null;

  const maxPage = Math.ceil(pager.items.length / PAGE_SIZE) - 1;
  if (pager.page >= maxPage) return null;

  const next: ActivePager = { ...pager, page: pager.page + 1 };
  pagerByPhone.set(phoneKey, next);
  return next;
}

export function isPickReply(text: string): number | null {
  const m = text.trim().match(/^([1-5])$/);
  return m ? parseInt(m[1], 10) : null;
}

export function isMoreCommand(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return lower === "more" || lower === "view more";
}
