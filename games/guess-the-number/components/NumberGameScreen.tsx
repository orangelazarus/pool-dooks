"use client";
import { Check } from "lucide-react";
import { useGameSession, useGameState } from "@/lib/game-sdk/client";
import { Progress } from "@/components/ui/progress";

interface NumberGameScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  players: Array<{ playerId: string; username: string }>;
  // From buildPlayProps (the secret number isn't in it, and guesses never are):
  title: string;
  min: number;
  max: number;
  tokenOrder: string[];
  initialCurrentTokenId: string;
  initialCurrentPlayerId: string;
  initialTokenIndex: number;
}

/** Guess the Number on a shared big screen: the range, whose turn, and who has guessed, never what. */
export function NumberGameScreen({
  shareCode,
  players,
  title,
  min,
  max,
  tokenOrder,
  initialCurrentTokenId,
  initialCurrentPlayerId,
  initialTokenIndex,
}: NumberGameScreenProps) {
  const { state, handleEvent } = useGameState(players, {
    tokenOrder,
    currentTokenId: initialCurrentTokenId,
    currentPlayerId: initialCurrentPlayerId,
    tokenIndex: initialTokenIndex,
  });
  // On the screen, the SDK hook keeps the screen here when the game ends; it shows the reveal.
  useGameSession(shareCode, { onSessionEvent: handleEvent });

  // Turns go in token order, so everyone before the current turn has guessed.
  const guessed = (playerId: string) => {
    const at = tokenOrder.indexOf(`guess_${playerId}`);
    return at !== -1 && at < state.tokenIndex;
  };
  const guessedCount = Math.min(state.tokenIndex, tokenOrder.length);
  const current = state.players.find((p) => p.playerId === state.currentPlayerId)?.username ?? "Someone";
  const done = guessedCount >= tokenOrder.length;

  return (
    <div className="flex-1 flex flex-col gap-10 p-8 lg:p-12">
      <header className="flex items-center justify-between gap-4 text-xl text-muted-foreground">
        <span className="font-semibold text-foreground">{title}</span>
        <span>
          {guessedCount} of {tokenOrder.length} guessed
        </span>
      </header>
      <Progress value={(guessedCount / Math.max(1, tokenOrder.length)) * 100} className="h-3" />

      <section className="rounded-2xl border bg-card p-8 lg:p-12 text-center space-y-6" data-screen-range>
        <p className="text-3xl text-muted-foreground">Guess a number between</p>
        <p className="font-mono text-7xl lg:text-8xl font-bold text-primary">
          {min} – {max}
        </p>
        <p className="text-3xl font-semibold" data-screen-turn>
          {done ? "Everyone's guessed! Who got closest?" : `${current}, guess on your phone`}
        </p>
      </section>

      <section className="flex flex-wrap justify-center gap-3" data-screen-progress>
        {state.players.map((p) => {
          const isDone = guessed(p.playerId);
          const isCurrent = p.playerId === state.currentPlayerId && !done;
          return (
            <span
              key={p.playerId}
              className={`flex items-center gap-2 rounded-full border px-5 py-2 text-xl ${
                isDone
                  ? "bg-primary/15 border-primary/60 font-semibold"
                  : isCurrent
                    ? "ring-2 ring-primary font-semibold"
                    : "text-muted-foreground"
              }`}
            >
              {isDone && <Check className="h-5 w-5 text-primary" />}
              {p.username}
            </span>
          );
        })}
      </section>
    </div>
  );
}
