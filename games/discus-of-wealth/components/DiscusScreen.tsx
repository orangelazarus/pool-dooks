"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PlayerRail,
  PlayerTag,
  Stage,
  useDeadline,
  useGameView,
  type DeadlineInfo,
  type StagePlayer,
} from "@/lib/game-sdk/client";
import { cn } from "@/lib/utils";
import { BONUS_CONSONANTS, BONUS_SECONDS, MIN_ROUND_WIN, VOWEL_COST } from "../board";
import type { DiscusView } from "../schema";
import { Discus, SPIN_MS } from "./Discus";
import { PuzzleBoard } from "./PuzzleBoard";

interface DiscusScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: StagePlayer[];
  deadline: DeadlineInfo | null;
  // From buildPlayProps (run with no viewer, so nothing secret):
  title: string;
  initialView: DiscusView;
}

const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const COUNTS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/**
 * The view as the room should see it: where a spin landed, and whatever came of
 * it, waits until the discus has stopped turning.
 */
function useSettled(view: DiscusView): { shown: DiscusView; spinning: boolean } {
  const [shown, setShown] = useState(view);
  const landsAt = useRef({ spins: view.spins, at: 0 });
  const spinning = view.spins !== shown.spins;
  useEffect(() => {
    if (view === shown) return;
    if (view.spins !== landsAt.current.spins) landsAt.current = { spins: view.spins, at: Date.now() + SPIN_MS };
    const timer = setTimeout(() => setShown(view), Math.max(0, landsAt.current.at - Date.now()));
    return () => clearTimeout(timer);
  }, [view, shown]);
  return { shown, spinning };
}

/** Discus of Wealth on a shared big screen: every spin, letter, dollar and guess, said out loud. */
export function DiscusScreen({ shareCode, isHost, players, deadline, title, initialView }: DiscusScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<DiscusView>("discus_of_wealth", shareCode, initialView);
  const { shown, spinning } = useSettled(view);
  const countdown = useDeadline("discus_of_wealth", shareCode, deadline);
  // A computer player's move is on a deadline too, but it isn't a clock anyone races.
  const seconds = countdown.deadline?.key.startsWith("npc:") ? null : countdown.seconds;

  // Computer players sit at the table like anyone else.
  const table: StagePlayer[] = [
    ...players,
    ...Object.entries(shown.npcs).map(([playerId, username], i) => ({ playerId, username, seat: players.length + i })),
  ];
  const seated = shown.order.map((id) => table.find((p) => p.playerId === id)).filter((p) => p !== undefined);
  const tag = (id: string) => <PlayerTag players={table} id={id} />;
  const inBonus = shown.bonus !== null;
  const playing = shown.phase !== "solved" && shown.phase !== "over";
  const { headline, detail } = spinning ? { headline: <>{tag(shown.turnId)} spins the discus…</>, detail: null } : tell(shown, tag);
  const last = spinning ? null : shown.last;

  return (
    <Stage
      title={title}
      status={
        <>
          {inBonus ? `Bonus round for ${money(shown.bonus!.prize)}` : `Puzzle ${shown.round + 1} of ${shown.totalRounds}`}
          {seconds !== null && (
            <span className={cn("flex items-center gap-2 text-4xl font-bold tabular-nums", seconds <= 5 ? "text-destructive" : "text-foreground")}>
              <Timer className="size-8" /> {seconds}
            </span>
          )}
        </>
      }
      headline={<span data-screen-happening>{headline}</span>}
      headlineKey={`${shown.step}-${spinning}`}
      detail={detail}
      controls={
        // With a turn timer running, the timer moves things along instead.
        isHost && !Object.hasOwn(view.npcs, view.turnId) && seconds === null && playing && !spinning ? (
          <Button variant="outline" disabled={busy} onClick={() => act("skip", { step: view.step })}>
            Skip {table.find((p) => p.playerId === view.turnId)?.username ?? "player"}
          </Button>
        ) : null
      }
      footer={
        <PlayerRail
          players={seated}
          states={playing ? { [shown.turnId]: "active" } : {}}
          values={Object.fromEntries(
            seated.map((p) => [
              p.playerId,
              <span key={p.playerId} data-screen-money>
                {!inBonus && money(shown.roundMoney[p.playerId] ?? 0)}
                <span className={cn(!inBonus && "block text-base font-normal text-muted-foreground")}>
                  {inBonus ? money(shown.banks[p.playerId] ?? 0) : `bank ${money(shown.banks[p.playerId] ?? 0)}`}
                </span>
                {Object.hasOwn(shown.npcs, p.playerId) && <Bot className="ml-2 inline size-5" aria-label="Computer player" />}
              </span>,
            ])
          )}
          gained={last && last.amount ? { [last.playerId]: last.amount > 0 ? `+${money(last.amount)}` : `−${money(-last.amount)}` } : undefined}
        />
      }
    >
      <div className="flex w-full items-center justify-center gap-10">
        <div className="w-[56rem] shrink-0 space-y-4" data-screen-board>
          <PuzzleBoard board={shown.board} category={shown.category} big highlight={last?.kind === "letter" && last.count ? last.letter : undefined} />
          <UsedLetters called={shown.called} />
        </div>
        {!inBonus && (
          // The discus gets the live view: it is what does the spinning.
          <Discus wedges={view.wedges} landed={view.wedge} spins={view.spins} className="mx-0 max-w-[25rem] shrink-0" />
        )}
      </div>
    </Stage>
  );
}

