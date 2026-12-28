"use client";
import { Podium, type StagePlayer } from "@/lib/game-sdk/client";

interface DiscusScreenRevealProps {
  players: StagePlayer[];
  title: string;
  standings: Array<{ playerId: string; player: string; total: number }>;
  rounds: Array<{ category: string; puzzle: string; winner: string; won: number }>;
  bonus: { player: string; category: string; puzzle: string; picks: string[]; won: boolean } | null;
}

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

export function DiscusScreenReveal({ players, title, standings, rounds, bonus }: DiscusScreenRevealProps) {
  // Computer players have no seat of their own; keep them clear of the real ones' colors.
  const table = [
    ...players,
    ...standings
      .filter((s) => !players.some((p) => p.playerId === s.playerId))
      .map((s, i) => ({ playerId: s.playerId, username: s.player, seat: players.length + i })),
  ];
  const best = standings[0]?.total ?? 0;
  return (
    <Podium
      title={title}
      players={table}
      rows={standings.map((s) => ({ id: s.playerId, name: s.player, score: money(s.total) }))}
      winners={best > 0 ? standings.filter((s) => s.total === best).map((s) => s.playerId) : []}
      detail={
        bonus &&
        (bonus.won
          ? `${bonus.player} solved the bonus puzzle: “${bonus.puzzle}”`
          : `The bonus puzzle was “${bonus.puzzle}”. ${bonus.player} didn't get it.`)
      }
    >
      <ul className="grid grid-cols-2 gap-x-10 gap-y-2 text-xl">
        {rounds.map((r, i) => (
          <li key={i}>
            <strong>{r.puzzle}</strong>{" "}
            <span className="text-muted-foreground">
              {r.winner}, {money(r.won)}
            </span>
          </li>
        ))}
      </ul>
    </Podium>
  );
}
