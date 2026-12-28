"use client";
import { motion } from "framer-motion";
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
import { FOOL_POINTS, TRUTH_POINTS, type SubterfugeView } from "../schema";

interface SubterfugeScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  /** Whoever opened the screen is the host: show the host's controls. */
  isHost: boolean;
  players: StagePlayer[];
  // From buildPlayProps (run with no viewer, so nothing secret):
  title: string;
  initialView: SubterfugeView;
}

const BEAT_MS = 2200;
const points = (n: number) => n.toLocaleString("en-US");

type Result = NonNullable<SubterfugeView["results"]>["choices"][number];
/** One moment of the results: who fell for a choice, then whose it was. */
type Beat = { choice: Result; part: "picked" | "whose" };

/** The lies that fooled someone, the most believed last, and then the truth. Lies nobody picked show at the end. */
function beatsFor(choices: Result[]): Beat[] {
  const lies = choices.filter((c) => !c.isTruth);
  const worked = lies.filter((c) => c.pickerIds.length > 0).sort((a, b) => a.pickerIds.length - b.pickerIds.length);
  const truth = choices.filter((c) => c.isTruth);
  return [...worked, ...truth].flatMap((choice): Beat[] => [
    { choice, part: "picked" },
    { choice, part: "whose" },
  ]);
}

