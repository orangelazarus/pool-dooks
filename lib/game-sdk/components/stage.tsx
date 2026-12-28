"use client";
// Building blocks for a game's big screen: large type, one thing at a time,
// every player always in view in their own color, and results that play out in
// steps. Sized in rem: on the big screen the root font size follows the
// display, so 100rem x 56rem is always one full screen (see globals.css).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Crown, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface StagePlayer {
  playerId: string;
  username: string;
  /** Where they sit; decides their color, and doesn't change when others leave. */
  seat?: number;
}

const INK = "#10222e";
const COLORS = [
  "#e5e059", "#ff7f78", "#4cc3ff", "#a8e05f", "#ffab4a", "#ff8ad1",
  "#b79bff", "#4fe0c0", "#d9a871", "#f1f5f9", "#c7f5a3", "#9fb4ff",
  "#ffd2a6", "#7fd6a8", "#e3a6ff", "#c9c06a",
];
const NOBODY = "#8aa3b1";

/** A player's color on the big screen. The same one all game long. */
export function playerColor(players: StagePlayer[], playerId: string): string {
  const index = players.findIndex((p) => p.playerId === playerId);
  if (index === -1) return NOBODY;
  return COLORS[(players[index].seat ?? index) % COLORS.length];
}

/** A player's name in their color, to use inside a sentence. */
export function PlayerTag({ players, id, name }: { players: StagePlayer[]; id: string; name?: string }) {
  return (
    <span
      className="inline-block max-w-full truncate rounded-full px-[0.6em] py-[0.05em] align-bottom font-bold"
      style={{ background: playerColor(players, id), color: INK }}
    >
      {name ?? players.find((p) => p.playerId === id)?.username ?? "Someone"}
    </span>
  );
}

interface StageProps {
  /** What this game is, small, in the corner. */
  title: ReactNode;
  /** Where the game is: "Question 3 of 8", a clock. */
  status?: ReactNode;
  /** The one sentence someone walking in needs: what is happening now. */
  headline: ReactNode;
  /** Changing this replays the headline's entrance. */
  headlineKey?: string | number;
  /** A quieter second sentence: why, or what comes next. */
  detail?: ReactNode;
  /** Shrunk to fit if it would run off the screen. With none, the headline takes the middle: a title card. */
  children?: ReactNode;
  /** Usually a PlayerRail. */
  footer?: ReactNode;
  /** The host's buttons. */
  controls?: ReactNode;
}

/** Scales its content down when there is too much of it: nobody can scroll a TV. */
function Fit({ children }: { children: ReactNode }) {
  const space = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (!space.current || !content.current) return;
    // offsetHeight ignores the scale itself, so this settles at once.
    const observer = new ResizeObserver(() => {
      if (!space.current || !content.current) return;
      setScale(Math.min(1, space.current.clientHeight / Math.max(1, content.current.offsetHeight)));
    });
    observer.observe(space.current);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, []);
  return (
    <main ref={space} className="flex min-h-0 flex-1 flex-col items-center justify-center">
      <div ref={content} className="flex w-full shrink-0 flex-col items-center gap-6" style={{ transform: `scale(${scale})` }} data-screen-content>
        {children}
      </div>
    </main>
  );
}

/** The frame every phase of a big screen is drawn in. */
export function Stage({ title, status, headline, headlineKey, detail, children, footer, controls }: StageProps) {
  const card = children == null || children === false;
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen flex-col gap-6 px-12 py-8">
        <header className="flex items-center justify-between gap-6 text-2xl text-muted-foreground">
          <span className="truncate font-semibold">{title}</span>
          <span className="flex shrink-0 items-center gap-4">{status}</span>
        </header>
        <div className={cn("space-y-2 text-center", card && "flex flex-1 flex-col justify-center")} aria-live="polite">
          <motion.h1
            key={headlineKey}
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className={cn("font-bold leading-tight", card ? "text-8xl" : "text-5xl")}
            data-screen-headline
          >
            {headline}
          </motion.h1>
          <p className={cn("min-h-9 text-muted-foreground", card ? "text-4xl" : "text-2xl")} data-screen-detail>
            {detail}
          </p>
        </div>
        {!card && <Fit>{children}</Fit>}
        {controls && <div className="flex justify-center gap-3">{controls}</div>}
        {footer}
      </div>
    </MotionConfig>
  );
}

