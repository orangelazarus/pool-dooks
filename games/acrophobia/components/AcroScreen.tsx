"use client";
import { Check, Crown, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useGameView } from "@/lib/game-sdk/client";
import type { AcroView } from "../schema";

interface AcroScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: Array<{ playerId: string; username: string }>;
  // From buildPlayProps (run with no viewer, so nothing secret):
  title: string;
  initialView: AcroView;
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** Acrophobia on a shared big screen: the acronym, who's done, the entries, then who wrote what. */
export function AcroScreen({ shareCode, isHost, players, title, initialView }: AcroScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<AcroView>("acrophobia", shareCode, initialView);

  const faceoff = view.stage === "faceoff";
  const step = { round: view.round, phase: view.phase };
  const name = (id: string) => players.find((p) => p.playerId === id)?.username ?? "Someone";
  const expected = players.filter((p) => view.expectedIds.includes(p.playerId));
  const waitingOn = expected.filter((p) => !view.actedIds.includes(p.playerId));
  const lastFaceoff = faceoff && view.stageRound + 1 >= view.faceoffRounds;
  const standings = [...players].sort((a, b) => (view.scores[b.playerId] ?? 0) - (view.scores[a.playerId] ?? 0));
  const results =
    view.results && [...view.results.entries].sort((a, b) => b.voterIds.length - a.voterIds.length || a.at - b.at);

  const instruction =
    view.phase === "choosing"
      ? `${name(view.chooserId ?? "")} is picking the category`
      : view.phase === "writing"
        ? faceoff
          ? `${(view.finalists ?? []).map(name).join(" and ")}: write on your phone`
          : "Write your answer on your phone"
        : view.phase === "voting"
          ? faceoff
            ? "Everyone else: vote on your phone"
            : "Vote for your favourite on your phone"
          : "";

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-8 p-8 lg:p-12">
      <main className="flex flex-col gap-8 min-w-0">
        <header className="flex items-center justify-between gap-4 text-xl text-muted-foreground">
          <span className="font-semibold text-foreground">{title}</span>
          {faceoff ? (
            <Badge className="text-base">
              Face-off {view.stageRound + 1} of {view.faceoffRounds}
            </Badge>
          ) : (
            <span>
              Round {view.round + 1} · first to {view.target} goes to the face-off
            </span>
          )}
        </header>

        {faceoff && view.finalists && (
          <p className="text-center text-3xl font-semibold" data-screen-finalists>
            {view.finalists.map(name).join(" vs ")}
          </p>
        )}

        <div className="rounded-2xl border bg-card p-8 lg:p-12 text-center space-y-4" data-screen-acronym>
          {view.category && (
            <Badge variant="outline" className="text-xl px-4 py-1">
              {view.category}
            </Badge>
          )}
          {view.phase === "choosing" ? (
            <p className="text-4xl font-semibold text-muted-foreground">A new category is coming…</p>
          ) : (
            <div className="flex justify-center gap-6 font-mono text-7xl lg:text-9xl font-bold tracking-widest text-primary">
              {view.acronym.split("").map((letter, i) => (
                <span key={i}>{letter}</span>
              ))}
            </div>
          )}
        </div>

        {view.phase !== "results" && (
          <section className="space-y-6">
            <p className="text-center text-3xl font-medium">{instruction}</p>

            {view.phase === "voting" && view.entries && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-screen-entries>
                {view.entries.map((entry) => (
                  <div key={entry.id} className="rounded-xl border-2 bg-card px-6 py-5 text-center text-2xl lg:text-3xl font-semibold">
                    {entry.text}
                  </div>
                ))}
              </div>
            )}

            {view.phase !== "choosing" && (
              <div className="flex flex-wrap justify-center gap-3" data-screen-progress>
                {expected.map((p) => {
                  const done = view.actedIds.includes(p.playerId);
                  return (
                    <span
                      key={p.playerId}
                      className={`flex items-center gap-2 rounded-full border px-5 py-2 text-xl ${
                        done ? "bg-primary/15 border-primary/60 font-semibold" : "text-muted-foreground"
                      }`}
                    >
                      {done && <Check className="h-5 w-5 text-primary" />}
                      {p.username}
                    </span>
                  );
                })}
              </div>
            )}

            {isHost && waitingOn.length > 0 && (view.phase === "choosing" || view.actedIds.length > 0) && (
              <div className="text-center">
                <Button variant="outline" size="lg" disabled={busy} onClick={() => act("skip", step)}>
                  {view.phase === "choosing"
                    ? "Pick a random category"
                    : `Stop waiting for ${waitingOn.map((p) => p.username).join(", ")}`}
                </Button>
              </div>
            )}
          </section>
        )}

        {results && (
          <section className="space-y-3" data-screen-results>
            {results.length === 0 && <p className="text-center text-2xl text-muted-foreground">Nobody answered this one.</p>}
            {results.map((entry) => {
              const won = entry.id === view.results!.winnerEntryId;
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border-2 px-6 py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 ${
                    won ? "bg-primary/15 border-primary/60" : "bg-card"
                  }`}
                  data-winner={won || undefined}
                >
                  <span className="flex items-center gap-3 text-2xl lg:text-3xl font-bold">
                    {won && <Crown className="h-7 w-7 text-primary shrink-0" />}
                    {entry.id === view.results!.fastestEntryId && <Zap className="h-7 w-7 text-primary shrink-0" />}
                    {entry.text}
                  </span>
                  <span className="text-lg lg:text-xl">
                    {name(entry.authorId)} · {seconds(entry.at)} ·{" "}
                    {entry.voterIds.length > 0
                      ? `${entry.voterIds.length} vote${entry.voterIds.length === 1 ? "" : "s"} (${entry.voterIds.map(name).join(", ")})`
                      : "no votes"}
                  </span>
                </div>
              );
            })}
            {!faceoff && (
              <p className="text-center text-lg text-muted-foreground">
                <Crown className="inline h-5 w-5" /> winner +{view.acronym.length} · <Zap className="inline h-5 w-5" /> fastest
                with a vote +2 · voting for the winner +1 · no vote, no points
              </p>
            )}
            <p className="pt-2 text-center text-xl text-muted-foreground">
              {lastFaceoff ? "Tap “See who won” on a phone to finish" : "Tap “Next round” on a phone when everyone's ready"}
            </p>
          </section>
        )}
      </main>

      <aside className="rounded-2xl border bg-card p-6 self-start space-y-4" data-screen-scores>
        <h2 className="text-xl font-semibold text-muted-foreground">
          {faceoff ? "Face-off votes · main score" : `Scores · first to ${view.target}`}
        </h2>
        {standings.map((p) => {
          const gained = view.results?.gained[p.playerId];
          const finalist = view.finalists?.includes(p.playerId);
          return (
            <div key={p.playerId} className={`flex items-center gap-3 text-2xl ${faceoff && !finalist ? "opacity-60" : ""}`}>
              <span className="flex-1 truncate font-medium">{p.username}</span>
              {gained ? <span className="text-lg font-semibold text-primary">+{gained}</span> : null}
              {faceoff && finalist && (
                <span className="font-mono font-bold text-primary">{view.faceoffScores[p.playerId] ?? 0}</span>
              )}
              <span className={`font-mono ${faceoff ? "text-muted-foreground" : "font-bold"}`}>{view.scores[p.playerId] ?? 0}</span>
            </div>
          );
        })}
      </aside>
    </div>
  );
}
