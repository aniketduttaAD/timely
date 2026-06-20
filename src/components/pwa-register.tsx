"use client";

import {
  useEffect,
  useState,
  useRef,
  createContext,
  useContext,
  useCallback,
  useSyncExternalStore,
} from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Permission = "default" | "granted" | "denied";

interface PushContext {
  permission: Permission;
  requestPermission: () => Promise<void>;
  unsubscribe: () => Promise<void>;
  isInstallable: boolean;
  install: () => Promise<void>;
  isStandalone: boolean;
}

const PushPermissionContext = createContext<PushContext>({
  permission: "default",
  requestPermission: async () => {},
  unsubscribe: async () => {},
  isInstallable: false,
  install: async () => {},
  isStandalone: false,
});

export function usePushPermission() {
  return useContext(PushPermissionContext);
}

export function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

function subscribeStandalone(onStoreChange: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getStandaloneSnapshot() {
  return window.matchMedia("(display-mode: standalone)").matches;
}

function getBrowserPermissionSnapshot(): Permission {
  return ("Notification" in window ? Notification.permission : "default") as Permission;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const uint8 = Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
  return uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength) as ArrayBuffer;
}

async function subscribeToPush(registration: ServiceWorkerRegistration): Promise<void> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return;

  try {
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });

    const { endpoint, keys } = subscription.toJSON() as {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };

    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, keys }),
    });
  } catch (err) {
    console.error("[PWA] Push subscription failed:", err);
  }
}

async function unsubscribeFromPush(registration: ServiceWorkerRegistration): Promise<void> {
  try {
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;

    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });

    await subscription.unsubscribe();
  } catch (err) {
    console.error("[PWA] Push unsubscribe failed:", err);
  }
}

export function PwaRegister({ children }: { children: React.ReactNode }) {
  const browserPermission = useSyncExternalStore(
    () => () => {},
    getBrowserPermissionSnapshot,
    () => "default" as Permission
  );
  const clientStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );
  const [permissionOverride, setPermissionOverride] = useState<Permission | null>(null);
  const [standaloneOverride, setStandaloneOverride] = useState<boolean | null>(null);
  const permission = permissionOverride ?? browserPermission;
  const isStandalone = standaloneOverride ?? clientStandalone;
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const installPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("Notification" in window)) return;

    navigator.serviceWorker.ready
      .then(async (reg) => {
        setRegistration(reg);
        if (Notification.permission === "granted") {
          await subscribeToPush(reg);
        }
      })
      .catch((err) => console.error("[PWA] SW ready failed:", err));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      installPromptRef.current = e as BeforeInstallPromptEvent;
      setIsInstallable(true);
    };
    const onAppInstalled = () => {
      installPromptRef.current = null;
      setIsInstallable(false);
      setStandaloneOverride(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const requestPermission = useCallback(async () => {
    if (!("Notification" in window)) return;

    const result = await Notification.requestPermission();
    setPermissionOverride(result as Permission);

    if (result === "granted") {
      const reg = registration ?? (await navigator.serviceWorker.ready);
      await subscribeToPush(reg);
    }
  }, [registration]);

  const unsubscribe = useCallback(async () => {
    if (!registration) return;
    await unsubscribeFromPush(registration);
    setPermissionOverride("default");
  }, [registration]);

  const install = useCallback(async () => {
    if (!installPromptRef.current) return;
    await installPromptRef.current.prompt();
    const { outcome } = await installPromptRef.current.userChoice;
    if (outcome === "accepted") {
      installPromptRef.current = null;
      setIsInstallable(false);
    }
  }, []);

  return (
    <PushPermissionContext.Provider
      value={{ permission, requestPermission, unsubscribe, isInstallable, install, isStandalone }}
    >
      {children}
    </PushPermissionContext.Provider>
  );
}
