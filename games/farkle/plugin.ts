import type { z } from "zod";
import { Dices } from "lucide-react";
import { defineGame, GameError, type SessionContext } from "@/lib/game-sdk";
import {
  CreateSchema,
  KeepSchema,
  SelectSchema,
  type FarkleContent,
  type FarkleState,
  type FarkleStatePayload,
  type KeptGroup,
  type SelectingPayload,
} from "./schema";
import { scoreSelection, hasAnyScoringSubset, RULESETS } from "./scoring";
import { FarkleBoard } from "./components/FarkleBoard";
import { FarkleReveal } from "./components/FarkleReveal";
import { FarkleScreen } from "./components/FarkleScreen";
import { FarkleScreenReveal } from "./components/FarkleScreenReveal";
import BrowsePage from "./pages/BrowsePage";

type Ctx = SessionContext<FarkleContent, FarkleState>;

const FRESH_TURN = { diceRolled: null, diceRemaining: 6, turnScore: 0, rollsThisTurn: 0, kept: [] };

/** The live turn, for the player whose turn it is. Core has already checked they're a player of a game in progress. */
async function loadTurn(ctx: Ctx) {
  if (ctx.session.currentPlayerId !== ctx.viewer!.id) throw new GameError(403, "Not your turn");
  const stored = await ctx.state.get();
  if (!stored) throw new GameError(500, "Turn state missing");
  return { turn: stored.data, version: stored.version };
}

function nextPlayerId(ctx: Ctx): string {
  const { players } = ctx.session;
  const idx = players.findIndex((p) => p.id === ctx.viewer!.id);
  return players[(idx + 1) % players.length].id;
}

/** Hands the dice to the next player and lets them know. */
async function passTurn(ctx: Ctx, nextId: string) {
  await ctx.turn.set(nextId);
  if (nextId !== ctx.viewer?.id) await ctx.notify(nextId, { title: "Your turn!", body: "The dice are yours." });
}

