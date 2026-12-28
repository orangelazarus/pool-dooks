"use client";
import { Podium, type StagePlayer } from "@/lib/game-sdk/client";

interface AcroScreenRevealProps {
  players: StagePlayer[];
  title: string;
  champions: string[];
  finalists: Array<{ player: string; forfeited?: boolean; faceoff: number; score: number }>;
  standings: Array<{ playerId: string; player: string; score: number }>;
  rounds: Array<{ acronym: string; category: string | null; entries: Array<{ text: string; author: string; votes: number; won: boolean }> }>;
}

export function AcroScreenReveal({ players, title, champions, finalists, standings, rounds }: AcroScreenRevealProps) {
  const duel = (player: string) => finalists.find((f) => f.player === player);
  const place = (player: string) => (champions.includes(player) ? 0 : duel(player) ? 1 : 2);
  const rows = [...standings]
    .sort((a, b) => place(a.player) - place(b.player) || b.score - a.score)
    .map((s) => {
      const f = duel(s.player);
      return { id: s.playerId, name: s.player, score: f ? `${f.faceoff} face-off vote${f.faceoff === 1 ? "" : "s"}` : `${s.score} points` };
    });
  const best = rounds.flatMap((r) => r.entries.map((e) => ({ ...e, acronym: r.acronym, category: r.category }))).sort((a, b) => b.votes - a.votes)[0];
  const left = finalists.find((f) => f.forfeited);

  return (
    <Podium
      title={title}
      players={players}
      rows={rows}
      winners={standings.filter((s) => champions.includes(s.player)).map((s) => s.playerId)}
      detail={left ? `${left.player} left the face-off` : finalists.length > 0 ? `Face-off: ${finalists.map((f) => `${f.player} ${f.faceoff}`).join(", ")}` : null}
    >
      {best && best.votes > 0 && (
        <div className="max-w-[70rem] rounded-3xl bg-card px-10 py-6 text-center">
          <p className="text-xl text-muted-foreground">
            Most voted: {best.acronym}
            {best.category && `, about “${best.category}”`}
          </p>
          <p className="text-4xl font-bold text-primary">“{best.text}”</p>
          <p className="text-xl">
            {best.author}, {best.votes} vote{best.votes === 1 ? "" : "s"}
          </p>
        </div>
      )}
    </Podium>
  );
}