export type SeatState = "active" | "done" | "waiting" | "idle";

interface PlayerRailProps {
  players: StagePlayer[];
  /** active: it's their move. done: they've acted. waiting: everyone is waiting on them. */
  states?: Record<string, SeatState>;
  /** Under the name: a score, or whatever they're doing. */
  values?: Record<string, ReactNode>;
  /** Points just won, shown popping in. */
  gained?: Record<string, ReactNode>;
}

/** Everyone in the game along the bottom of the screen, always in the same order. */
export function PlayerRail({ players, states = {}, values, gained }: PlayerRailProps) {
  // Eight of these fit side by side.
  const small = players.length > 6;
  return (
    <footer className="flex flex-wrap items-stretch justify-center gap-3" data-screen-players>
      {players.map((p) => {
        const state = states[p.playerId] ?? "idle";
        const color = playerColor(players, p.playerId);
        const extra = gained?.[p.playerId];
        return (
          <motion.div
            key={p.playerId}
            layout
            animate={{ y: state === "active" ? -8 : 0, opacity: state === "waiting" ? 0.65 : 1 }}
            className={cn(
              "relative flex items-center gap-3 rounded-2xl border-4 bg-card",
              small ? "w-44 px-3 py-2 text-lg" : "w-56 px-4 py-3 text-2xl"
            )}
            style={{ borderColor: state === "active" || state === "done" ? color : "transparent" }}
            data-player={p.playerId}
            data-state={state}
          >
            <span
              className={cn("grid shrink-0 place-items-center rounded-full font-black", small ? "size-9 text-lg" : "size-12 text-2xl")}
              style={{ background: color, color: INK }}
            >
              {state === "done" ? <Check className="size-2/3" strokeWidth={3.5} /> : p.username[0]?.toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-semibold">{p.username}</span>
              {values && <span className="block truncate font-mono font-bold tabular-nums">{values[p.playerId]}</span>}
            </span>
            <AnimatePresence>
              {extra != null && (
                <motion.span
                  initial={{ opacity: 0, y: 16, scale: 0.5 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute -top-5 right-2 rounded-full px-3 py-0.5 text-xl font-black"
                  style={{ background: color, color: INK }}
                  data-gained
                >
                  {extra}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
    </footer>
  );
}

/** Something that just happened, too big to miss. */
export function Burst({ tone = "good", children }: { tone?: "good" | "bad"; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.4, rotate: -5 }}
      animate={{ opacity: 1, scale: 1, rotate: -2 }}
      transition={{ type: "spring", stiffness: 300, damping: 14 }}
      className={cn(
        "rounded-3xl px-12 py-5 text-center text-6xl font-black",
        tone === "bad" ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"
      )}
      data-screen-flash
    >
      {children}
    </motion.div>
  );
}

/**
 * Plays something out in steps: how many of `count` to show by now, one more
 * every `ms`. A new `key` starts over.
 */
export function useSteps(key: string, count: number, ms: number): number {
  const [at, setAt] = useState({ key, step: 0 });
  const step = at.key === key ? at.step : 0;
  useEffect(() => {
    if (step >= count) return;
    const timer = setTimeout(() => setAt({ key, step: step + 1 }), ms);
    return () => clearTimeout(timer);
  }, [key, step, count, ms]);
  return Math.min(step, count);
}

/** A show that runs itself, one page after another, and that anyone at the screen can pause or step through. */
export function useSlides(count: number, msFor: (index: number) => number) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const last = Math.max(0, count - 1);
  const wait = msFor(index);

  useEffect(() => {
    if (!playing || index >= last) return;
    const timer = setTimeout(() => setIndex((i) => Math.min(last, i + 1)), wait);
    return () => clearTimeout(timer);
  }, [playing, index, last, wait]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      setPlaying(false);
      setIndex((i) => Math.min(last, Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1))));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  return { index, count, playing, setPlaying, setIndex };
}

/** Back, pause and forward for useSlides. The arrow keys work too. */
export function SlideControls({ index, count, playing, setPlaying, setIndex }: ReturnType<typeof useSlides>) {
  const go = (to: number) => {
    setPlaying(false);
    setIndex(to);
  };
  return (
    <div className="flex items-center justify-center gap-3 text-muted-foreground">
      <Button variant="outline" size="icon-lg" aria-label="Back" disabled={index === 0} onClick={() => go(index - 1)}>
        <ChevronLeft />
      </Button>
      {index < count - 1 && (
        <Button variant="outline" size="icon-lg" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause /> : <Play />}
        </Button>
      )}
      <Button variant="outline" size="icon-lg" aria-label="Forward" disabled={index >= count - 1} onClick={() => go(index + 1)}>
        <ChevronRight />
      </Button>
    </div>
  );
}

export interface PodiumRow {
  id: string;
  name: string;
  score: ReactNode;
}

interface PodiumProps {
  title: ReactNode;
  players: StagePlayer[];
  /** Best first. */
  rows: PodiumRow[];
  /** Ids of whoever won; by default the first row. */
  winners?: string[];
  /** One line on how it was won. */
  detail?: ReactNode;
  /** Shown once the winner is out. */
  children?: ReactNode;
}

const PODIUM_MS = 1400;

/** The end of a game: the places called out from the bottom up, then the winner. */
export function Podium({ title, players, rows, winners, detail, children }: PodiumProps) {
  const won = new Set(winners ?? rows.slice(0, 1).map((r) => r.id));
  const losers = rows.filter((r) => !won.has(r.id));
  const top = rows.filter((r) => won.has(r.id));
  // The top places get a beat each; everyone below them comes out together.
  const beats = Math.min(losers.length, 2) + (losers.length > 2 ? 1 : 0) + 1;
  const step = useSteps("podium", beats, PODIUM_MS);
  const out = step >= beats;
  const shown = (i: number) => (i >= 2 ? step >= 1 : step >= beats - 1 - i);

  return (
    <Stage
      title={title}
      headlineKey={out ? "winner" : "drumroll"}
      headline={
        out ? (
          <span data-screen-winner>
            {top.length === 0
              ? "That's the game!"
              : top.length === 1
                ? `${top[0].name} wins!`
                : `${top.map((r) => r.name).join(" and ")} share the win!`}
          </span>
        ) : (
          "And the winner is…"
        )
      }
      detail={out ? detail : null}
    >
      <div className="flex min-h-56 flex-wrap items-end justify-center gap-6">
        {out &&
          top.map((r) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, scale: 0.3, y: 80 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 13 }}
              className="flex min-w-80 flex-col items-center gap-1 rounded-3xl px-12 py-6"
              style={{ background: playerColor(players, r.id), color: INK }}
            >
              <Crown className="size-14" strokeWidth={2.5} />
              <span className="text-5xl font-black">{r.name}</span>
              <span className="text-4xl font-bold tabular-nums">{r.score}</span>
            </motion.div>
          ))}
      </div>
      <ol className="flex flex-wrap justify-center gap-4">
        {losers.map((r, i) => (
          <motion.li
            key={r.id}
            initial={false}
            animate={{ opacity: shown(i) ? 1 : 0, y: shown(i) ? 0 : 30 }}
            className="flex items-center gap-4 rounded-2xl bg-card px-6 py-3 text-2xl"
          >
            <span className="font-bold text-muted-foreground">#{rows.indexOf(r) + 1}</span>
            <PlayerTag players={players} id={r.id} name={r.name} />
            <span className="font-bold tabular-nums">{r.score}</span>
          </motion.li>
        ))}
      </ol>
      {out && children}
    </Stage>
  );
}
