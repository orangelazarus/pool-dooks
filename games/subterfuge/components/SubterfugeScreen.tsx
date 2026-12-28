"use client";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useGameView } from "@/lib/game-sdk/client";
import type { SubterfugeView } from "../schema";

interface SubterfugeScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  hostId: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: Array<{ playerId: string; username: string }>;
  // From buildPlayProps (run with no viewer, so nothing secret):
  title: string;
  initialView: SubterfugeView;
}

const PHASE_TEXT: Record<SubterfugeView["phase"], string> = {
  lying: "Write a lie on your phone",
  guessing: "Find the truth on your phone",
  results: "",
};

/** Subterfuge on a shared big screen: the question, who's done, the choices, then who fooled whom. */
export function SubterfugeScreen({ shareCode, isHost, players, title, initialView }: SubterfugeScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<SubterfugeView>("subterfuge", shareCode, initialView);

  const step = { round: view.round, phase: view.phase };
  const name = (id: string) => players.find((p) => p.playerId === id)?.username ?? "Someone";
  const waitingOn = players.filter((p) => !view.actedIds.includes(p.playerId));
  const [before, after] = view.prompt.split("_____");
  const standings = [...players].sort((a, b) => (view.scores[b.playerId] ?? 0) - (view.scores[a.playerId] ?? 0));
  // The truth goes last, so the room reads the lies first.
  const results = view.results && [
    ...view.results.choices.filter((c) => !c.isTruth),
    ...view.results.choices.filter((c) => c.isTruth),
  ];

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-8 p-8 lg:p-12">
      <main className="flex flex-col gap-8 min-w-0">
        <header className="flex items-center justify-between gap-4 text-xl text-muted-foreground">
          <span className="font-semibold text-foreground">{title}</span>
          <span className="flex items-center gap-3">
            {view.multiplier > 1 && (
              <Badge variant="outline" className="text-base">
                Double points
              </Badge>
            )}
            Question {view.round + 1} of {view.totalRounds}
          </span>
        </header>

        <div className="rounded-2xl border bg-card p-8 lg:p-12 text-center text-3xl lg:text-5xl font-semibold leading-snug" data-screen-prompt>
          {before}
          {after !== undefined && (
            <span className="inline-block min-w-32 border-b-4 border-primary px-2 text-primary">
              {view.results ? view.results.answer : " "}
            </span>
          )}
          {after}
          {after === undefined && view.results && <span className="block mt-4 text-primary">{view.results.answer}</span>}
        </div>

        {view.phase !== "results" && (
          <section className="space-y-6">
            <p className="text-center text-3xl font-medium">{PHASE_TEXT[view.phase]}</p>

            {view.phase === "guessing" && view.choices && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-screen-choices>
                {view.choices.map((choice) => (
                  <div key={choice.id} className="rounded-xl border-2 bg-card px-6 py-5 text-center text-2xl lg:text-3xl font-semibold">
                    {choice.text}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3" data-screen-progress>
              {players.map((p) => {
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

            {isHost && waitingOn.length > 0 && view.actedIds.length > 0 && (
              <div className="text-center">
                <Button variant="outline" size="lg" disabled={busy} onClick={() => act("skip", step)}>
                  Stop waiting for {waitingOn.map((p) => p.username).join(", ")}
                </Button>
              </div>
            )}
          </section>
        )}

        {results && (
          <section className="space-y-3" data-screen-results>
            {results.map((choice) => (
              <div
                key={choice.id}
                className={`rounded-xl border-2 px-6 py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 ${
                  choice.isTruth
                    ? "bg-green-100 border-green-600 text-green-900 dark:bg-green-900/40 dark:border-green-500 dark:text-green-100"
                    : "bg-card"
                }`}
                data-truth={choice.isTruth || undefined}
              >
                <span className="text-2xl lg:text-3xl font-bold">
                  {choice.isTruth && "✓ "}
                  {choice.text}
                </span>
                <span className="text-lg lg:text-xl">
                  {choice.isTruth
                    ? choice.pickerIds.length > 0
                      ? `The truth · found by ${choice.pickerIds.map(name).join(", ")}`
                      : "The truth · nobody found it"
                    : `${choice.authorIds.length > 0 ? `${choice.authorIds.map(name).join(" & ")}'s lie` : "Decoy"} · ${
                        choice.pickerIds.length > 0 ? `fooled ${choice.pickerIds.map(name).join(", ")}` : "fooled nobody"
                      }`}
                </span>
              </div>
            ))}
            <p className="pt-2 text-center text-xl text-muted-foreground">
              {view.round + 1 >= view.totalRounds
                ? "Tap “See final scores” on a phone to finish"
                : "Tap “Next question” on a phone when everyone's ready"}
            </p>
          </section>
        )}
      </main>

      <aside className="rounded-2xl border bg-card p-6 self-start space-y-4" data-screen-scores>
        <h2 className="text-xl font-semibold text-muted-foreground">Scores</h2>
        {standings.map((p) => {
          const gained = view.results?.gained[p.playerId];
          return (
            <div key={p.playerId} className="flex items-center gap-3 text-2xl">
              <span className="flex-1 truncate font-medium">{p.username}</span>
              {gained ? <span className="text-lg font-semibold text-primary">+{gained}</span> : null}
              <span className="font-mono font-bold">{view.scores[p.playerId] ?? 0}</span>
            </div>
          );
        })}
      </aside>
    </div>
  );
}
