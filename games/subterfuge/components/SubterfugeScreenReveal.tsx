"use client";
import { Podium, type StagePlayer } from "@/lib/game-sdk/client";

interface SubterfugeScreenRevealProps {
  players: StagePlayer[];
  title: string;
  standings: Array<{ playerId: string; player: string; score: number }>;
  rounds: Array<{
    prompt: string;
    answer: string;
    choices: Array<{ text: string; isTruth: boolean; authors: string[]; pickers: string[] }>;
  }>;
}

export function SubterfugeScreenReveal({ players, title, standings, rounds }: SubterfugeScreenRevealProps) {
  const best = rounds
    .flatMap((r) => r.choices.filter((c) => !c.isTruth && c.authors.length > 0).map((c) => ({ ...c, prompt: r.prompt })))
    .sort((a, b) => b.pickers.length - a.pickers.length)[0];
  const top = standings[0]?.score ?? 0;
  return (
    <Podium
      title={title}
      players={players}
      rows={standings.map((s) => ({ id: s.playerId, name: s.player, score: s.score.toLocaleString("en-US") }))}
      winners={standings.filter((s) => s.score === top).map((s) => s.playerId)}
      detail={`Best liar and lie detector over ${rounds.length} question${rounds.length === 1 ? "" : "s"}`}
    >
      {best && best.pickers.length > 0 && (
        <div className="max-w-[70rem] rounded-3xl bg-card px-10 py-6 text-center">
          <p className="text-xl text-muted-foreground">Lie of the game: {best.prompt.replace("_____", "____")}</p>
          <p className="text-4xl font-bold text-primary">“{best.text}”</p>
          <p className="text-xl">
            {best.authors.join(" & ")} fooled {best.pickers.join(", ")}
          </p>
        </div>
      )}
    </Podium>
  );
}