/** What just happened and what comes next, for someone who has never seen the game. */
function tell(view: DiscusView, tag: (id: string) => ReactNode): { headline: ReactNode; detail: ReactNode } {
  const { last } = view;
  const next = <>{tag(view.turnId)}&apos;s turn: spin, buy a vowel, or solve the puzzle.</>;
  if (view.phase === "bonusPick") {
    return {
      headline: <>{tag(view.turnId)} won the most and plays for the bonus!</>,
      detail: `R, S, T, L, N and E are free. Now choosing ${BONUS_CONSONANTS} more consonants and a vowel.`,
    };
  }
  if (view.phase === "bonusSolve") {
    return {
      headline: last?.kind === "wrong" ? <>“{last.guess}”? No, keep trying!</> : <>{tag(view.turnId)}, solve it!</>,
      detail: `Picked ${view.bonus!.picks.join(", ")}. As many guesses as you like in ${BONUS_SECONDS} seconds.`,
    };
  }
  if (!last) return { headline: <>{tag(view.turnId)} goes first</>, detail: "Spin for a prize, then call a consonant. Every one in the puzzle pays that much." };

  const who = tag(last.playerId);
  const wedge = last.wedge !== undefined ? view.wedges[last.wedge] : null;
  switch (last.kind) {
    case "spin":
      return {
        headline: <>{who} landed on {wedge?.kind === "cash" ? money(wedge.value) : "a prize"}!</>,
        detail: "Now call a consonant. Each one in the puzzle pays that much.",
      };
    case "bankrupt":
      return {
        headline: <>{who} is bankrupt!</>,
        detail: (
          <>
            {last.amount ? `${money(-last.amount)} from this puzzle is gone. ` : ""}
            {next}
          </>
        ),
      };
    case "lose":
      return { headline: <>{who} loses a turn!</>, detail: next };
    case "letter": {
      const vowel = (last.amount ?? 0) < 0;
      const said = vowel ? <>{who} buys {last.letter === "U" ? "a" : "an"} {last.letter}</> : <>{who} says {last.letter}</>;
      if (!last.count) {
        return {
          headline: <>{said}: there isn&apos;t one!</>,
          detail: (
            <>
              {vowel ? `The ${money(VOWEL_COST)} is spent anyway. ` : ""}
              {next}
            </>
          ),
        };
      }
      const found = COUNTS[last.count] ?? last.count;
      return {
        headline: <>{said}: there {last.count === 1 ? "is" : "are"} {found}!</>,
        detail: vowel ? (
          <>Vowels cost {money(VOWEL_COST)} and pay nothing. {next}</>
        ) : (
          <>
            {last.count > 1 ? `${last.count} × ${money((last.amount ?? 0) / last.count)} = ${money(last.amount ?? 0)}. ` : ""}
            Goes again: spin, buy a vowel, or solve the puzzle.
          </>
        ),
      };
    }
    case "wrong":
      return { headline: <>{who} guesses “{last.guess}”. Nope!</>, detail: next };
    case "solved":
      return {
        headline: <>{who} solves it and banks {money(last.amount ?? 0)}!</>,
        detail: `${
          (view.roundMoney[last.playerId] ?? 0) < MIN_ROUND_WIN ? `A solve always pays at least ${money(MIN_ROUND_WIN)}. ` : ""
        }Only the solver keeps this puzzle's money. Tap “${view.round + 1 < view.totalRounds ? "Next puzzle" : "Continue"}” on a phone to go on.`,
      };
    case "timeout":
      return { headline: <>{who} ran out of time!</>, detail: next };
    case "skipped":
      return { headline: <>{who} was skipped</>, detail: next };
    case "bonus":
      return { headline: last.amount ? <>{who} wins the bonus: {money(last.amount)}!</> : <>The bonus is lost!</>, detail: null };
  }
}

function UsedLetters({ called }: { called: string[] }) {
  return (
    <div className="flex justify-center gap-1" data-screen-letters>
      {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => (
        <span
          key={l}
          className={cn(
            "grid h-10 flex-1 place-items-center rounded-md text-xl font-semibold",
            called.includes(l) ? "text-muted-foreground/40 line-through" : "bg-card"
          )}
        >
          {l}
        </span>
      ))}
    </div>
  );
}
