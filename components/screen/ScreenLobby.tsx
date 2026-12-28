"use client";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Crown, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useSession";
import { playerColor } from "@/lib/game-sdk/client";
import { QrCode } from "./QrCode";

interface ScreenLobbyProps {
  shareCode: string;
  gameDisplayName: string;
  subtitle: string;
  hostId: string;
  /** The viewer is the host: they get Start and can remove players. */
  isHost: boolean;
  minPlayers: number;
  maxPlayers: number;
  initialPlayers: Array<{ playerId: string; username: string; seat?: number }>;
}

const noSubscription = () => () => {};

/** The lobby on a big screen: how to join, who has, and the host's Start button. */
export function ScreenLobby({
  shareCode,
  gameDisplayName,
  subtitle,
  hostId,
  isHost,
  minPlayers,
  maxPlayers,
  initialPlayers,
}: ScreenLobbyProps) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  // The address comes from the browser so a local or preview server shows its own.
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => null
  );
  const joinUrl = origin && `${origin}/sessions/${shareCode}`;

  // The roster is the server's; joins and leaves show at once, then the page is
  // fetched again and its roster replaces ours (as in the phone lobby).
  const serverKey = initialPlayers.map((p) => p.playerId).join(",");
  const [roster, setRoster] = useState({ key: serverKey, players: initialPlayers });
  if (roster.key !== serverKey) setRoster({ key: serverKey, players: initialPlayers });
  const players = roster.players;

  useSession(shareCode, (event) => {
    if (event.type === "session:started") router.refresh();
    if (event.type === "player:joined") {
      const { playerId, username } = event.payload;
      setRoster((r) => (r.players.some((p) => p.playerId === playerId) ? r : { ...r, players: [...r.players, { playerId, username }] }));
      router.refresh();
    }
    if (event.type === "player:left") {
      const { playerId } = event.payload;
      setRoster((r) => ({ ...r, players: r.players.filter((p) => p.playerId !== playerId) }));
      router.refresh();
    }
    if (event.type === "host:changed") router.refresh();
  });

  const start = async () => {
    setStarting(true);
    try {
      const res = await fetch(`/api/sessions/${shareCode}/start`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Failed to start game");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to start game");
      setStarting(false);
    }
  };

  const remove = async (playerId: string, username: string) => {
    if (!window.confirm(`Remove ${username}? They won't be able to rejoin.`)) return;
    setRemoving(playerId);
    try {
      const res = await fetch(`/api/sessions/${shareCode}/kick`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Something went wrong");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setRemoving(null);
    }
  };

  const needed = minPlayers - players.length;

  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-10 px-8 py-10">
      <div className="text-center space-y-2">
        <h1 className="text-7xl font-black">{gameDisplayName}</h1>
        {subtitle && <p className="text-xl text-muted-foreground">{subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-12">
        <div className="text-center space-y-3">
          <p className="text-xl text-muted-foreground">Join on your phone at</p>
          <p className="text-3xl font-semibold" data-join-url>
            {joinUrl ? joinUrl.replace(/^https?:\/\//, "") : " "}
          </p>
          <p className="text-xl text-muted-foreground">or enter the code</p>
          <p className="text-8xl font-mono font-black tracking-[0.2em] text-primary" data-share-code>
            {shareCode}
          </p>
        </div>
        {joinUrl && <QrCode text={joinUrl} className="h-72 w-72 rounded-2xl" />}
      </div>

      <div className="w-full max-w-3xl space-y-4">
        <p className="text-center text-lg text-muted-foreground">
          {players.length} of {maxPlayers} players
          {needed > 0 && ` · ${needed} more needed to start`}
        </p>
        <div className="flex flex-wrap justify-center gap-3" data-screen-roster>
          {players.map((p) => (
            <div key={p.playerId} className="flex animate-in zoom-in-50 items-center gap-2 rounded-full px-6 py-2 text-3xl font-bold text-[#10222e]" style={{ background: playerColor(players, p.playerId) }}>
              {p.playerId === hostId && <Crown className="h-6 w-6" />}
              {p.username}
              {isHost && (
                <button
                  className="ml-1 rounded-full p-1 hover:bg-black/10"
                  aria-label={`Remove ${p.username}`}
                  disabled={removing !== null}
                  onClick={() => remove(p.playerId, p.username)}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {isHost ? (
        <Button size="lg" className="h-14 px-10 text-xl gap-2" disabled={starting || needed > 0} onClick={start}>
          <Play className="h-6 w-6" />
          {starting ? "Starting…" : "Start game"}
        </Button>
      ) : (
        <p className="text-xl text-muted-foreground">Waiting for the host to start the game…</p>
      )}
    </div>
  );
}
