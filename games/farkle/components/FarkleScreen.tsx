"use client";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Burst, PlayerRail, PlayerTag, Stage, useGameSession, type SeatState, type StagePlayer } from "@/lib/game-sdk/client";
import { RULESETS, bustChance, scoreSelection, type Ruleset } from "../scoring";
import type { FarkleStatePayload, KeptGroup, SelectingPayload } from "../schema";
import { Die } from "./Die";

/** How long a bust or a bank holds the screen before the next player's turn shows. */
const MOMENT_MS = 3800;

interface FarkleScreenProps {
  // Passed to every ScreenComponent by core:
  shareCode: string;
  players: StagePlayer[];
  // From buildPlayProps (Farkle has no secrets: everyone sees every roll):
  title: string;
  targetScore: number;
  ruleset: Ruleset;
  initialCurrentPlayerId: string;
  initialDice: number[] | null;
  initialDiceRemaining: number;
  initialTurnScore: number;
  initialRollsThisTurn: number;
  initialScores: Record<string, number>;
  initialKept: KeptGroup[];
}

type Turn = Pick<FarkleStatePayload, "currentPlayerId" | "dice" | "diceRemaining" | "turnScore" | "rollsThisTurn" | "scores" | "kept" | "hotDice"> & {
  event: FarkleStatePayload["event"] | null;
};
type Moment = Extract<FarkleStatePayload["event"], { kind: "bust" | "bank" }>;

const points = (n: number) => n.toLocaleString("en-US");

/** Farkle on a shared big screen: every roll, what the player picks from it, what it's worth and what's at risk. */
export function FarkleScreen(props: FarkleScreenProps) {
  const { shareCode, players, title, targetScore, ruleset } = props;
  const [turn, setTurn] = useState<Turn>({
    currentPlayerId: props.initialCurrentPlayerId,
    dice: props.initialDice,
    diceRemaining: props.initialDiceRemaining,
    turnScore: props.initialTurnScore,
    rollsThisTurn: props.initialRollsThisTurn,
    scores: props.initialScores,
    kept: props.initialKept,
    hotDice: false,
    event: null,
  });
  const [picking, setPicking] = useState<number[]>([]);
  // The turn has already moved on when these arrive, so they play over it first.
  const [moment, setMoment] = useState<{ event: Moment; scores: Record<string, number>; id: number } | null>(null);
  useEffect(() => {
    if (!moment) return;
    const timer = setTimeout(() => setMoment(null), MOMENT_MS);
    return () => clearTimeout(timer);
  }, [moment]);

  // On the screen, the SDK hook refreshes the page when the game ends; it then shows the results.
  useGameSession(shareCode, {
    onEvent: (name, data) => {
      if (name === "selecting") {
        const { roll, diceIndices } = data as SelectingPayload;
        if (roll === turn.rollsThisTurn) setPicking(diceIndices);
        return;
      }
      if (name !== "state") return;
      const next = data as FarkleStatePayload;
      setPicking([]);
      setTurn(next);
      if (next.event.kind === "bust" || next.event.kind === "bank") {
        const event = next.event;
        setMoment((m) => ({ event, scores: next.scores, id: (m?.id ?? 0) + 1 }));
      }
    },
  });

  const meta = RULESETS[ruleset];
  const tag = (id: string) => <PlayerTag players={players} id={id} />;
  const active = moment ? moment.event.playerId : turn.currentPlayerId;
  const states: Record<string, SeatState> = { [active]: "active" };

  return (
    <Stage
      title={title}
      status={`First to ${points(targetScore)}`}
      {...(moment ? momentText(moment.event, moment.id, targetScore, tag) : turnText(turn, picking, targetScore, ruleset, tag))}
      footer={
        <PlayerRail
          players={players}
          states={states}
          values={Object.fromEntries(players.map((p) => [p.playerId, points(turn.scores[p.playerId] ?? 0)]))}
          gained={moment?.event.kind === "bank" ? { [moment.event.playerId]: `+${points(moment.event.amount)}` } : undefined}
        />
      }
    >
      {moment ? (
        moment.event.kind === "bust" ? (
          <>
            <div className="flex flex-wrap justify-center gap-5" data-screen-bust>
              {moment.event.dice.map((face, i) => (
                <Die key={i} face={face} className="size-32" tone="bust" />
              ))}
            </div>
            <Burst tone="bad">FARKLE!</Burst>
          </>
        ) : (
          <Burst>+{points(moment.event.amount)}</Burst>
        )
      ) : (
        <div className="flex w-full items-start justify-center gap-12">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-8" data-screen-dice>
            {turn.dice ? (
              <Roll key={turn.rollsThisTurn} dice={turn.dice} picking={picking} ruleset={ruleset} />
            ) : (
              <NextRoll turn={turn} ruleset={ruleset} />
            )}
            <SetAside kept={turn.kept} total={turn.turnScore} />
          </div>
          <Scoring label={meta.label} bullets={meta.bullets} />
        </div>
      )}
    </Stage>
  );
}

type Text = { headline: React.ReactNode; headlineKey: string; detail: React.ReactNode };

function momentText(event: Moment, id: number, target: number, tag: (id: string) => React.ReactNode): Text {
  if (event.kind === "bust") {
    return {
      headlineKey: `moment-${id}`,
      headline: <>{tag(event.playerId)} rolled nothing that scores</>,
      detail: event.lost > 0 ? `The ${points(event.lost)} points from this turn are gone.` : "The turn is over with no points.",
    };
  }
  return {
    headlineKey: `moment-${id}`,
    headline: <>{tag(event.playerId)} banks it!</>,
    detail: `${points(event.total)} points now, ${points(Math.max(0, target - event.total))} to go. Banked points are safe.`,
  };
}

