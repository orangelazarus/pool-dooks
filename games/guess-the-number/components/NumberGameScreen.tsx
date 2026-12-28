"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import { PlayerRail, PlayerTag, Stage, useGameSession, type SeatState, type StagePlayer } from "@/lib/game-sdk/client";

interface NumberGameScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  players: StagePlayer[];
  // From buildPlayProps (the secret number isn't in it, and guesses never are):
  title: string;
  min: number;
  max: number;
  tokenOrder: string[];
  initialCurrentPlayerId: string;
  initialTokenIndex: number;
}

/** Guess the Number on a shared big screen: the range, whose turn, and who has locked a guess in, never what. */
export function NumberGameScreen({ shareCode, players, title, min, max, tokenOrder, initialCurrentPlayerId, initialTokenIndex }: NumberGameScreenProps) {
  const [turn, setTurn] = useState({ playerId: initialCurrentPlayerId, index: initialTokenIndex });
  // On the screen, the SDK hook refreshes the page when the game ends; it then shows the number.
  useGameSession(shareCode, {
    onSessionEvent: (event) => {
      if (event.type === "turn:changed") setTurn({ playerId: event.payload.currentPlayerId, index: event.payload.tokenIndex });
    },
  });

  // Turns go in token order, so everyone before the current turn has guessed.
  const guessed = (playerId: string) => {
    const at = tokenOrder.indexOf(`guess_${playerId}`);
    return at !== -1 && at < turn.index;
  };
  const count = Math.min(turn.index, tokenOrder.length);
  const done = count >= tokenOrder.length;
  const states: Record<string, SeatState> = Object.fromEntries(
    players.map((p) => [p.playerId, guessed(p.playerId) ? "done" : p.playerId === turn.playerId && !done ? "active" : "waiting"])
  );

  return (
    <Stage
      title={title}
      status={`${count} of ${tokenOrder.length} guessed`}
      headlineKey={turn.index}
      headline={
        <span data-screen-turn>
          {done ? (
            "Everyone's guessed! Who got closest?"
          ) : (
            <>
              <PlayerTag players={players} id={turn.playerId} />, what&apos;s your guess?
            </>
          )}
        </span>
      }
      detail="There's one secret number. Whoever gets closest wins. Guesses stay hidden until everyone is in."
      footer={
        <div data-screen-progress>
          <PlayerRail
            players={players}
            states={states}
            values={Object.fromEntries(
              players.map((p) => [p.playerId, guessed(p.playerId) ? "locked in" : p.playerId === turn.playerId && !done ? "thinking…" : "up soon"])
            )}
          />
        </div>
      }
    >
      <div className="flex w-full max-w-[84rem] items-center gap-8" data-screen-range>
        <span className="font-mono text-8xl font-black">{min}</span>
        <span className="relative h-5 flex-1 rounded-full bg-muted">
          <motion.span
            initial={{ left: "2%" }}
            animate={{ left: ["2%", "92%", "2%"] }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -top-9 grid size-24 place-items-center rounded-full bg-primary text-6xl font-black text-primary-foreground"
          >
            ?
          </motion.span>
        </span>
        <span className="font-mono text-8xl font-black">{max}</span>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        {tokenOrder.map((id, i) => (
          <motion.span
            key={`${id}-${i < count}`}
            initial={{ scale: i < count ? 0.4 : 1 }}
            animate={{ scale: 1 }}
            className={`grid size-16 place-items-center rounded-2xl border-4 ${i < count ? "border-primary bg-primary text-primary-foreground" : "border-dashed"}`}
          >
            {i < count && <Lock className="size-8" />}
          </motion.span>
        ))}
      </div>
    </Stage>
  );
}
