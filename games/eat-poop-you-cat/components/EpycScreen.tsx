"use client";
import { Check, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDeadline, useGameView, type DeadlineInfo } from "@/lib/game-sdk/client";
import { cn } from "@/lib/utils";
import type { EpycView } from "../schema";

const GAME = "eat_poop_you_cat";

interface EpycScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: Array<{ playerId: string; username: string }>;
  deadline: DeadlineInfo | null;
  // From buildPlayProps (run with no viewer, so it carries nobody's pages):
  title: string;
  initialView: EpycView;
}

/** What everyone is doing on a live turn: books start with words, then drawings and words take turns. */
const TURN_TEXT = (round: number) =>
  round === 0 ? "Write something for the next player to draw" : round % 2 === 1 ? "Draw what you were given" : "Describe the drawing you were given";

/**
 * Eat Poop You Cat on a shared big screen. The books stay secret until the end,
 * so during play it shows the clock and who's done; the reveal is the show.
 */
export function EpycScreen({ shareCode, isHost, players, deadline, title, initialView }: EpycScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<EpycView>(GAME, shareCode, initialView);
  const { seconds } = useDeadline(GAME, shareCode, deadline);

  const name = (id: string) => players.find((p) => p.playerId === id)?.username ?? "Someone";
  const live = view.mode === "live";
  const allDone = view.progress.every((p) => p.done >= p.total);

  const skip = (playerId: string) => {
    if (window.confirm(`Skip ${name(playerId)}? Whatever is waiting for them moves on without their turn.`)) {
      void act("skip", { playerId });
    }
  };

  return (
    <div className="flex-1 flex flex-col gap-10 p-8 lg:p-12">
      <header className="flex items-center justify-between gap-4 text-xl text-muted-foreground">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="flex items-center gap-3">
          <Badge variant="outline" className="text-base">
            {live ? "Live" : "At your own pace"}
          </Badge>
          {live && (
            <span>
              Turn {Math.min(view.round + 1, view.totalSteps)} of {view.totalSteps}
            </span>
          )}
        </span>
      </header>

      <section className="text-center space-y-6" data-screen-turn>
        <p className="text-4xl lg:text-5xl font-semibold leading-snug">
          {allDone
            ? "That's everyone! Opening the books…"
            : live
              ? TURN_TEXT(view.round)
              : "Everyone is drawing and writing at their own pace"}
        </p>
        {live && seconds !== null && !allDone && (
          <p
            className={cn(
              "inline-flex items-center gap-3 font-mono text-7xl lg:text-8xl font-bold tabular-nums",
              seconds <= 10 ? "text-destructive" : "text-primary"
            )}
            data-screen-clock
          >
            <Clock className="h-14 w-14" />
            {seconds}
          </p>
        )}
        <p className="text-xl text-muted-foreground">The books are revealed here once everyone finishes.</p>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4" data-screen-progress>
        {view.progress.map((p) => {
          const finished = p.done >= p.total;
          // Live: everyone hands in each turn, so "done this turn" is having caught up with the round.
          const handedIn = finished || (live && p.ready === 0);
          return (
            <div
              key={p.playerId}
              className={cn(
                "rounded-2xl border-2 px-6 py-5 space-y-2",
                handedIn ? "bg-primary/15 border-primary/60" : "bg-card"
              )}
            >
              <div className="flex items-center gap-2 text-2xl font-semibold">
                <span className="flex-1 truncate">{name(p.playerId)}</span>
                {handedIn && <Check className="h-7 w-7 text-primary shrink-0" />}
              </div>
              <div className="flex items-center gap-3 text-lg text-muted-foreground">
                <span className="tabular-nums">
                  {p.done} of {p.total}
                </span>
                {!finished && p.ready > 0 && <Badge variant="secondary">{live ? "working" : `${p.ready} waiting`}</Badge>}
                {isHost && !live && !finished && p.ready > 0 && (
                  <Button size="sm" variant="outline" className="ml-auto" disabled={busy} onClick={() => skip(p.playerId)}>
                    Skip
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
