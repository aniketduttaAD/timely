"use client";

import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getWhatsAppLinkAction,
  requestPhoneLinkCodeAction,
  unlinkWhatsAppAction,
} from "@/app/actions/whatsapp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  Loader2,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Phone,
} from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function openWhatsApp(botPhone: string, text: string) {
  const phone = botPhone.replace(/\D/g, "");
  const deepLink = `whatsapp://send?phone=${phone}&text=${encodeURIComponent(text)}`;
  const webLink = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  window.location.href = deepLink;
  setTimeout(() => {
    if (!document.hidden) window.open(webLink, "_blank", "noopener,noreferrer");
  }, 1500);
}

function CountdownBadge({ seconds }: { seconds: number }) {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  const color = seconds > 60 ? "text-zinc-400" : seconds > 30 ? "text-amber-400" : "text-red-400";
  return (
    <span className={`font-mono text-[11px] font-bold tabular-nums ${color}`}>
      {m}:{s}
    </span>
  );
}

// ── Flow states ───────────────────────────────────────────────────────────────

type FlowState = "phone_input" | "code_display" | "timeout";

const MAX_REFRESHES = 2; // 3 total codes × 3 min = 9 min before timeout

// ── Linked state ──────────────────────────────────────────────────────────────

function LinkedState({
  phone,
  remindersReady,
  botPhone,
  isUnlinking,
  onDisconnect,
}: {
  phone: string;
  remindersReady: boolean;
  botPhone: string | null;
  isUnlinking: boolean;
  onDisconnect: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between p-4 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-900/40">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-0.5">
              Connected
            </p>
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50">+{phone}</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onDisconnect}
          disabled={isUnlinking}
          className="rounded-xl border-red-200 text-red-500 hover:bg-red-50 dark:border-red-900/30 dark:hover:bg-red-950/20 text-xs cursor-pointer h-8"
        >
          {isUnlinking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Disconnect"}
        </Button>
      </div>

      {!remindersReady && (
        <div className="flex gap-3 p-4 rounded-2xl border border-amber-200/70 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-950/20">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-amber-700 dark:text-amber-400">One more step</p>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Send{" "}
              <code className="font-mono font-bold text-zinc-900 dark:text-zinc-50 bg-zinc-100 dark:bg-zinc-800 px-1 rounded">
                hi
              </code>{" "}
              to the bot{botPhone ? ` (+${botPhone})` : ""} from your linked number. WhatsApp
              requires you to message the bot before it can send outbound reminders.
            </p>
            {botPhone && (
              <button
                onClick={() => openWhatsApp(botPhone, "hi")}
                className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fbd5c] text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                <ExternalLink className="h-3 w-3" />
                Open WhatsApp to say hi
              </button>
            )}
          </div>
        </div>
      )}

      {remindersReady && (
        <div className="p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Available on WhatsApp
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {[
              ["today", "today's agenda"],
              ["upcoming", "next 7 days"],
              ["event <name>", "quick add"],
              ["remind <text>", "add with alert"],
            ].map(([cmd, desc]) => (
              <div key={cmd} className="text-xs text-zinc-500 dark:text-zinc-400">
                <code className="font-mono font-bold text-zinc-700 dark:text-zinc-300">{cmd}</code>{" "}
                — {desc}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Phone input ───────────────────────────────────────────────────────────────

function PhoneInputState({
  botPhone,
  isSubmitting,
  onSubmit,
}: {
  botPhone: string | null;
  isSubmitting: boolean;
  onSubmit: (phone: string) => void;
}) {
  const [phone, setPhone] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.replace(/\D/g, "").length >= 7) onSubmit(phone);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <Phone className="h-4 w-4 text-zinc-400 mt-0.5 shrink-0" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Enter your WhatsApp number with country code. You&apos;ll get a 6-character code to send
            to the bot.
          </p>
        </div>
        {botPhone && (
          <p className="text-[11px] text-zinc-400 pl-[26px]">
            Bot:{" "}
            <span className="font-mono font-semibold text-zinc-600 dark:text-zinc-300">
              +{botPhone}
            </span>
          </p>
        )}
      </div>

      <Input
        type="tel"
        placeholder="Phone number with country code"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="h-11 rounded-xl border-zinc-200 dark:border-zinc-700 text-sm focus-visible:ring-zinc-400"
        autoFocus
      />

      <Button
        type="submit"
        disabled={isSubmitting || phone.replace(/\D/g, "").length < 7}
        className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
      >
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Get Pairing Code"}
      </Button>
    </form>
  );
}

// ── Code display ──────────────────────────────────────────────────────────────

function CodeDisplayState({
  code,
  botPhone,
  sentToPhone,
  secondsLeft,
  copied,
  isRefreshing,
  refreshCount,
  onCopy,
  onChangeNumber,
}: {
  code: string;
  botPhone: string | null;
  sentToPhone: string;
  secondsLeft: number | null;
  copied: boolean;
  isRefreshing: boolean;
  refreshCount: number;
  onCopy: () => void;
  onChangeNumber: () => void;
}) {
  const isExpiring = secondsLeft !== null && secondsLeft <= 30;

  return (
    <div className="space-y-3 animate-in fade-in-50 slide-in-from-bottom-1 duration-300">
      {/* Code card */}
      <div className="relative rounded-2xl bg-zinc-950 p-5 text-center overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_oklch(0.3_0.05_250)_0%,_transparent_70%)] opacity-60 pointer-events-none" />
        <div className="relative">
          <div className="flex items-center justify-center gap-2 mb-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              Pairing Code
            </p>
            {secondsLeft !== null && (
              <div className="flex items-center gap-1">
                <span className="text-zinc-700">·</span>
                <CountdownBadge seconds={secondsLeft} />
                {isRefreshing && <Loader2 className="h-3 w-3 animate-spin text-zinc-500 ml-1" />}
              </div>
            )}
          </div>

          <p
            className={`font-mono text-4xl font-black tracking-[0.25em] transition-opacity ${
              isExpiring ? "text-red-400" : "text-white"
            } ${isRefreshing ? "opacity-40" : "opacity-100"}`}
          >
            {code}
          </p>

          <p className="text-[11px] text-zinc-600 mt-2">Refresh {refreshCount + 1} / 3</p>
        </div>

        <button
          onClick={onCopy}
          className="absolute top-3 right-3 flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-[10px] font-medium transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>

      {/* Instructions */}
      <div className="p-3.5 rounded-2xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-2">
        <p className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Send this code to:</p>
        {botPhone ? (
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">WhatsApp number</span>
            <span className="font-mono font-bold text-zinc-900 dark:text-zinc-50">+{botPhone}</span>
          </div>
        ) : (
          <p className="text-xs text-zinc-400">The Timely bot number shown in your dashboard.</p>
        )}
        <p className="text-[11px] text-zinc-400 leading-relaxed pt-1 border-t border-zinc-100 dark:border-zinc-800">
          Open WhatsApp from{" "}
          <span className="font-mono text-zinc-600 dark:text-zinc-300">
            +{sentToPhone.replace(/\D/g, "")}
          </span>{" "}
          and send the code above.
        </p>
      </div>

      {/* Open WhatsApp CTA */}
      {botPhone && (
        <button
          onClick={() => openWhatsApp(botPhone, code)}
          className="w-full flex items-center justify-center gap-2 h-11 rounded-xl bg-[#25D366] hover:bg-[#1fbd5c] active:bg-[#1aad53] text-white font-bold text-sm cursor-pointer active:scale-[0.98] transition-all shadow-sm"
        >
          <MessageCircle className="h-4 w-4" />
          Open in WhatsApp
        </button>
      )}

      <button
        onClick={onChangeNumber}
        className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors cursor-pointer mx-auto"
      >
        <RefreshCw className="h-3 w-3" />
        Use a different number
      </button>
    </div>
  );
}

// ── Timeout state ─────────────────────────────────────────────────────────────

function TimeoutState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="space-y-4 animate-in fade-in-50 duration-300">
      <div className="flex flex-col items-center gap-3 py-5 text-center">
        <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-zinc-800">
          <MessageCircle className="h-6 w-6 text-zinc-400" />
        </div>
        <div>
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
            Didn&apos;t hear from you
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed max-w-[260px] mx-auto">
            We sent 3 codes over 9 minutes but didn&apos;t receive anything. Make sure you&apos;re
            messaging the bot from the correct number.
          </p>
        </div>
      </div>
      <Button
        onClick={onRetry}
        className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer"
      >
        Try Again
      </Button>
    </div>
  );
}

// ── Main widget ───────────────────────────────────────────────────────────────

export function WhatsAppSyncWidget() {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [flowState, setFlowState] = useState<FlowState>("phone_input");
  const [sentToPhone, setSentToPhone] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [codeExpires, setCodeExpires] = useState<Date | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();

  // Viewport detection
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // ── Main link data query (not used for live polling — too heavy) ─────────
  const { data: linkRes, isLoading } = useQuery({
    queryKey: ["whatsapp-link"],
    queryFn: getWhatsAppLinkAction,
    staleTime: 5 * 60_000,
  });

  // ── Lightweight status poll while waiting for the user to send the code ──
  // Uses a GET route that only checks whatsappLinks — no canReceiveOutboundReminders call.
  const { data: statusPoll } = useQuery({
    queryKey: ["whatsapp-link-status"],
    queryFn: () =>
      fetch("/api/whatsapp/link-status").then((r) => r.json() as Promise<{ status: string }>),
    enabled: flowState === "code_display",
    refetchInterval: flowState === "code_display" ? 2_000 : false,
    staleTime: 0,
  });

  // When the status poll sees "confirmed", refresh the main link query
  useEffect(() => {
    if (statusPoll?.status === "confirmed") {
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-link"] });
    }
  }, [statusPoll?.status, queryClient]);

  const isLinked = !!linkRes?.link?.whatsappPhoneNumber;
  const phone = linkRes?.link?.whatsappPhoneNumber ?? "";
  const remindersReady = !!linkRes?.remindersReady;
  const botPhone = linkRes?.botPhone ?? null;

  // ── Code request mutation ─────────────────────────────────────────────────
  const requestCodeMutation = useMutation({
    mutationFn: requestPhoneLinkCodeAction,
    onSuccess: (res) => {
      if (res.success && res.code && res.expiresAt) {
        setPairingCode(res.code);
        setCodeExpires(new Date(res.expiresAt));
        setSecondsLeft(null);
        setFlowState("code_display");
      }
    },
  });

  // ── Unlink mutation ───────────────────────────────────────────────────────
  const unlinkMutation = useMutation({
    mutationFn: unlinkWhatsAppAction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp-link"] });
      resetFlow();
    },
  });

  // ── Countdown timer ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!codeExpires) return;
    const tick = () => {
      const diff = Math.floor((codeExpires.getTime() - Date.now()) / 1000);
      setSecondsLeft(diff > 0 ? diff : 0);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [codeExpires]);

  // Auto-refresh when countdown hits zero.
  // queueMicrotask defers the setState calls out of the synchronous effect body.
  useEffect(() => {
    if (secondsLeft !== 0 || requestCodeMutation.isPending || flowState !== "code_display") return;
    if (refreshCount >= MAX_REFRESHES) {
      queueMicrotask(() => setFlowState("timeout"));
      return;
    }
    queueMicrotask(() => setRefreshCount((c) => c + 1));
    requestCodeMutation.mutate(sentToPhone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleCopy = useCallback(() => {
    if (!pairingCode) return;
    void navigator.clipboard.writeText(pairingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [pairingCode]);

  function resetFlow() {
    setFlowState("phone_input");
    setSentToPhone("");
    setPairingCode("");
    setCodeExpires(null);
    setSecondsLeft(null);
    setRefreshCount(0);
    setCopied(false);
  }

  const handleClose = (v: boolean) => {
    setOpen(v);
    if (!v) resetFlow();
  };

  const handleRequestCode = (phone: string) => {
    setSentToPhone(phone);
    setRefreshCount(0);
    requestCodeMutation.mutate(phone);
  };

  // ── Trigger button ────────────────────────────────────────────────────────
  const trigger = (
    <button
      onClick={() => setOpen(true)}
      className={`flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
        isLinked
          ? "border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100 dark:hover:bg-emerald-950/40"
          : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 bg-white/60 dark:bg-zinc-800/50 hover:bg-zinc-50 dark:hover:bg-zinc-800"
      }`}
    >
      {isLinked ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
      ) : (
        <MessageCircle className="h-3.5 w-3.5" />
      )}
      <span className="hidden sm:inline">{isLinked ? "WhatsApp" : "Connect WA"}</span>
    </button>
  );

  // ── Content ───────────────────────────────────────────────────────────────
  const header = (
    <div className="flex items-center gap-2.5 mb-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40 shrink-0">
        <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
      </span>
      <div>
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">WhatsApp Sync</h2>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {isLinked ? "Manage your connection" : "Enter your number to get a pairing code"}
        </p>
      </div>
    </div>
  );

  function renderContent() {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
        </div>
      );
    }

    if (isLinked) {
      return (
        <LinkedState
          phone={phone}
          remindersReady={remindersReady}
          botPhone={botPhone}
          isUnlinking={unlinkMutation.isPending}
          onDisconnect={() => {
            if (confirm("Disconnect your WhatsApp account?")) unlinkMutation.mutate();
          }}
        />
      );
    }

    if (flowState === "code_display") {
      return (
        <CodeDisplayState
          code={pairingCode}
          botPhone={botPhone}
          sentToPhone={sentToPhone}
          secondsLeft={secondsLeft}
          copied={copied}
          isRefreshing={requestCodeMutation.isPending}
          refreshCount={refreshCount}
          onCopy={handleCopy}
          onChangeNumber={resetFlow}
        />
      );
    }

    if (flowState === "timeout") {
      return <TimeoutState onRetry={resetFlow} />;
    }

    return (
      <PhoneInputState
        botPhone={botPhone}
        isSubmitting={requestCodeMutation.isPending}
        onSubmit={handleRequestCode}
      />
    );
  }

  const content = (
    <>
      {header}
      {renderContent()}
    </>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={handleClose}>
          <SheetContent
            side="bottom"
            className="max-h-[88svh] rounded-t-3xl border-t border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 overflow-y-auto"
          >
            <div className="flex justify-center -mt-1 mb-5">
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            </div>
            {content}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <>
      {trigger}
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-[420px] rounded-3xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl gap-0">
          <DialogHeader className="pb-0 space-y-0">
            <DialogTitle className="sr-only">WhatsApp Sync</DialogTitle>
            <DialogDescription className="sr-only">
              Connect or manage your WhatsApp account
            </DialogDescription>
          </DialogHeader>
          {content}
        </DialogContent>
      </Dialog>
    </>
  );
}
