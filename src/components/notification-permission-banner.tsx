"use client";

import { useState, useSyncExternalStore } from "react";
import { usePushPermission, useIsClient } from "./pwa-register";
import { Bell, BellOff, X } from "lucide-react";

function getSessionDismissedSnapshot() {
  return sessionStorage.getItem("notif-banner-dismissed") === "1";
}

export function NotificationPermissionBanner() {
  const { permission, requestPermission } = usePushPermission();
  const isClient = useIsClient();
  const sessionDismissed = useSyncExternalStore(
    () => () => {},
    getSessionDismissedSnapshot,
    () => false
  );
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const dismissed = dismissedLocally || sessionDismissed;

  // Don't render until hydrated (avoids SSR permission mismatch)
  if (!isClient) return null;
  // Already granted or explicitly denied — no banner needed
  if (permission !== "default") return null;
  // User dismissed this session
  if (dismissed) return null;

  const handleDismiss = () => {
    sessionStorage.setItem("notif-banner-dismissed", "1");
    setDismissedLocally(true);
  };

  const handleEnable = async () => {
    await requestPermission();
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4">
      <div className="flex items-center gap-3 rounded-xl border border-indigo-500/30 bg-indigo-950/90 px-4 py-3 shadow-lg backdrop-blur-sm">
        <Bell className="h-5 w-5 shrink-0 text-indigo-400" />
        <p className="flex-1 text-sm text-indigo-100">
          Enable browser notifications for calendar reminders
        </p>
        <button
          onClick={handleEnable}
          className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 active:bg-indigo-700"
        >
          Enable
        </button>
        <button
          onClick={handleDismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded-lg p-1.5 text-indigo-400 transition-colors hover:bg-indigo-800/60 hover:text-indigo-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function NotificationDeniedHint() {
  const { permission } = usePushPermission();
  const isClient = useIsClient();

  if (!isClient || permission !== "denied") return null;

  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/60 px-3 py-2 text-xs text-amber-300">
      <BellOff className="h-4 w-4 shrink-0" />
      <span>
        Browser notifications are blocked. To re-enable, click the lock icon in the browser address
        bar and allow notifications for this site.
      </span>
    </div>
  );
}