function turnText(turn: Turn, picking: number[], target: number, ruleset: Ruleset, tag: (id: string) => React.ReactNode): Text {
  const who = tag(turn.currentPlayerId);
  const key = `${turn.currentPlayerId}-${turn.rollsThisTurn}`;
  if (turn.dice) {
    return {
      headlineKey: `${key}-choose`,
      headline: <>{who} is choosing which dice to keep</>,
      detail: picking.length > 0 ? null : "Only dice that score can be kept. The rest get rolled again.",
    };
  }
  if (turn.event?.kind === "keep") {
    const banked = turn.scores[turn.currentPlayerId] ?? 0;
    const { minEntryScore } = RULESETS[ruleset];
    const mustRoll = banked === 0 && turn.turnScore < minEntryScore;
    return {
      headlineKey: `${key}-kept`,
      headline: mustRoll ? <>{who} has to roll again</> : <>Will {who} bank {points(turn.turnScore)} or risk it?</>,
      detail: turn.hotDice
        ? "Hot dice! All six dice scored, so all six can be rolled again."
        : mustRoll
          ? `The first time, it takes ${minEntryScore} points in one turn before you can bank.`
          : banked + turn.turnScore >= target
            ? "Banking now wins the game!"
            : `Kept ${turn.event.group.label} for ${points(turn.event.group.points)}.`,
    };
  }
  return { headlineKey: `${key}-start`, headline: <>{who}, roll the dice!</>, detail: "Points only count once they're banked. A roll with nothing in it loses the lot." };
}

function Roll({ dice, picking, ruleset }: { dice: number[]; picking: number[]; ruleset: Ruleset }) {
  const chosen = picking.filter((i) => i < dice.length);
  const score = chosen.length > 0 ? scoreSelection(chosen.map((i) => dice[i]), ruleset) : null;
  return (
    <>
      <div className="flex flex-wrap justify-center gap-5 pt-6">
        {dice.map((face, i) => {
          const picked = chosen.includes(i);
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: -120, rotate: (i % 2 ? 1 : -1) * 200 }}
              animate={{ opacity: 1, y: picked ? -22 : 0, rotate: 0, scale: picked ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 17 }}
              data-die-picked={picked}
            >
              <Die face={face} className="size-32" tone={picked ? "picked" : "plain"} />
            </motion.div>
          );
        })}
      </div>
      <p className="min-h-12 text-4xl font-bold" data-screen-pick>
        {score &&
          (score.valid ? (
            <>
              {score.groups.map((g) => g.label).join(" + ")} <span className="text-primary">= {points(score.points)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">That doesn&apos;t score yet…</span>
          ))}
      </p>
    </>
  );
}

function NextRoll({ turn, ruleset }: { turn: Turn; ruleset: Ruleset }) {
  const risk = useMemo(() => Math.round(bustChance(turn.diceRemaining, ruleset) * 100), [turn.diceRemaining, ruleset]);
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-wrap justify-center gap-5">
        {Array.from({ length: turn.diceRemaining }, (_, i) => (
          <span key={i} className="grid size-28 place-items-center rounded-[22%] border-4 border-dashed text-6xl font-black text-muted-foreground">
            ?
          </span>
        ))}
      </div>
      <p className="text-3xl">
        {turn.diceRemaining} {turn.diceRemaining === 1 ? "die" : "dice"} to roll
        {turn.turnScore > 0 && (
          <>
            {" · "}
            <strong className="text-destructive" data-screen-risk>
              {risk}% chance
            </strong>{" "}
            of losing it all
          </>
        )}
      </p>
    </div>
  );
}

/** What this turn has scored so far, roll by roll. */
function SetAside({ kept, total }: { kept: KeptGroup[]; total: number }) {
  if (total === 0) return null;
  return (
    <section className="flex flex-wrap items-stretch justify-center gap-3" data-screen-kept>
      {kept.map((group, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: -40, scale: 0.8 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="flex items-center gap-4 rounded-2xl bg-card px-4 py-3"
        >
          <span className="flex gap-1.5">
            {group.dice.map((face, j) => (
              <Die key={j} face={face} className="size-11" />
            ))}
          </span>
          <span className="text-2xl font-bold">+{points(group.points)}</span>
        </motion.div>
      ))}
      <div className="flex items-center rounded-2xl bg-primary px-5 text-2xl font-black text-primary-foreground" data-screen-turn-score>
        {points(total)} this turn, not banked
      </div>
    </section>
  );
}

function Scoring({ label, bullets }: { label: string; bullets: string[] }) {
  return (
    <aside className="w-80 shrink-0 space-y-3 rounded-3xl bg-card p-6 text-xl">
      <h2 className="text-2xl font-bold">What scores</h2>
      <p className="flex items-center gap-3">
        <Die face={1} className="size-10" /> 100 each
      </p>
      <p className="flex items-center gap-3">
        <Die face={5} className="size-10" /> 50 each
      </p>
      {bullets.slice(0, 3).map((b) => (
        <p key={b} className="text-lg text-muted-foreground">
          {b}
        </p>
      ))}
      <p className="text-base text-muted-foreground">{label} rules</p>
    </aside>
  );
}