/** Subterfuge on a shared big screen: the question, the choices, then lie by lie who fell for it and who wrote it. */
export function SubterfugeScreen({ shareCode, isHost, players, title, initialView }: SubterfugeScreenProps) {
  // On the screen this fetches the observer's view, whoever opened it.
  const { view, act, busy } = useGameView<SubterfugeView>("subterfuge", shareCode, initialView);

  const { results } = view;
  const beats = results ? beatsFor(results.choices) : [];
  // Step 0 is the locked-in choices; each step after it plays one beat.
  const step = useSteps(`${view.round}-${view.phase}`, results ? beats.length + 1 : 0, BEAT_MS);
  const beat = beats[step - 1];
  const finished = results !== null && step > beats.length;

  const name = (id: string) => players.find((p) => p.playerId === id)?.username ?? "Someone";
  const tag = (id: string) => <PlayerTag key={id} players={players} id={id} />;
  const tags = (ids: string[]) => ids.map((id, i) => <span key={id}>{i > 0 && " "}{tag(id)}</span>);
  const waitingOn = players.filter((p) => !view.actedIds.includes(p.playerId));
  const [before, after] = view.prompt.split("_____");
  const worth = view.multiplier;
  // A full table's choices need three columns to stay readable.
  const crowded = (view.choices ?? results?.choices ?? []).length > 6;
  const grid = cn("grid w-full", crowded ? "grid-cols-3 gap-3" : "max-w-[84rem] grid-cols-2 gap-4");

  // Which parts of each choice are out by now.
  const seen = (choice: Result, part: Beat["part"]) =>
    finished || beats.slice(0, step).some((b) => b.choice.id === choice.id && b.part === part);
  const truthOut = results !== null && results.choices.some((c) => c.isTruth && seen(c, "whose"));

  let headline: React.ReactNode;
  let detail: React.ReactNode;
  if (view.phase === "lying") {
    headline = "Write a lie that sounds true!";
    detail =
      waitingOn.length > 0 && view.actedIds.length > 0
        ? `Still writing: ${waitingOn.length > 5 ? `${waitingOn.length} players` : waitingOn.map((p) => p.username).join(", ")}`
        : "Everyone makes up a fake answer on their phone, to fool the others.";
  } else if (view.phase === "guessing") {
    headline = "One of these is true. Which?";
    detail = `Find it for ${points(TRUTH_POINTS * worth)} points. Every player your lie fools is worth ${points(FOOL_POINTS * worth)}.`;
  } else if (finished) {
    headline = "That's the question!";
    detail =
      view.round + 1 >= view.totalRounds
        ? "Tap “See final scores” on a phone to finish."
        : "Tap “Next question” on a phone when everyone's ready.";
  } else if (!beat) {
    headline = "The guesses are in…";
  } else if (beat.part === "picked") {
    headline = `“${beat.choice.text}”`;
    detail = beat.choice.pickerIds.length > 0 ? <>picked by {tags(beat.choice.pickerIds)}</> : "Nobody picked this one…";
  } else if (beat.choice.isTruth) {
    headline = beat.choice.pickerIds.length > 0 ? "…is the TRUTH!" : "…was the TRUTH! Nobody found it.";
    detail = beat.choice.pickerIds.length > 0 ? <>{tags(beat.choice.pickerIds)} +{points(TRUTH_POINTS * worth)}</> : null;
  } else if (beat.choice.authorIds.length > 0) {
    headline = <>…is a LIE by {tags(beat.choice.authorIds)}</>;
    detail = `Fooled ${beat.choice.pickerIds.length}, for +${points(FOOL_POINTS * worth * beat.choice.pickerIds.length)}`;
  } else {
    headline = "…is a LIE, planted by the game!";
    detail = "Nobody scores for that one.";
  }

  // Scores stay as they were until the last beat has played.
  const scoreOf = (id: string) => (view.scores[id] ?? 0) - (results && !finished ? (results.gained[id] ?? 0) : 0);
  const states: Record<string, SeatState> = results
    ? {}
    : Object.fromEntries(players.map((p) => [p.playerId, view.actedIds.includes(p.playerId) ? "done" : "waiting"]));

  return (
    <Stage
      title={title}
      status={
        <>
          {worth > 1 && <Badge className="text-xl">Points ×{worth}</Badge>}
          Question {view.round + 1} of {view.totalRounds}
        </>
      }
      headline={headline}
      headlineKey={`${view.round}-${view.phase}-${step}`}
      detail={detail}
      controls={
        isHost && !results && waitingOn.length > 0 && view.actedIds.length > 0 ? (
          <Button variant="outline" disabled={busy} onClick={() => act("skip", { round: view.round, phase: view.phase })}>
            Stop waiting for {waitingOn.length > 3 ? `${waitingOn.length} players` : waitingOn.map((p) => p.username).join(", ")}
          </Button>
        ) : null
      }
      footer={
        <div data-screen-progress={results ? undefined : ""} data-screen-scores>
          <PlayerRail
            players={players}
            states={states}
            values={Object.fromEntries(players.map((p) => [p.playerId, points(scoreOf(p.playerId))]))}
            gained={
              finished
                ? Object.fromEntries(Object.entries(results.gained).filter(([, n]) => n > 0).map(([id, n]) => [id, `+${points(n)}`]))
                : undefined
            }
          />
        </div>
      }
    >
      <div
        className={cn("rounded-3xl bg-card px-12 text-center font-semibold", !crowded && "max-w-[80rem]", view.phase === "lying" ? "py-14 text-6xl leading-tight" : crowded ? "py-3 text-3xl leading-snug" : "py-6 text-4xl leading-snug")}
        data-screen-prompt
      >
        {before}
        {after !== undefined && (
          <span className="inline-block min-w-40 border-b-4 border-primary px-2 text-primary">{truthOut ? results!.answer : " "}</span>
        )}
        {after}
        {after === undefined && truthOut && <span className="mt-3 block text-primary">{results!.answer}</span>}
      </div>

      {view.choices && (
        <div className={grid} data-screen-choices>
          {view.choices.map((choice, i) => (
            <motion.div
              key={choice.id}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.25 * i, type: "spring", stiffness: 260, damping: 18 }}
              className={cn("rounded-2xl border-2 bg-card text-center font-bold", crowded ? "px-4 py-3 text-2xl" : "px-6 py-5 text-3xl")}
            >
              {choice.text}
            </motion.div>
          ))}
        </div>
      )}

      {results && (
        <div className={grid} data-screen-results data-finished={finished || undefined}>
          {results.choices.map((choice) => {
            const whose = seen(choice, "whose");
            const isTruth = choice.isTruth && whose;
            const now = beat?.choice.id === choice.id && !finished;
            return (
              <motion.div
                key={choice.id}
                animate={{ scale: now ? 1.06 : 1, opacity: beat && !now && !whose && !finished ? 0.5 : 1 }}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-2xl border-2 bg-card text-center",
                  crowded ? "min-h-20 px-3 py-2" : "min-h-24 px-6 py-3",
                  now && "z-10 border-primary",
                  isTruth && "border-secondary bg-secondary text-secondary-foreground"
                )}
                data-truth={isTruth || undefined}
              >
                <span className={cn("font-bold", crowded ? "text-2xl leading-tight" : "text-3xl")}>{choice.text}</span>
                {whose && (
                  <span className={crowded ? "text-base" : "text-xl"}>
                    {isTruth ? (
                      choice.pickerIds.length > 0 ? <>The truth, found by {tags(choice.pickerIds)}</> : "The truth. Nobody found it"
                    ) : (
                      <>
                        {choice.authorIds.length > 0 ? <>{choice.authorIds.map(name).join(" & ")}&apos;s lie</> : "Planted by the game"}
                        {choice.pickerIds.length > 0 ? <>, fooled {tags(choice.pickerIds)}</> : ", fooled nobody"}
                      </>
                    )}
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </Stage>
  );
}
