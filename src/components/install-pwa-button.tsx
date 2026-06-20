"use client";

import { Download } from "lucide-react";
import { usePushPermission } from "./pwa-register";

export function InstallPwaButton() {
  const { isInstallable, install, isStandalone } = usePushPermission();

  // Already installed — no button needed
  if (isStandalone || !isInstallable) return null;

  return (
    <button
      onClick={install}
      className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 active:scale-[0.98] transition-all cursor-pointer"
    >
      <Download className="h-4 w-4 shrink-0" />
      Install App
    </button>
  );
}

export function InstallPwaIconButton() {
  const { isInstallable, install, isStandalone } = usePushPermission();

  if (isStandalone || !isInstallable) return null;

  return (
    <button
      onClick={install}
      aria-label="Install Timely app"
      title="Install Timely app"
      className="flex items-center justify-center h-8 w-8 rounded-lg text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 active:scale-[0.95] transition-all cursor-pointer"
    >
      <Download className="h-4 w-4" />
    </button>
  );
}
