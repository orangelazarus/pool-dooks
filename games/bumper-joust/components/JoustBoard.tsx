"use client";
import { useCallback, useEffect, useRef } from "react";
import { Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameView } from "@/lib/game-sdk/client";
import type { JoustContent, JoustView } from "../schema";

// The game's web build, published from its own repository.
const GAME_URL = "https://orangelazarus.github.io/bumperjoust/";
const GAME_ORIGIN = new URL(GAME_URL).origin;

interface JoustBoardProps {
  shareCode: string;
  currentUserId: string;
  hostId: string;
  players: Array<{ playerId: string; username: string }>;
  settings: JoustContent;
  initialView: JoustView;
}

/** Hosts the game in a frame and carries messages between it and the server. See scripts/net/portal.gd there. */
export function JoustBoard({ shareCode, currentUserId, hostId, players, settings, initialView }: JoustBoardProps) {
  const { view, act } = useGameView<JoustView>("bumper_joust", shareCode, initialView);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const ready = useRef(false);
  const delivered = useRef(new Set<string>());
  const playing = players.some((p) => p.playerId === currentUserId);

  const send = useCallback((message: object) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify(message), GAME_ORIGIN);
  }, []);

  const deliver = useCallback(() => {
    if (!ready.current) return;
    for (const { from, data } of view.inbox) {
      const key = `${from}:${data.id}`;
      if (delivered.current.has(key)) continue;
      delivered.current.add(key);
      send({ type: "signal", from, data });
    }
  }, [view, send]);

  const introduce = useCallback(() => {
    delivered.current.clear();
    send({
      type: "init",
      me: currentUserId,
      host: hostId,
      players: players.map((p) => ({ id: p.playerId, name: p.username })),
      arena: settings.arena,
      clutter: settings.obstacles,
      goal: settings.goal ?? 0,
    });
    deliver();
  }, [send, deliver, currentUserId, hostId, players, settings]);

  // The listener stays put; what it calls is always the latest render's.
  const latest = useRef({ introduce, act });
  useEffect(() => {
    latest.current = { introduce, act };
  });

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== GAME_ORIGIN || typeof e.data !== "string") return;
      let message: { type?: string; to?: string; data?: unknown; scores?: unknown };
      try {
        message = JSON.parse(e.data);
      } catch {
        return;
      }
      if (message.type === "ready") {
        ready.current = true;
        latest.current.introduce();
        frame.current?.focus();
      } else if (message.type === "signal") {
        latest.current.act("signal", { to: message.to, data: message.data });
      } else if (message.type === "result") {
        latest.current.act("result", { scores: message.scores });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(deliver, [deliver]);

  // A new host means a new match, run in their browser.
  const lastHost = useRef(hostId);
  useEffect(() => {
    if (!ready.current || lastHost.current === hostId) return;
    lastHost.current = hostId;
    latest.current.introduce();
  }, [hostId]);

  const roster = players.map((p) => p.playerId).join(",");
  useEffect(() => {
    if (ready.current) send({ type: "roster", ids: roster.split(",") });
  }, [roster, send]);

  if (!playing) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-2">
        <h1 className="text-xl font-bold">The joust is on</h1>
        <p className="text-sm text-muted-foreground">
          {players.map((p) => p.username).join(" vs ")}. The result shows here when it&apos;s over.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-2 space-y-2">
      <div ref={box} className="relative h-[calc(100dvh-9rem)] min-h-[300px] overflow-hidden rounded-lg bg-black">
        <iframe
          ref={frame}
          src={`${GAME_URL}?online=1`}
          title="Bumper Joust"
          allow="autoplay; fullscreen; gamepad"
          className="h-full w-full border-0"
        />
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <p>
          Click the game, then WASD to drive, the mouse to aim (up and down too), Space to jump and right click to
          block. On a phone: left thumb drives, right thumb aims, a tap on the right side jumps, and there is a block
          button.
          {currentUserId === hostId && " You're hosting: keep this tab open and in front."}
        </p>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => box.current?.requestFullscreen?.()}>
          <Maximize className="h-3.5 w-3.5" />
          Full screen
        </Button>
      </div>
    </div>
  );
}
