"use client";
import { Fragment } from "react";
import { motion } from "framer-motion";
import { Crown, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  PlayerRail,
  PlayerTag,
  Stage,
  useGameView,
  useSteps,
  type SeatState,
  type StagePlayer,
} from "@/lib/game-sdk/client";
import { cn } from "@/lib/utils";
import type { AcroView } from "../schema";

interface AcroScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: StagePlayer[];
  // From buildPlayProps (run with no viewer, so nothing secret):
  title: string;
  initialView: AcroView;
}

const BEAT_MS = 2400;

/** An answer with the letters it had to start with picked out. */
function Lettered({ text }: { text: string }) {
  return text.split(" ").map((word, i) => {
    const at = word.search(/[a-z]/i);
    return (
      <Fragment key={i}>
        {i > 0 && " "}
        {at === -1 ? (
          word
        ) : (
          <>
            {word.slice(0, at)}
            <span className="text-primary">{word[at].toUpperCase()}</span>
            {word.slice(at + 1)}
          </>
        )}
      </Fragment>
    );
  });
}

/** Acrophobia on a shared big screen: the letters, the answers, then one by one who wrote what and who voted for it. */
export function AcroScreen({ shareCode, isHost, players, title, initialView }: AcroScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<AcroView>("acrophobia", shareCode, initialView);

  const { results } = view;
  // A full table's answers need three columns to stay readable.
  const crowded = (view.entries ?? results?.entries ?? []).length > 6;
  const grid = cn("grid w-full", crowded ? "grid-cols-3 gap-3" : "max-w-[88rem] grid-cols-2 gap-4");
  const faceoff = view.stage === "faceoff";
  // Fewest votes first, so the winner comes last.
  const reveal = results
    ? [...results.entries].sort(
        (a, b) =>
          Number(a.id === results.winnerEntryId) - Number(b.id === results.winnerEntryId) ||
          a.voterIds.length - b.voterIds.length ||
          b.at - a.at
      )
    : [];
  const step = useSteps(`${view.round}-${view.phase}`, results ? reveal.length + 1 : 0, BEAT_MS);
  const now = reveal[step - 1];
  const finished = results !== null && step > reveal.length;

  const name = (id: string) => players.find((p) => p.playerId === id)?.username ?? "Someone";
  const tag = (id: string) => <PlayerTag key={id} players={players} id={id} />;
  const tags = (ids: string[]) => ids.map((id, i) => <span key={id}>{i > 0 && " "}{tag(id)}</span>);
  const finalists = view.finalists ?? [];
  const expected = players.filter((p) => view.expectedIds.includes(p.playerId));
  const waitingOn = expected.filter((p) => !view.actedIds.includes(p.playerId));

  let headline: React.ReactNode;
  let detail: React.ReactNode;
  if (view.phase === "choosing") {
    headline = <>{tag(view.chooserId ?? "")} won the last round, and picks the next topic</>;
    detail = "One of these, or one of their own.";
  } else if (view.phase === "writing") {
    headline = faceoff ? <>Face-off! {tags(finalists)} write, everyone else votes</> : "What could these letters stand for?";
    detail =
      waitingOn.length > 0 && view.actedIds.length > 0
        ? `Still writing: ${waitingOn.length > 5 ? `${waitingOn.length} players` : waitingOn.map((p) => p.username).join(", ")}`
        : `Write a phrase on your phone, one word per letter${view.category ? `, about “${view.category}”` : ""}.`;
  } else if (view.phase === "voting") {
    headline = "Which one is the best?";
    detail = faceoff
      ? "Everyone but the two finalists votes on their phone. Each vote is a point."
      : "Vote on your phone, but not for your own. Nobody knows who wrote what yet.";
  } else if (finished) {
    const winner = results.entries.find((e) => e.id === results.winnerEntryId);
    headline = winner ? <>{tag(winner.authorId)} takes the round!</> : "Nobody takes the round";
    detail = nextStep(view, finalists.map(name));
  } else if (!now) {
    headline = "The votes are in…";
  } else {
    const votes = now.voterIds.length;
    headline = <>{tag(now.authorId)} wrote that!</>;
    detail = votes > 0 ? <>{votes === 1 ? "1 vote" : `${votes} votes`}, from {tags(now.voterIds)}</> : "No votes";
  }

  const gainedNow = finished ? results.gained : {};
  const main = (id: string) => (view.scores[id] ?? 0) - (results && !finished && !faceoff ? (results.gained[id] ?? 0) : 0);
  const duel = (id: string) => (view.faceoffScores[id] ?? 0) - (results && !finished ? (results.gained[id] ?? 0) : 0);
  const states: Record<string, SeatState> = Object.fromEntries(
    results
      ? []
      : expected.map((p) => [
          p.playerId,
          view.actedIds.includes(p.playerId) ? "done" : view.phase === "choosing" ? "active" : "waiting",
        ])
  );
  const unmasked = (id: string) => finished || reveal.slice(0, step).some((e) => e.id === id);

  return (
    <Stage
      title={title}
      status={faceoff ? `Face-off ${view.stageRound + 1} of ${view.faceoffRounds}` : `Round ${view.round + 1} · ${view.target} points gets the top two into the face-off`}
      headline={headline}
      headlineKey={`${view.round}-${view.phase}-${step}`}
      detail={detail}
      controls={
        isHost && !results && waitingOn.length > 0 && (view.phase === "choosing" || view.actedIds.length > 0) ? (
          <Button variant="outline" disabled={busy} onClick={() => act("skip", { round: view.round, phase: view.phase })}>
            {view.phase === "choosing" ? "Pick a random category" : `Stop waiting for ${waitingOn.length > 3 ? `${waitingOn.length} players` : waitingOn.map((p) => p.username).join(", ")}`}
          </Button>
        ) : null
      }
      footer={
        <div data-screen-progress={results ? undefined : ""} data-screen-scores>
          <PlayerRail
            players={players}
            states={states}
            values={Object.fromEntries(
              players.map((p) => [
                p.playerId,
                !faceoff ? main(p.playerId) : finalists.includes(p.playerId) ? `${duel(p.playerId)} votes` : "judge",
              ])
            )}
            gained={Object.fromEntries(Object.entries(gainedNow).filter(([, n]) => n > 0).map(([id, n]) => [id, `+${n}`]))}
          />
        </div>
      }
    >
      {view.phase === "choosing" ? (
        <div className="flex max-w-[70rem] flex-wrap justify-center gap-4" data-screen-offered>
          {view.offered.map((c) => (
            <span key={c} className="rounded-2xl bg-card px-8 py-5 text-4xl font-bold">
              {c}
            </span>
          ))}
        </div>
      ) : (
        <div className={cn("text-center", crowded ? "flex items-center gap-6" : "space-y-4")} data-screen-acronym>
          {view.category && (
            <Badge variant="outline" className="h-auto px-5 py-1 text-2xl">
              {view.category}
            </Badge>
          )}
          <div className={cn("flex justify-center gap-4 font-black text-[#10222e]", view.phase === "writing" ? "text-[9rem]" : "text-5xl")}>
            {view.acronym.split("").map((letter, i) => (
              <motion.span
                key={`${view.round}-${i}`}
                initial={{ opacity: 0, y: -80, rotate: -20 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: i * 0.15, type: "spring", stiffness: 260, damping: 15 }}
                className="grid size-[1.35em] place-items-center rounded-[18%] bg-primary"
              >
                {letter}
              </motion.span>
            ))}
          </div>
        </div>
      )}

      {view.phase === "voting" && view.entries && (
        <div className={grid} data-screen-entries>
          {view.entries.map((entry, i) => (
            <motion.div
              key={entry.id}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.25 * i, type: "spring", stiffness: 260, damping: 18 }}
              className={cn("rounded-2xl border-2 bg-card text-center font-bold", crowded ? "px-4 py-2 text-xl leading-snug" : "px-6 py-4 text-3xl")}
            >
              <Lettered text={entry.text} />
            </motion.div>
          ))}
        </div>
      )}

      {results && (
        <div className={grid} data-screen-results data-finished={finished || undefined}>
          {results.entries.length === 0 && <p className="col-span-full text-center text-3xl">Nobody answered this one.</p>}
          {results.entries.map((entry) => {
            const out = unmasked(entry.id);
            const won = out && entry.id === results.winnerEntryId;
            const isNow = now?.id === entry.id && !finished;
            const why = [
              entry.voterIds.length > 0 && `${entry.voterIds.length} for votes`,
              won && !faceoff && `${view.acronym.length} for winning`,
              entry.id === results.fastestEntryId && "2 for fastest",
            ].filter(Boolean);
            const scored = (results.gained[entry.authorId] ?? 0) > 0;
            return (
              <motion.div
                key={entry.id}
                animate={{ scale: isNow ? 1.05 : 1, opacity: out || !now ? 1 : 0.5 }}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-2xl border-2 bg-card text-center",
                  crowded ? "min-h-20 px-3 py-1.5" : "min-h-24 px-5 py-3",
                  isNow && "z-10 border-primary",
                  won && "border-primary bg-primary/20"
                )}
                data-winner={won || undefined}
              >
                <span className={cn("font-bold", crowded ? "text-lg leading-tight" : "text-2xl")}>
                  {won && <Crown className="mr-2 inline size-7 text-primary" />}
                  <Lettered text={entry.text} />
                </span>
                {out && (
                  <span className={crowded ? "text-base" : "text-lg"}>
                    {tag(entry.authorId)}{" "}
                    {entry.id === results.fastestEntryId && <Zap className="inline size-5 text-primary" aria-label="Fastest" />}{" "}
                    {why.length === 0 ? "no votes" : scored ? why.join(" · ") : "scores nothing: didn't vote"}
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
      {finished && !faceoff && results.winnerEntryId && (
        <p className="text-xl text-muted-foreground">Voting for the winner is worth 1 as well.</p>
      )}
    </Stage>
  );
}

/** What the "next" button on the phones will do. */
function nextStep(view: AcroView, finalists: string[]): string {
  if (view.stage === "faceoff") {
    return view.stageRound + 1 >= view.faceoffRounds
      ? "Tap “See who won” on a phone to finish."
      : `${finalists.join(" and ")} go again. Tap “Next round” on a phone.`;
  }
  return Object.values(view.scores).some((s) => s >= view.target)
    ? `Someone has reached ${view.target}: the top two go to the face-off! Tap “Next round” on a phone.`
    : "Tap “Next round” on a phone when everyone's ready.";
}
