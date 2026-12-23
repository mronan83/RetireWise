"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pullProgress, pullState, releaseVelocity, type PullSample } from "@/lib/utils/pull-to-refresh";
import { animateSpring, type Animation } from "@/lib/motion/spring";

/**
 * Refreshing the app: the page's data is read again from the server, and
 * anything that loads its own data (the alert bell) is told to reload too.
 *
 * It does not fetch new market prices; Refresh Prices on the dashboard does
 * that. It shows what is already stored, as it is now.
 */
export const APP_REFRESH_EVENT = "retirewise:refresh";

export function useAppRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const refresh = useCallback(() => {
    startTransition(() => router.refresh());
    window.dispatchEvent(new Event(APP_REFRESH_EVENT));
  }, [router]);
  return { refresh, pending };
}

/** The refresh button in the header. */
export function RefreshButton() {
  const { refresh, pending } = useAppRefresh();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={refresh}
      disabled={pending}
      aria-busy={pending}
      data-testid="app-refresh"
    >
      <RotateCw className={cn("h-5 w-5", pending && "animate-spin")} />
      <span className="sr-only">Refresh the page</span>
    </Button>
  );
}

/** Whether a dialog or sheet is open: in the page, drawn, and taking presses. */
function overlayOpen() {
  for (const el of document.querySelectorAll('[role="dialog"], [data-slot="sheet-content"]')) {
    const style = getComputedStyle(el);
    if (el.getClientRects().length > 0 && style.visibility !== "hidden" && style.pointerEvents !== "none") return true;
  }
  return false;
}

/**
 * Pull down from the top of the page and let go to refresh.
 *
 * Touch only. A pull starts only with the page scrolled to the top, never
 * inside anything marked `data-no-pull` and never while a dialog or sheet
 * is open, on it or on the dimmed page around it, so it
 * cannot fire while someone is scrolling a list or filling in a form.
 */
export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const { refresh, pending } = useAppRefresh();
  // Where the indicator sits, and whether the finger has gone far enough.
  const [offset, setOffset] = useState(0);
  const [ready, setReady] = useState(false);
  const startY = useRef<number | null>(null);
  const travelled = useRef(0);
  const samples = useRef<PullSample[]>([]);
  const release = useRef<Animation | null>(null);

  useEffect(() => {
    const drop = () => {
      startY.current = null;
      travelled.current = 0;
      samples.current = [];
    };
    const onStart = (e: TouchEvent) => {
      const target = e.target as Element | null;
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      if (target?.closest?.('[role="dialog"], [data-slot="sheet-content"], [data-no-pull]')) return;
      // Nor while a dialog or sheet is open at all: the dimmed page around
      // it is not inside it, and a drag there is not a pull either.
      if (overlayOpen()) return;
      release.current?.stop();
      drop();
      startY.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return;
      const d = e.touches[0].clientY - startY.current;
      if (d < -8 || window.scrollY > 0) {
        // Scrolling up, or the page moved: this is not a pull.
        drop();
        setOffset(0);
        setReady(false);
        return;
      }
      // A finger wobbles a few pixels before it commits to a direction.
      if (d <= 0) return;
      travelled.current = d;
      const now = pullState(d);
      // The last few places it was, to know how fast it is going at release.
      samples.current = [...samples.current.slice(-7), { t: e.timeStamp, offset: now.offset }];
      setOffset(now.offset);
      setReady(now.ready);
      // Hold the page still while pulling, instead of the browser's bounce.
      if (e.cancelable) e.preventDefault();
    };
    const onEnd = (e: TouchEvent) => {
      if (startY.current === null) return;
      const from = pullState(travelled.current);
      const velocity = releaseVelocity(samples.current, e.timeStamp);
      drop();
      setReady(false);
      // Let go: the indicator springs home from where the finger left it and
      // at the speed it was moving, so the return continues the finger's
      // motion rather than starting again from rest (ADR-033). It may pass
      // its rest on the way; it is never drawn above it.
      release.current?.stop();
      release.current = animateSpring({
        from: from.offset,
        to: 0,
        velocity,
        onUpdate: (x) => setOffset(Math.max(0, x)),
      });
      if (from.ready) refresh();
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [refresh]);

  const progress = pullProgress(offset);
  const visible = offset > 0 || pending;

  return (
    <>
      <div
        aria-hidden={!visible}
        data-testid="pull-indicator"
        data-ready={ready}
        className={cn(
          "pointer-events-none fixed left-1/2 top-[calc(4rem+env(safe-area-inset-top,0px))] z-40 -translate-x-1/2 rounded-full border bg-background p-2 shadow-md transition-opacity",
          visible ? "opacity-100" : "opacity-0"
        )}
        style={{ transform: `translate(-50%, ${pending ? 24 : offset - 24}px)` }}
      >
        <RotateCw
          className={cn("h-5 w-5", ready || pending ? "text-primary" : "text-muted-foreground", pending && "animate-spin")}
          style={pending ? undefined : { transform: `rotate(${progress * 270}deg)` }}
        />
      </div>
      {pending && <span className="sr-only" role="status">Refreshing</span>}
      {children}
    </>
  );
}
