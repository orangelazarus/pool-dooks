"use client";
import { useEffect } from "react";
import { ScreenModeProvider } from "@/lib/game-sdk/client";

/**
 * Wraps everything on a big screen: views are fetched as an observer (see
 * useScreenMode), and the display is kept awake while the page is showing.
 */
export function ScreenFrame({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Not every browser has a wake lock, and it's dropped when the tab is
    // hidden; ask again whenever the screen comes back.
    let lock: WakeLockSentinel | null = null;
    const request = () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          lock = l;
        })
        .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, []);

  return (
    <ScreenModeProvider value={true}>
      <div className="min-h-screen flex flex-col text-foreground" data-big-screen>
        {children}
      </div>
    </ScreenModeProvider>
  );
}
