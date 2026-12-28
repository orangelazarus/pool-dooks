"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Gamepad2, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { contentAction } from "@/lib/game-sdk/client";
import { ARENAS, GOALS, OBSTACLES, WINS_NEEDED } from "../schema";

interface JoustGame {
  id: string;
  title: string;
  description: string;
}

function Choice({ label, options, value, onChange }: { label: string; options: readonly string[]; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex-1 space-y-1.5">
      <Label>{label}</Label>
      <Select value={options[value]} onValueChange={(v) => v && onChange(options.indexOf(v))}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function BrowsePage() {
  const router = useRouter();
  const [games, setGames] = useState<JoustGame[]>([]);
  const [arena, setArena] = useState(0);
  const [obstacles, setObstacles] = useState(1);
  const [goal, setGoal] = useState(0);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    contentAction<JoustGame[]>("bumper_joust", "list", undefined, "GET")
      .then(setGames)
      .catch(() => {});
  }, []);

  const play = (id: string) => router.push(`/sessions/new?gameType=bumper_joust&gameContentId=${id}`);

  const handleCreate = async () => {
    setCreating(true);
    try {
      play((await contentAction<{ id: string }>("bumper_joust", "create", { arena, obstacles, goal })).id);
    } catch {
      toast.error("Failed to create game");
      setCreating(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-8">
        <Swords className="h-7 w-7 text-pool" />
        <div>
          <h1 className="text-2xl font-bold">Bumper Joust</h1>
          <p className="text-muted-foreground text-sm">Bumper cars with jousting lances, for 1 to 4 players</p>
        </div>
      </div>

      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="text-base">Create a New Game</CardTitle>
          <CardDescription>
            Build up speed, point your lance and knock the others out of their seats. First to {WINS_NEEDED} rounds wins.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Choice label="Goal" options={GOALS} value={goal} onChange={setGoal} />
            <p className="text-xs text-muted-foreground">
              {goal === 1
                ? "Be the only working car on the hill in the middle and your time runs: 20 seconds win the round, or 10 with three or more cars. Knocked out? You're back in a few seconds."
                : "Knock everybody else out of their seat to win the round."}
            </p>
          </div>
          <div className="flex gap-4">
            <Choice label="Arena" options={ARENAS} value={arena} onChange={setArena} />
            <Choice label="Obstacles" options={OBSTACLES} value={obstacles} onChange={setObstacles} />
          </div>
          <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
            <li>The faster you close in, the harder your lance hits, and theirs hits you</li>
            <li>
              Ram a car enough and it breaks and goes haywire, driving itself all over the place. Its driver can still aim
            </li>
            <li>Jump over a lance for one jump point; green arrows give you more, up to three</li>
            <li>
              Right click to block just before a lance lands, aiming at the attacker. Time it perfectly and they take the
              damage instead. It does nothing if you drive into a lance that is standing still
            </li>
            <li>Each block uses one up, hit or miss. You start with one; blue shields give you more, up to three</li>
            <li>Aim up for the face, or drop off a deck and stab from above: the longer the fall, the harder the hit</li>
            <li>Start it with nobody else in the lobby to play against three computer drivers</li>
            <li>Everyone plays at once, in real time. Best with a mouse and keyboard, or a gamepad</li>
            <li>Players connect to the host directly, so the host and players can learn each other&apos;s IP address</li>
            <li>
              Have the{" "}
              <a
                href="https://github.com/orangelazarus/bumperjoust/releases/latest"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                downloaded game
              </a>
              ? Choose &quot;Join online game&quot; in it and type the share code
            </li>
          </ul>
          <Button onClick={handleCreate} disabled={creating} className="w-full gap-2">
            <Gamepad2 className="h-4 w-4" />
            {creating ? "Creating..." : "Create & Start Session"}
          </Button>
        </CardContent>
      </Card>

      {games.length > 0 && (
        <div>
          <h2 className="font-semibold mb-3 text-sm text-muted-foreground uppercase tracking-wide">Recent Games</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {games.map((g) => (
              <Card key={g.id}>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <p className="text-sm">{g.description}</p>
                  <Button size="sm" variant="outline" onClick={() => play(g.id)}>
                    Play
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
