"use client";
import { motion } from "framer-motion";
import { PlayerTag, Stage, playerColor, useSteps, type StagePlayer } from "@/lib/game-sdk/client";

interface NumberGameScreenRevealProps {
  players: StagePlayer[];
  title: string;
  secretNumber: number;
  min: number;
  max: number;
  /** Closest first. */
  rankings: Array<{ player: string; guess: number; distance: number }>;
}

const BEAT_MS = 1500;

/** The guesses drop onto the line one by one, then the number does, then it's clear who was closest. */
export function NumberGameScreenReveal({ players, title, secretNumber, min, max, rankings }: NumberGameScreenRevealProps) {
  // Lowest first: the order gives nothing away.
  const guesses = [...rankings].sort((a, b) => a.guess - b.guess);
  const step = useSteps("number", guesses.length + 2, BEAT_MS);
  // Guesses near each other sit on different heights so their names stay readable.
  const crowded = guesses.length > 6;
  const lanes = crowded ? 6 : 4;
  const laneRem = crowded ? 2.5 : 3.4;
  const numberOut = step > guesses.length;
  const finished = step > guesses.length + 1;
  const best = rankings[0]?.distance;
  const winners = rankings.filter((r) => r.distance === best);
  const idOf = (username: string) => players.find((p) => p.username === username)?.playerId ?? "";
  const tag = (username: string) => <PlayerTag key={username} players={players} id={idOf(username)} name={username} />;
  // Guesses can be outside the range only if the rules change; keep them on the line anyway.
  const at = (n: number) => `${Math.min(100, Math.max(0, ((n - min) / Math.max(1, max - min)) * 100))}%`;
  const latest = guesses[step - 1];

  return (
    <Stage
      title={title}
      status={`Between ${min} and ${max}`}
      headlineKey={step}
      headline={
        finished ? (
          <span data-screen-winner>
            {winners.map((w, i) => (
              <span key={w.player}>
                {i > 0 && " and "}
                {tag(w.player)}
              </span>
            ))}{" "}
            {best === 0 ? "got it exactly!" : winners.length > 1 ? "were closest!" : "was closest!"}
          </span>
        ) : numberOut ? (
          `The number was ${secretNumber}!`
        ) : latest ? (
          <>
            {tag(latest.player)} said {latest.guess}
          </>
        ) : (
          "Let's see those guesses…"
        )
      }
      detail={finished && best ? `Just ${best} away` : null}
    >
      <div className="relative mt-10 h-80 w-full max-w-[84rem]">
        <div className="absolute inset-x-0 bottom-16 h-4 rounded-full bg-muted" />
        <span className="absolute bottom-2 left-0 font-mono text-3xl font-bold text-muted-foreground">{min}</span>
        <span className="absolute bottom-2 right-0 font-mono text-3xl font-bold text-muted-foreground">{max}</span>
        {guesses.slice(0, step).map((g, i) => {
          const won = finished && g.distance === best;
          const color = playerColor(players, idOf(g.player));
          return (
            <motion.div
              key={g.player}
              initial={{ opacity: 0, y: -140 }}
              animate={{ opacity: finished && !won ? 0.45 : 1, y: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 16 }}
              className="absolute bottom-16 flex w-0 flex-col items-center"
              style={{ left: at(g.guess) }}
              data-guess={g.guess}
            >
              <span
                className={`whitespace-nowrap rounded-xl px-3 py-1 font-bold text-[#10222e] ${crowded ? "text-lg" : "text-2xl"}`}
                style={{ background: color, outline: won ? "0.3rem solid white" : undefined }}
              >
                {g.guess} {g.player}
              </span>
              <span className="w-1" style={{ background: color, height: `${1.2 + (i % lanes) * laneRem}rem` }} />
            </motion.div>
          );
        })}
        {numberOut && (
          <motion.div
            initial={{ opacity: 0, scale: 3 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 14 }}
            className="absolute -bottom-8 flex w-0 flex-col items-center"
            style={{ left: at(secretNumber) }}
            data-secret
          >
            <span className="h-8 w-2 bg-primary" />
            <span className="rounded-2xl bg-primary px-5 text-6xl font-black text-primary-foreground">{secretNumber}</span>
          </motion.div>
        )}
      </div>
      {finished && (
        <ol className="mt-6 flex max-w-[90rem] flex-wrap justify-center gap-3 text-2xl">
          {rankings.map((r, i) => (
            <li key={r.player} className="flex items-center gap-3 rounded-2xl bg-card px-5 py-2">
              <span className="text-muted-foreground">#{1 + rankings.findIndex((o) => o.distance === rankings[i].distance)}</span>
              {tag(r.player)} {r.distance === 0 ? "exact!" : `off by ${r.distance}`}
            </li>
          ))}
        </ol>
      )}
    </Stage>
  );
}
