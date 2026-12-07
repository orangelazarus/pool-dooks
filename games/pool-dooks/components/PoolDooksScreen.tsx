"use client";
import { useState } from "react";
import { useGameSession, useGameState } from "@/lib/game-sdk/client";
import { Progress } from "@/components/ui/progress";
import { TOKEN_COLORS } from "./BlankNode";
import type { PoolDookToken } from "../schema";

interface GivenAnswer {
  value: string;
  username: string;
}

interface PoolDooksScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  players: Array<{ playerId: string; username: string }>;
  // From buildPlayProps. The words given are public during play (the phones show them); the story isn't.
  tokenOrder: string[];
  tokens: PoolDookToken[];
  initialCurrentTokenId: string;
  initialCurrentPlayerId: string;
  initialTokenIndex: number;
  initialAnswers?: Record<string, GivenAnswer>;
}

/**
 * Pool Dooks on a shared big screen: whose turn, what kind of word, and the
 * words so far. The story itself waits for the reveal, which the screen shows large.
 */
export function PoolDooksScreen({
  shareCode,
  players,
  tokenOrder,
  tokens,
  initialCurrentTokenId,
  initialCurrentPlayerId,
  initialTokenIndex,
  initialAnswers,
}: PoolDooksScreenProps) {
  const tokenMap = new Map(tokens.map((t) => [t.id, t]));
  const { state, handleEvent } = useGameState(players);
  const [turn, setTurn] = useState({
    tokenId: initialCurrentTokenId,
    playerId: initialCurrentPlayerId,
    index: initialTokenIndex,
  });
  const [given, setGiven] = useState<Record<string, GivenAnswer>>(initialAnswers ?? {});

  // On the screen, the SDK hook keeps the screen here when the game ends; it shows the reveal.
  useGameSession(shareCode, {
    onSessionEvent: (event) => {
      handleEvent(event);
      if (event.type === "turn:changed") {
        const { currentTokenId, currentPlayerId, tokenIndex } = event.payload;
        setTurn({ tokenId: currentTokenId, playerId: currentPlayerId, index: tokenIndex });
      }
      if (event.type === "answer:confirmed" && event.payload.answer) {
        const { tokenId, answer } = event.payload;
        setGiven((prev) => ({ ...prev, [tokenId]: { value: answer.value, username: answer.username } }));
      }
    },
  });

  const token = tokenMap.get(turn.tokenId);
  const current = state.players.find((p) => p.playerId === turn.playerId)?.username ?? "Someone";
  const filled = tokenOrder.filter((id) => given[id]);
  const done = filled.length >= tokenOrder.length;

  return (
    <div className="flex-1 flex flex-col gap-10 p-8 lg:p-12">
      <header className="space-y-3">
        <div className="flex justify-between text-xl text-muted-foreground">
          <span>
            Blank {Math.min(turn.index + 1, tokenOrder.length)} of {tokenOrder.length}
          </span>
          <span>{filled.length} filled</span>
        </div>
        <Progress value={(filled.length / Math.max(1, tokenOrder.length)) * 100} className="h-3" />
      </header>

      <section className="rounded-2xl border bg-card p-8 lg:p-12 text-center space-y-5" data-screen-turn>
        {done ? (
          <p className="text-4xl lg:text-5xl font-semibold">All blanks filled! Here comes the story…</p>
        ) : (
          <>
            <p className="text-3xl text-muted-foreground">
              <span className="font-semibold text-foreground">{current}</span>, on your phone:
            </p>
            <p
              className={`inline-block rounded-full border-2 px-8 py-3 text-5xl lg:text-6xl font-bold ${
                TOKEN_COLORS[token?.type ?? "custom"]
              }`}
            >
              {token?.label ?? "a word"}
            </p>
          </>
        )}
      </section>

      {filled.length > 0 && (
        <section className="space-y-4" data-screen-words>
          <h2 className="text-xl font-semibold text-muted-foreground">The words so far</h2>
          <div className="flex flex-wrap gap-4">
            {filled.map((id) => {
              const t = tokenMap.get(id);
              return (
                <div key={id} className="rounded-xl border-2 bg-card px-5 py-3 space-y-1">
                  <p className="text-3xl font-bold">{given[id].value}</p>
                  <p className="text-base text-muted-foreground">
                    {t?.label ?? "word"} · {given[id].username}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
