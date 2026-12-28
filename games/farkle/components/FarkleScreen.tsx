"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Dice1, Dice2, Dice3, Dice4, Dice5, Dice6 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useGameSession, useGameState } from "@/lib/game-sdk/client";
import { RULESETS, type Ruleset } from "../scoring";
import type { FarkleStatePayload } from "../schema";

const DICE_ICONS = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
const FLASH_MS = 3000;

interface FarkleScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  players: Array<{ playerId: string; username: string; avatarUrl?: string | null }>;
  // From buildPlayProps (Farkle has no secrets: everyone sees every roll):
  title: string;
  targetScore: number;
  ruleset: Ruleset;
  initialCurrentPlayerId: string;
  initialDice: number[] | null;
  initialDiceRemaining: number;
  initialTurnScore: number;
  initialScores: Record<string, number>;
}

interface TurnState {
  currentPlayerId: string;
  dice: number[] | null;
  diceRemaining: number;
  turnScore: number;
  scores: Record<string, number>;
}

/** Farkle on a shared big screen: whose turn, the dice, the turn's points and the scores. */
export function FarkleScreen({
  shareCode,
  players,
  title,
  targetScore,
  ruleset,
  initialCurrentPlayerId,
  initialDice,
  initialDiceRemaining,
  initialTurnScore,
  initialScores,
}: FarkleScreenProps) {
  const [turn, setTurn] = useState<TurnState>({
    currentPlayerId: initialCurrentPlayerId,
    dice: initialDice,
    diceRemaining: initialDiceRemaining,
    turnScore: initialTurnScore,
    scores: initialScores,
  });
  const [rollKey, setRollKey] = useState(0);
  // What just happened, shown large for a moment: a bust, hot dice, points banked.
  const [flash, setFlash] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  const { state, handleEvent } = useGameState(players, {
    tokenOrder: [],
    currentTokenId: null,
    currentPlayerId: initialCurrentPlayerId,
    tokenIndex: 0,
  });

  const name = (id: string) => state.players.find((p) => p.playerId === id)?.username ?? "Someone";

  // On the screen, the SDK hook keeps the screen here when the game ends; it shows the reveal.
  useGameSession(shareCode, {
    onSessionEvent: handleEvent,
    onEvent: (event, data) => {
      if (event !== "state") return;
      const next = data as FarkleStatePayload;
      const roller = turn.currentPlayerId;
      if (next.farkled) setFlash({ text: `${name(roller)} farkled! Turn lost.`, bad: true });
      else if (next.hotDice) setFlash({ text: `Hot dice! All six back for ${name(roller)}.`, bad: false });
      else if (next.banked && next.bankedAmount) setFlash({ text: `${name(roller)} banked ${next.bankedAmount}!`, bad: false });
      if (next.dice) setRollKey((k) => k + 1);
      setTurn({
        currentPlayerId: next.currentPlayerId,
        dice: next.dice,
        diceRemaining: next.diceRemaining,
        turnScore: next.turnScore,
        scores: next.scores,
      });
    },
  });

  const meta = RULESETS[ruleset];
  const current = name(turn.currentPlayerId);

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_22rem] gap-8 p-8 lg:p-12">
      <main className="flex flex-col gap-10 min-w-0">
        <header className="flex items-center justify-between gap-4 text-xl text-muted-foreground">
          <span className="font-semibold text-foreground">{title}</span>
          <span className="flex items-center gap-3">
            <Badge variant="outline" className="text-base">
              {meta.label}
            </Badge>
            First to {targetScore.toLocaleString("en-US")}
          </span>
        </header>

        <section className="text-center space-y-2" data-screen-turn>
          <p className="text-2xl text-muted-foreground">Rolling now</p>
          <p className="text-5xl lg:text-6xl font-bold">{current}</p>
          <p className="text-2xl">
            This turn: <span className="font-mono font-bold text-primary">{turn.turnScore}</span> unbanked
          </p>
        </section>

        <section className="min-h-48 flex flex-col items-center justify-center gap-6" data-screen-dice>
          {turn.dice ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={rollKey}
                initial={{ opacity: 0, rotate: -8, scale: 0.85 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 18 }}
                className="flex flex-wrap justify-center gap-6"
              >
                {turn.dice.map((face, i) => {
                  const Icon = DICE_ICONS[face - 1];
                  return (
                    <div key={i} className="rounded-2xl border-2 bg-card p-3" data-die-face={face}>
                      <Icon className="h-24 w-24 lg:h-32 lg:w-32" strokeWidth={1.5} />
                    </div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          ) : (
            <p className="text-3xl text-muted-foreground">
              {turn.diceRemaining} {turn.diceRemaining === 1 ? "die" : "dice"} to roll
            </p>
          )}
          <p className="text-2xl text-muted-foreground min-h-8">
            {turn.dice ? `${current} is choosing dice to keep…` : `Waiting for ${current} to roll or bank…`}
          </p>
        </section>

        <div className="min-h-16 text-center" aria-live="polite">
          {flash && (
            <p
              className={`inline-block rounded-2xl px-8 py-3 text-3xl lg:text-4xl font-bold ${
                flash.bad ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary"
              }`}
              data-screen-flash
            >
              {flash.text}
            </p>
          )}
        </div>
      </main>

      <aside className="rounded-2xl border bg-card p-6 self-start space-y-3" data-screen-scores>
        <h2 className="text-xl font-semibold text-muted-foreground">Scores</h2>
        {state.players.map((p) => {
          const score = turn.scores[p.playerId] ?? 0;
          const isCurrent = p.playerId === turn.currentPlayerId;
          return (
            <div key={p.playerId} className={`rounded-lg px-3 py-2 space-y-1 ${isCurrent ? "bg-primary/15 ring-2 ring-primary/60" : ""}`}>
              <div className="flex items-center gap-3 text-2xl">
                <span className="flex-1 truncate font-medium">{p.username}</span>
                <span className="font-mono font-bold">{score}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${Math.min(100, (score / targetScore) * 100)}%` }} />
              </div>
            </div>
          );
        })}
      </aside>
    </div>
  );
}
