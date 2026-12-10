"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

const REFRESH_INTERVAL_MS = 60_000;

// Every refresh queries Neon, and Neon only scales to zero after ~5 minutes
// without a query. A desk screen left open overnight used to keep the database
// awake around the clock, so polling only runs while the tab is visible and
// someone has touched it recently. On return the page refreshes at once.
const IDLE_AFTER_MS = 10 * 60_000;

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

function relativeAge(date: Date, now: number): string {
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

export function ReceptionAutoRefresh({ generatedAt }: { generatedAt: string }) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [paused, setPaused] = useState(false);
  const generated = new Date(generatedAt);

  const lastActivity = useRef(0);
  const generatedMs = useRef(0);

  useEffect(() => {
    generatedMs.current = new Date(generatedAt).getTime();
  }, [generatedAt]);

  const refresh = useCallback(() => {
    startTransition(() => router.refresh());
  }, [router]);

  useEffect(() => {
    lastActivity.current = Date.now();

    const isActive = () =>
      document.visibilityState === "visible" &&
      Date.now() - lastActivity.current < IDLE_AFTER_MS;

    // Coming back after a pause: catch up right away if the data is stale.
    const resume = () => {
      setPaused(false);
      if (Date.now() - generatedMs.current >= REFRESH_INTERVAL_MS) refresh();
    };

    const onActivity = () => {
      const wasIdle = Date.now() - lastActivity.current >= IDLE_AFTER_MS;
      lastActivity.current = Date.now();
      if (wasIdle && document.visibilityState === "visible") resume();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        lastActivity.current = Date.now();
        resume();
      } else {
        setPaused(true);
      }
    };

    const clock = window.setInterval(() => setNow(Date.now()), 10_000);
    const refreshTimer = window.setInterval(() => {
      if (isActive()) refresh();
      else setPaused(true);
    }, REFRESH_INTERVAL_MS);

    document.addEventListener("visibilitychange", onVisibility);
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, onActivity, { passive: true });
    }

    return () => {
      window.clearInterval(clock);
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, onActivity);
      }
    };
  }, [refresh]);

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-[#5B6B7C]" aria-live="polite">
        Updated {relativeAge(generated, now)}
        {paused ? " · auto-refresh paused" : null}
      </span>
      <Button
        type="button"
        size="icon-sm"
        variant="outline"
        onClick={refresh}
        disabled={isRefreshing}
        aria-label="Refresh reception dashboard"
        className="size-10 rounded-xl border-[#8898aa]/35 bg-[#E3EBF3] sm:size-9"
      >
        <RefreshCw className={isRefreshing ? "animate-spin" : undefined} />
      </Button>
    </div>
  );
}
