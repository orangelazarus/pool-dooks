"use client";
import { Podium, type StagePlayer } from "@/lib/game-sdk/client";

interface FarkleScreenRevealProps {
  players: StagePlayer[];
  title: string;
  targetScore: number;
  standings: Array<{ playerId: string; player: string; score: number }>;
}

export function FarkleScreenReveal({ players, title, targetScore, standings }: FarkleScreenRevealProps) {
  const reached = (standings[0]?.score ?? 0) >= targetScore;
  return (
    <Podium
      title={title}
      players={players}
      rows={standings.map((s) => ({ id: s.playerId, name: s.player, score: s.score.toLocaleString("en-US") }))}
      detail={reached ? `First to reach ${targetScore.toLocaleString("en-US")} points` : "Everyone else has left the game"}
    />
  );
}
