"use client";
import { Standings } from "@/lib/game-sdk/client";

interface JoustRevealProps {
  settings: string;
  /** Null if the match ended before anyone won it. */
  standings: Array<{ playerId: string; player: string; wins: number }> | null;
}

export function JoustReveal({ settings, standings }: JoustRevealProps) {
  return (
    <div className="space-y-6">
      <div className="text-center space-y-1">
        <h2 className="text-2xl font-bold">{standings ? `${standings[0].player} wins the joust!` : "Match abandoned"}</h2>
        <p className="text-sm text-muted-foreground">{settings}</p>
      </div>
      {standings ? (
        <Standings
          rows={standings.map((s) => ({
            id: s.playerId,
            name: s.player,
            score: `${s.wins} ${s.wins === 1 ? "round" : "rounds"}`,
          }))}
        />
      ) : (
        <p className="text-center text-sm text-muted-foreground">Everyone else left before it was decided.</p>
      )}
    </div>
  );
}
