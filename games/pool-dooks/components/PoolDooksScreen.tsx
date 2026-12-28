"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Burst, PlayerRail, PlayerTag, Stage, useGameSession, type StagePlayer } from "@/lib/game-sdk/client";
import { Progress } from "@/components/ui/progress";
import type { PoolDookToken } from "../schema";

interface GivenAnswer {
  value: string;
  username: string;
}

interface PoolDooksScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  players: StagePlayer[];
  // From buildPlayProps. The words given are public during play (the phones show them); the story isn't.
  tokenOrder: string[];
  tokens: PoolDookToken[];
  initialCurrentTokenId: string;
  initialCurrentPlayerId: string;
  initialTokenIndex: number;
  initialAnswers?: Record<string, GivenAnswer>;
}

/** How long a new word holds the screen. */
const WORD_MS = 2500;

/** For anyone who has forgotten their grammar. */
const HELP: Record<string, string> = {
  noun: "A person, place or thing",
  "plural noun": "More than one person, place or thing",
  verb: "Something you do",
  "verb -ing": "Something you do, ending in -ing",
  "verb past tense": "Something you did",
  adjective: "A word that describes something",
  adverb: "How something is done, often ending in -ly",
  exclamation: "Something you'd shout",
};

/**
 * Pool Dooks on a shared big screen: whose turn, what kind of word, and each
 * word as it lands. The story itself waits for the reveal.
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
  const [turn, setTurn] = useState({ tokenId: initialCurrentTokenId, playerId: initialCurrentPlayerId, index: initialTokenIndex });
  const [given, setGiven] = useState<Record<string, GivenAnswer>>(initialAnswers ?? {});
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(null), WORD_MS);
    return () => clearTimeout(timer);
  }, [fresh]);

  // On the screen, the SDK hook refreshes the page when the game ends; it then shows the story.
  useGameSession(shareCode, {
    onSessionEvent: (event) => {
      if (event.type === "turn:changed") {
        const { currentTokenId, currentPlayerId, tokenIndex } = event.payload;
        setTurn({ tokenId: currentTokenId, playerId: currentPlayerId, index: tokenIndex });
      }
      if (event.type === "answer:confirmed" && event.payload.answer) {
        const { tokenId, answer } = event.payload;
        setGiven((prev) => ({ ...prev, [tokenId]: { value: answer.value, username: answer.username } }));
        setFresh(tokenId);
      }
    },
  });

  const tokenOf = (id: string) => tokens.find((t) => t.id === id);
  const idOf = (username: string) => players.find((p) => p.username === username)?.playerId ?? "";
  const token = tokenOf(turn.tokenId);
  const label = token?.label ?? "a word";
  const filled = tokenOrder.filter((id) => given[id]);
  const done = filled.length >= tokenOrder.length;
  const word = fresh ? given[fresh] : null;
  const counts = Object.fromEntries(
    players.map((p) => {
      const n = filled.filter((id) => given[id].username === p.username).length;
      return [p.playerId, `${n} word${n === 1 ? "" : "s"}`];
    })
  );
  const active = word ? idOf(word.username) : done ? null : turn.playerId;

  return (
    <Stage
      title="Pool Dooks"
      status={`${filled.length} of ${tokenOrder.length} words`}
      headlineKey={word ? `word-${fresh}` : `turn-${turn.index}-${done}`}
      headline={
        word ? (
          <>
            <PlayerTag players={players} id={idOf(word.username)} name={word.username} /> says…
          </>
        ) : done ? (
          "That's every word! Here comes the story…"
        ) : (
          <>
            <PlayerTag players={players} id={turn.playerId} />, give us a word!
          </>
        )
      }
      detail={
        word
          ? `for “${tokenOf(fresh!)?.label ?? "word"}”`
          : done
            ? null
            : "Nobody knows the story yet. Every word goes into it, sight unseen."
      }
      footer={<PlayerRail players={players} states={active ? { [active]: "active" } : {}} values={counts} />}
    >
      <Progress value={(filled.length / Math.max(1, tokenOrder.length)) * 100} className="h-3 w-full max-w-[70rem]" />
      <div className="flex min-h-56 flex-col items-center justify-center gap-4" data-screen-turn={done ? undefined : ""}>
        {word ? (
          <Burst key={fresh}>{word.value}</Burst>
        ) : (
          !done && (
            <>
              <p className="rounded-3xl border-4 border-dashed border-primary px-14 py-6 text-center text-7xl font-black text-primary">{label}</p>
              <p className="text-2xl text-muted-foreground">{HELP[token?.type ?? ""] ?? (token && token.type !== "custom" && token.type !== label ? token.type : "")}</p>
            </>
          )
        )}
      </div>
      {filled.length > 0 && (
        <section className="flex max-w-[90rem] flex-wrap justify-center gap-3" data-screen-words>
          {filled.map((id) => (
            <motion.div key={id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl bg-card px-4 py-2 text-center">
              <p className={filled.length > 16 ? "text-xl font-bold" : "text-2xl font-bold"}>{given[id].value}</p>
              <p className="text-base text-muted-foreground">{tokenOf(id)?.label ?? "word"}</p>
            </motion.div>
          ))}
        </section>
      )}
    </Stage>
  );
}
