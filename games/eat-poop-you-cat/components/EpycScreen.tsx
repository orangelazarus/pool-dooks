"use client";
import { Brush, Check, Eye, PencilLine, X } from "lucide-react";
import { motion } from "framer-motion";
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
import type { EpycView, TaskKind } from "../schema";

const GAME = "eat_poop_you_cat";

interface EpycScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: StagePlayer[];
  deadline: DeadlineInfo | null;
  // From buildPlayProps (run with no viewer, so it carries nobody's pages):
  title: string;
  initialView: EpycView;
}

const DOING: Record<TaskKind, { text: string; Icon: typeof Brush }> = {
  start: { text: "writing", Icon: PencilLine },
  draw: { text: "drawing", Icon: Brush },
  describe: { text: "guessing", Icon: Eye },
};

/** What everyone is doing on a live turn: books start with words, then drawings and words take turns. */
const LIVE_TEXT = (round: number, last: boolean) =>
  round === 0
    ? { headline: "Everyone, write something silly!", detail: "The next player will have to draw it." }
    : round % 2 === 1
      ? { headline: "Now draw what you were given!", detail: last ? "This is the last page, so make it count." : "The player after you sees only your drawing, not the words." }
      : { headline: "What on earth is this drawing?", detail: last ? "Say what you see. This is the last page." : "Say what you see. The next player has to draw your words." };

/**
 * Eat Poop You Cat on a shared big screen. What's in the books stays secret
 * until the end, so during play it shows where every book is, who has it and
 * what they're doing to it.
 */
export function EpycScreen({ shareCode, isHost, players, deadline, title, initialView }: EpycScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<EpycView>(GAME, shareCode, initialView);
  const { seconds } = useDeadline(GAME, shareCode, deadline);

  const name = (id: string) => players.find((p) => p.playerId === id)?.username ?? "Someone";
  const live = view.mode === "live";
  const allDone = view.progress.every((p) => p.done >= p.total);
  const text = allDone
    ? { headline: "That's everyone! Opening the books…", detail: null }
    : live
      ? LIVE_TEXT(view.round, view.round + 1 >= view.totalSteps)
      : { headline: "Write it, draw it, guess it, pass it on", detail: "Each player sees only the page before theirs, so every book goes wrong in its own way." };

  const skip = (playerId: string) => {
    if (window.confirm(`Skip ${name(playerId)}? Whatever is waiting for them moves on without their turn.`)) {
      void act("skip", { playerId });
    }
  };
  // Live turns end on the clock; at their own pace, the host can move a sleeper along.
  const stuck = isHost && !live ? view.progress.filter((p) => p.ready > 0) : [];

  return (
    <Stage
      title={title}
      status={live ? `Turn ${Math.min(view.round + 1, view.totalSteps)} of ${view.totalSteps}` : "At your own pace"}
      headline={<span data-screen-turn>{text.headline}</span>}
      headlineKey={`${live ? view.round : "async"}-${allDone}`}
      detail={text.detail}
      controls={
        stuck.length > 0
          ? stuck.map((p) => (
              <Button key={p.playerId} size="sm" variant="ghost" className="text-muted-foreground" disabled={busy} onClick={() => skip(p.playerId)}>
                Skip {name(p.playerId)}
              </Button>
            ))
          : null
      }
      footer={
        <div data-screen-progress>
          <PlayerRail
            players={players}
            states={Object.fromEntries(view.progress.map((p) => [p.playerId, p.doing ? "active" : "done"]))}
            values={Object.fromEntries(
              view.progress.map((p) => [p.playerId, p.doing ? `${DOING[p.doing].text}…` : p.done >= p.total ? "finished" : "waiting"])
            )}
          />
        </div>
      }
    >
      {live && seconds !== null && !allDone && (
        <p className={cn("font-mono text-9xl font-black tabular-nums", seconds <= 10 ? "text-destructive" : "text-primary")} data-screen-clock>
          {seconds}
        </p>
      )}
      <div className={cn("grid w-full max-w-[90rem] gap-4", view.books.length > 6 ? "grid-cols-3" : "grid-cols-2")} data-screen-books>
        {view.books.map((book) => (
          <Book key={book.id} book={book} players={players} compact={view.books.length > 6} waits={live && book.pages.length > view.round} />
        ))}
      </div>
    </Stage>
  );
}

function Book({
  book,
  players,
  compact,
  waits,
}: {
  book: EpycView["books"][number];
  players: StagePlayer[];
  compact: boolean;
  /** Done for this turn; nobody gets it until the next one. */
  waits: boolean;
}) {
  return (
    <div className={cn("space-y-2 rounded-2xl bg-card px-5", compact ? "py-2 text-lg" : "py-4 text-xl")}>
      <p className="flex items-center justify-between gap-4">
        <span className="truncate font-semibold">{players.find((p) => p.playerId === book.ownerId)?.username ?? "Someone"}&apos;s book</span>
        {book.next && waits ? (
          <span className="text-muted-foreground">done for this turn</span>
        ) : book.holderId && book.next ? (
          <span className="flex min-w-0 items-center gap-2">
            <PlayerTag players={players} id={book.holderId} /> {DOING[book.next].text}
          </span>
        ) : (
          <span className="font-semibold text-primary">Finished</span>
        )}
      </p>
      <p className="flex flex-wrap gap-2">
        {Array.from({ length: book.total }, (_, i) => {
          const page = book.pages[i];
          const isNext = !waits && i === book.pages.length && book.next;
          const Icon = page === "drawing" ? Brush : page === "text" ? PencilLine : page === "skipped" ? X : isNext ? DOING[book.next!].Icon : Check;
          return (
            <motion.span
              key={`${i}-${page ?? ""}`}
              initial={page ? { scale: 0.4 } : false}
              animate={{ scale: 1 }}
              className={cn(
                "grid place-items-center rounded-lg border-2",
                compact ? "size-9" : "size-12",
                page ? "border-primary bg-primary text-primary-foreground" : isNext ? "animate-pulse border-primary text-primary" : "border-dashed"
              )}
            >
              {(page || isNext) && <Icon className="size-1/2" />}
            </motion.span>
          );
        })}
      </p>
    </div>
  );
}
