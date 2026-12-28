"use client";
import { useEffect, useState } from "react";
import { Bot, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDeadline, useGameView, type DeadlineInfo } from "@/lib/game-sdk/client";
import { cn } from "@/lib/utils";
import type { DiscusView } from "../schema";
import { describe } from "./DiscusBoard";
import { Discus, SPIN_MS } from "./Discus";
import { PuzzleBoard } from "./PuzzleBoard";

interface DiscusScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: Array<{ playerId: string; username: string }>;
  deadline: DeadlineInfo | null;
  // From buildPlayProps (run with no viewer, so nothing secret):
  title: string;
  initialView: DiscusView;
}

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/** Discus of Wealth on a shared big screen: the board and the discus, large, while everyone plays on their phone. */
export function DiscusScreen({ shareCode, isHost, players, deadline, title, initialView }: DiscusScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<DiscusView>("discus_of_wealth", shareCode, initialView);
  const countdown = useDeadline("discus_of_wealth", shareCode, deadline);
  // A computer player's move is on a deadline too, but it isn't a clock anyone races.
  const seconds = countdown.deadline?.key.startsWith("npc:") ? null : countdown.seconds;

  // Hold back what a spin did until the discus stops turning.
  const [settledSpins, setSettledSpins] = useState(view.spins);
  useEffect(() => {
    if (view.spins === settledSpins) return;
    const timer = setTimeout(() => setSettledSpins(view.spins), SPIN_MS);
    return () => clearTimeout(timer);
  }, [view.spins, settledSpins]);
  const spinning = view.spins !== settledSpins;

  const name = (id: string) => view.npcs[id] ?? players.find((p) => p.playerId === id)?.username ?? "Someone";
  const npcTurn = Object.hasOwn(view.npcs, view.turnId);
  const inBonus = view.bonus !== null;
  const playing = view.phase !== "solved" && view.phase !== "over";

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_22rem] gap-8 p-6 lg:p-10">
      <main className="flex flex-col gap-6 min-w-0">
        <header className="flex items-center justify-between gap-4 text-xl text-muted-foreground">
          <span className="font-semibold text-foreground">{title}</span>
          <span className="flex items-center gap-4">
            {inBonus ? `Bonus round · ${money(view.bonus!.prize)}` : `Puzzle ${view.round + 1} of ${view.totalRounds}`}
            {seconds !== null && (
              <span className={cn("flex items-center gap-1 tabular-nums", seconds <= 5 && "text-destructive font-semibold")}>
                <Timer className="h-5 w-5" /> {seconds}s
              </span>
            )}
          </span>
        </header>

        <div data-screen-board>
          <PuzzleBoard board={view.board} category={view.category} big />
        </div>

        <p className="text-center text-3xl font-semibold min-h-10" aria-live="polite" data-screen-happening>
          {spinning ? "Spinning…" : describe(view, name)}
        </p>

        {view.phase === "solved" && (
          <p className="text-center text-xl text-muted-foreground">
            Tap “{view.round + 1 < view.totalRounds ? "Next puzzle" : "Continue"}” on a phone when everyone&apos;s ready
          </p>
        )}

        <UsedLetters called={view.called} />

        {/* With a turn timer running, the timer moves things along instead. */}
        {isHost && !npcTurn && seconds === null && playing && (
          <div className="text-center">
            <Button variant="outline" size="lg" disabled={busy} onClick={() => act("skip", { step: view.step })}>
              Skip {name(view.turnId)}
            </Button>
          </div>
        )}
      </main>

      <aside className="flex flex-col gap-6 self-start">
        {!inBonus && <Discus wedges={view.wedges} landed={view.wedge} spins={view.spins} className="max-w-[22rem]" />}

        <div className="rounded-2xl border bg-card p-5 space-y-3" data-screen-scores>
          <h2 className="text-lg font-semibold text-muted-foreground">This puzzle · banked</h2>
          {view.order.map((id) => (
            <div
              key={id}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-2xl",
                id === view.turnId && playing ? "bg-pool/15 ring-2 ring-pool" : ""
              )}
              data-turn={(id === view.turnId && playing) || undefined}
            >
              <span className="flex-1 truncate font-medium">
                {Object.hasOwn(view.npcs, id) && (
                  <Bot className="inline h-5 w-5 mr-1 -mt-1 text-muted-foreground" aria-label="Computer player" />
                )}
                {name(id)}
              </span>
              <span className="font-bold tabular-nums">{money(view.roundMoney[id] ?? 0)}</span>
              <span className="w-24 text-right text-lg text-muted-foreground tabular-nums">{money(view.banks[id] ?? 0)}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

function UsedLetters({ called }: { called: string[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-2" data-screen-letters>
      {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => (
        <span
          key={l}
          className={cn(
            "w-11 h-11 grid place-items-center rounded-md text-2xl font-semibold",
            called.includes(l) ? "bg-muted text-muted-foreground/40 line-through" : "bg-muted/40"
          )}
        >
          {l}
        </span>
      ))}
    </div>
  );
}