export const plugin = defineGame<FarkleContent, FarkleState>({
  gameType: "farkle",
  displayName: "Farkle",
  icon: Dices,
  description: "Roll six dice, bank your points before you bust — first to the target wins",
  minPlayers: 2,
  maxPlayers: 6,

  async getLobbyMeta(ctx) {
    const { targetScore, ruleset } = ctx.session.content.data;
    return { subtitle: `First to ${targetScore} · ${RULESETS[ruleset].label}` };
  },

  async start(ctx) {
    await ctx.state.init({ ...FRESH_TURN, scores: {} });
    return { firstPlayerId: ctx.session.players[0]?.id };
  },

  async buildPlayProps(ctx) {
    const turn = (await ctx.state.get())?.data;
    const { title, data } = ctx.session.content;
    return {
      title,
      targetScore: data.targetScore,
      ruleset: data.ruleset,
      initialCurrentPlayerId: ctx.session.currentPlayerId ?? ctx.session.hostId,
      initialDice: turn?.diceRolled ?? null,
      initialDiceRemaining: turn?.diceRemaining ?? 6,
      initialTurnScore: turn?.turnScore ?? 0,
      initialRollsThisTurn: turn?.rollsThisTurn ?? 0,
      initialScores: turn?.scores ?? {},
      initialKept: turn?.kept ?? [],
    };
  },

  // The dice pass on if it was their turn; their turn's points go with them.
  async onPlayerLeft(ctx, { playerId }) {
    const { players, leftPlayers, currentPlayerId } = ctx.session;
    if (players.length < 2) {
      await ctx.finish();
      return;
    }
    if (currentPlayerId !== playerId) return;

    const seat = leftPlayers.find((p) => p.id === playerId)?.joinOrder ?? -1;
    const nextId = (players.find((p) => p.joinOrder > seat) ?? players[0]).id;
    const { data } = await ctx.state.mutate((turn) => ({ ...turn, ...FRESH_TURN }));
    await passTurn(ctx, nextId);
    const payload: FarkleStatePayload = {
      currentPlayerId: nextId,
      dice: null,
      diceRemaining: 6,
      turnScore: 0,
      rollsThisTurn: 0,
      scores: data.scores,
      farkled: false,
      banked: false,
      hotDice: false,
      kept: [],
      event: { kind: "left", playerId },
    };
    await ctx.broadcast("state", payload);
  },

  async buildResult(ctx) {
    const scores = (await ctx.state.get())?.data.scores ?? {};
    const standings = [...ctx.session.players, ...ctx.session.leftPlayers]
      .map((p) => ({ playerId: p.id, player: p.username, score: scores[p.id] ?? 0 }))
      .sort((a, b) => b.score - a.score);
    const { title, data } = ctx.session.content;
    return { title, ruleset: data.ruleset, targetScore: data.targetScore, standings };
  },

  contentActions: {
    list: {
      method: "GET",
      auth: "public",
      handler: async (ctx) =>
        (await ctx.content.list({ limit: 20 })).map((game) => ({
          id: game.id,
          title: game.title,
          targetScore: game.data.targetScore,
          ruleset: game.data.ruleset,
          createdAt: game.createdAt,
        })),
    },

    create: {
      auth: "user",
      input: CreateSchema,
      handler: async (ctx, input: z.infer<typeof CreateSchema>) => {
        const { targetScore, ruleset } = input;
        const game = await ctx.content.create({
          title: input.title?.trim() || `Farkle — ${RULESETS[ruleset].label} — First to ${targetScore}`,
          data: { targetScore, ruleset },
        });
        return { id: game.id, title: game.title };
      },
    },
  },

  sessionActions: {
    roll: {
      access: "player",
      handler: async (ctx) => {
        const { turn, version } = await loadTurn(ctx);
        if (turn.diceRolled) throw new GameError(400, "Resolve your current roll first");

        const { ruleset } = ctx.session.content.data;
        const rolled = Array.from({ length: turn.diceRemaining }, () => Math.floor(Math.random() * 6) + 1);

        if (!hasAnyScoringSubset(rolled, ruleset)) {
          // Bust: the turn's points are gone and the dice move on.
          const nextId = nextPlayerId(ctx);
          await ctx.state.update({ ...FRESH_TURN, scores: turn.scores }, { expectedVersion: version });
          await passTurn(ctx, nextId);
          const payload: FarkleStatePayload = {
            currentPlayerId: nextId,
            dice: null,
            ...{ diceRemaining: 6, turnScore: 0, rollsThisTurn: 0 },
            scores: turn.scores,
            farkled: true,
            banked: false,
            hotDice: false,
            kept: [],
            event: { kind: "bust", playerId: ctx.viewer!.id, dice: rolled, lost: turn.turnScore },
          };
          await ctx.broadcast("state", payload);
          // `dice` is a live roll, so for everyone else the busted ones are only in the event.
          return { ...payload, dice: rolled };
        }

        const rollsThisTurn = turn.rollsThisTurn + 1;
        await ctx.state.update({ ...turn, diceRolled: rolled, rollsThisTurn }, { expectedVersion: version });
        const payload: FarkleStatePayload = {
          currentPlayerId: ctx.viewer!.id,
          dice: rolled,
          diceRemaining: turn.diceRemaining,
          turnScore: turn.turnScore,
          rollsThisTurn,
          scores: turn.scores,
          farkled: false,
          banked: false,
          hotDice: false,
          kept: turn.kept ?? [],
          event: { kind: "roll", playerId: ctx.viewer!.id },
        };
        await ctx.broadcast("state", payload);
        return payload;
      },
    },

    /** Shows everyone which dice the player is considering. Changes nothing. */
    select: {
      access: "player",
      input: SelectSchema,
      handler: async (ctx, { roll, diceIndices }: z.infer<typeof SelectSchema>) => {
        const { turn } = await loadTurn(ctx);
        // Late: they have already set dice aside, or rolled again.
        if (!turn.diceRolled || turn.rollsThisTurn !== roll) return { ok: true };
        const payload: SelectingPayload = {
          playerId: ctx.viewer!.id,
          roll,
          diceIndices: [...new Set(diceIndices)].filter((i) => i < turn.diceRolled!.length),
        };
        await ctx.broadcast("selecting", payload);
        return { ok: true };
      },
    },

    keep: {
      access: "player",
      input: KeepSchema,
      handler: async (ctx, { diceIndices }: z.infer<typeof KeepSchema>) => {
        const { turn, version } = await loadTurn(ctx);
        const dice = turn.diceRolled;
        if (!dice) throw new GameError(400, "No roll to resolve");
        if (new Set(diceIndices).size !== diceIndices.length || diceIndices.some((i) => i >= dice.length)) {
          throw new GameError(400, "Invalid dice selection");
        }

        const selected = diceIndices.map((i) => dice[i]);
        const result = scoreSelection(selected, ctx.session.content.data.ruleset);
        if (!result.valid) throw new GameError(400, "That's not a valid scoring selection");

        // Setting aside all six ("hot dice") puts all six back in play.
        const left = turn.diceRemaining - selected.length;
        const hotDice = left === 0;
        const diceRemaining = hotDice ? 6 : left;
        const turnScore = turn.turnScore + result.points;
        const group: KeptGroup = {
          dice: selected.sort((a, b) => a - b),
          points: result.points,
          label: result.groups.map((g) => g.label).join(" + "),
        };
        const kept = [...(turn.kept ?? []), group];

        await ctx.state.update({ ...turn, diceRolled: null, diceRemaining, turnScore, kept }, { expectedVersion: version });
        const payload: FarkleStatePayload = {
          currentPlayerId: ctx.viewer!.id,
          dice: null,
          diceRemaining,
          turnScore,
          rollsThisTurn: turn.rollsThisTurn,
          scores: turn.scores,
          farkled: false,
          banked: false,
          hotDice,
          kept,
          event: { kind: "keep", playerId: ctx.viewer!.id, group },
        };
        await ctx.broadcast("state", payload);
        return { ...payload, points: result.points };
      },
    },

    bank: {
      access: "player",
      handler: async (ctx) => {
        const { turn, version } = await loadTurn(ctx);
        if (turn.diceRolled) throw new GameError(400, "Resolve your current roll first");
        if (turn.turnScore <= 0) throw new GameError(400, "Nothing to bank yet");

        const me = ctx.viewer!.id;
        const { targetScore, ruleset } = ctx.session.content.data;
        const { minEntryScore } = RULESETS[ruleset];
        const hasBankedBefore = (turn.scores[me] ?? 0) > 0;
        if (!hasBankedBefore && turn.turnScore < minEntryScore) {
          throw new GameError(400, `You need at least ${minEntryScore} points in a turn before you can bank for the first time`);
        }

        const bankedAmount = turn.turnScore;
        const totalScore = (turn.scores[me] ?? 0) + bankedAmount;
        const scores = { ...turn.scores, [me]: totalScore };
        await ctx.state.update({ ...FRESH_TURN, scores }, { expectedVersion: version });

        if (totalScore >= targetScore) {
          await ctx.finish();
          await ctx.notify("others", { title: "Farkle finished!", body: "Someone reached the target — come see who won!" });
          return { banked: bankedAmount, totalScore, won: true, scores };
        }

        const nextId = nextPlayerId(ctx);
        await passTurn(ctx, nextId);
        const payload: FarkleStatePayload = {
          currentPlayerId: nextId,
          dice: null,
          diceRemaining: 6,
          turnScore: 0,
          rollsThisTurn: 0,
          scores,
          farkled: false,
          banked: true,
          hotDice: false,
          bankedAmount,
          kept: [],
          event: { kind: "bank", playerId: me, amount: bankedAmount, total: totalScore },
        };
        await ctx.broadcast("state", payload);
        return { banked: bankedAmount, totalScore, won: false, scores, currentPlayerId: nextId };
      },
    },

    /** The current turn — for a browser catching up. */
    state: {
      method: "GET",
      access: "viewer",
      handler: async (ctx) => {
        const turn = (await ctx.state.get())?.data;
        return {
          status: ctx.session.status,
          currentPlayerId: ctx.session.currentPlayerId,
          dice: turn?.diceRolled ?? null,
          diceRemaining: turn?.diceRemaining ?? 6,
          turnScore: turn?.turnScore ?? 0,
          rollsThisTurn: turn?.rollsThisTurn ?? 0,
          scores: turn?.scores ?? {},
        };
      },
    },
  },

  PlayComponent: FarkleBoard,
  RevealComponent: FarkleReveal,
  ScreenComponent: FarkleScreen,
  ScreenRevealComponent: FarkleScreenReveal,
  BrowsePage,
});
