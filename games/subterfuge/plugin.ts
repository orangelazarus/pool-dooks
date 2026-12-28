import type { z } from "zod";
import { VenetianMask } from "lucide-react";
import { defineGame, GameError, type SessionContext } from "@/lib/game-sdk";
import {
  CreateSchema,
  LieSchema,
  PickSchema,
  StepSchema,
  type ChangedPayload,
  type SubterfugeContent,
  type SubterfugeState,
} from "./schema";
import { QUESTIONS } from "./questions";
import {
  actedIds,
  clean,
  closeRound,
  freshState,
  getQuestion,
  isLastRound,
  isTruth,
  nextRound,
  openGuessing,
  viewFor,
} from "./rules";
import { SubterfugeBoard } from "./components/SubterfugeBoard";
import { SubterfugeReveal } from "./components/SubterfugeReveal";
import { SubterfugeScreen } from "./components/SubterfugeScreen";
import { SubterfugeScreenReveal } from "./components/SubterfugeScreenReveal";
import BrowsePage from "./pages/BrowsePage";

type Ctx = SessionContext<SubterfugeContent, SubterfugeState>;

// A host may close a phase early once this many players have acted.
const MIN_LIES_TO_SKIP = 2;
const MIN_PICKS_TO_SKIP = 1;

async function load(ctx: Ctx) {
  const stored = await ctx.state.get();
  if (!stored) throw new GameError(500, "Game state missing");
  return { state: stored.data, version: stored.version };
}

// Games created before the setting existed always had decoys.
const usesDecoys = (data: SubterfugeContent) => data.decoys !== false;
const describe = (data: SubterfugeContent) => `${data.rounds} questions${usesDecoys(data) ? "" : " · no decoys"}`;

const PHASE_PUSH: Record<SubterfugeState["phase"], string> = {
  lying: "Next question — time to write a lie.",
  guessing: "The lies are in — can you spot the truth?",
  results: "Everyone has guessed — see who fooled who!",
};

/**
 * Applies `change` to the latest state, nudges every open browser, and returns
 * the caller's view. `change` must be pure — it runs again if another player's
 * write lands first — and refuses a request by throwing a GameError.
 */
async function apply(ctx: Ctx, change: (state: SubterfugeState) => SubterfugeState) {
  let before: SubterfugeState | undefined;
  const { data: next, changed } = await ctx.state.mutate((state) => {
    before = state;
    return change(state);
  });
  if (changed) {
    const payload: ChangedPayload = { round: next.round, phase: next.phase, actedIds: actedIds(next) };
    await ctx.broadcast("changed", payload);
    if (next.phase !== before?.phase) await ctx.notify("others", { title: "Subterfuge", body: PHASE_PUSH[next.phase] });
  }
  return viewFor(next, ctx.viewer?.id ?? null);
}

/** Moves the game on if everyone still here has now acted. */
function settle(ctx: Ctx, state: SubterfugeState): SubterfugeState {
  const ids = ctx.session.players.map((p) => p.id);
  if (state.phase === "lying" && ids.every((id) => state.lies[id])) return openGuessing(state, usesDecoys(ctx.session.content.data));
  if (state.phase === "guessing" && ids.every((id) => state.picks[id])) return closeRound(state);
  return state;
}

export const plugin = defineGame<SubterfugeContent, SubterfugeState>({
  gameType: "subterfuge",
  displayName: "Subterfuge",
  icon: VenetianMask,
  description: "Write a lie convincing enough to fool your friends — then find the truth among theirs",
  minPlayers: 2,
  maxPlayers: 8,

  async getLobbyMeta(ctx) {
    return { subtitle: describe(ctx.session.content.data) };
  },

  async start(ctx) {
    await ctx.state.init(freshState(Math.min(ctx.session.content.data.rounds, QUESTIONS.length)));
  },

  // Sent to players and spectators alike; viewFor keeps the secrets out.
  async buildPlayProps(ctx) {
    const { state } = await load(ctx);
    return { title: ctx.session.content.title, initialView: viewFor(state, ctx.viewer?.id ?? null) };
  },

  // Someone who left can't hold up the round: if they were the last to act, it moves on.
  async onPlayerLeft(ctx) {
    if (ctx.session.players.length < 2) {
      await ctx.finish();
      return;
    }
    await apply(ctx, (state) => settle(ctx, state));
  },

  async buildResult(ctx) {
    const state = (await ctx.state.get())?.data;
    const everyone = [...ctx.session.players, ...ctx.session.leftPlayers];
    const name = (id: string) => everyone.find((p) => p.id === id)?.username ?? "Someone";
    const standings = ctx.session.players
      .map((p) => ({ playerId: p.id, player: p.username, score: state?.scores[p.id] ?? 0 }))
      .sort((a, b) => b.score - a.score);
    const rounds = (state?.history ?? []).map((record) => {
      const question = getQuestion(record.questionId);
      return {
        prompt: question.prompt,
        answer: question.answer,
        choices: record.choices.map((c) => ({
          text: c.text,
          isTruth: c.isTruth,
          authors: c.authorIds.map(name),
          pickers: Object.keys(record.picks)
            .filter((playerId) => record.picks[playerId] === c.id)
            .map(name),
        })),
      };
    });
    return { title: ctx.session.content.title, standings, rounds };
  },

  contentActions: {
    list: {
      method: "GET",
      auth: "public",
      handler: async (ctx) =>
        (await ctx.content.list({ limit: 20 })).map((game) => ({
          id: game.id,
          title: game.title,
          rounds: game.data.rounds,
          decoys: usesDecoys(game.data),
        })),
    },

    create: {
      auth: "user",
      input: CreateSchema,
      handler: async (ctx, data: z.infer<typeof CreateSchema>) => {
        const game = await ctx.content.create({ title: `Subterfuge — ${describe(data)}`, data });
        return { id: game.id };
      },
    },
  },

  sessionActions: {
    lie: {
      access: "player",
      input: LieSchema,
      handler: async (ctx, { text }: z.infer<typeof LieSchema>) => {
        const me = ctx.viewer!.id;
        return apply(ctx, (state) => {
          if (state.phase !== "lying") throw new GameError(400, "It's too late to write a lie for this question");
          if (state.lies[me]) throw new GameError(400, "You've already written your lie");
          if (isTruth(getQuestion(state.questionIds[state.round]), text)) {
            throw new GameError(400, "That's the actual answer! Write a lie instead.");
          }

          return settle(ctx, { ...state, lies: { ...state.lies, [me]: clean(text) } });
        });
      },
    },

    pick: {
      access: "player",
      input: PickSchema,
      handler: async (ctx, { choiceId }: z.infer<typeof PickSchema>) => {
        const me = ctx.viewer!.id;
        return apply(ctx, (state) => {
          if (state.phase !== "guessing") throw new GameError(400, "There's nothing to pick right now");
          if (state.picks[me]) throw new GameError(400, "You've already picked");
          const choice = state.choices.find((c) => c.id === choiceId);
          if (!choice) throw new GameError(400, "That isn't one of the choices");
          if (choice.authorIds.includes(me)) throw new GameError(400, "You can't pick your own lie");

          return settle(ctx, { ...state, picks: { ...state.picks, [me]: choiceId } });
        });
      },
    },

    /** From the results: on to the next question, or the end of the game. */
    next: {
      access: "player",
      input: StepSchema,
      handler: async (ctx, step: z.infer<typeof StepSchema>) => {
        const { state } = await load(ctx);
        // Someone else already moved the game on: apply() just shows where it is now.
        const current = (s: SubterfugeState) => step.round === s.round && s.phase === "results";

        if (current(state) && isLastRound(state)) {
          await ctx.finish();
          await ctx.notify("others", { title: "Subterfuge finished!", body: "The final scores are in — come see who won!" });
          return { ...viewFor(state, ctx.viewer!.id), finished: true };
        }
        return apply(ctx, (s) => (current(s) ? nextRound(s) : s));
      },
    },

    /** Host only: stop waiting for whoever hasn't acted. */
    skip: {
      access: "host",
      input: StepSchema,
      handler: async (ctx, step: z.infer<typeof StepSchema>) => {
        return apply(ctx, (state) => {
          if (step.round !== state.round || step.phase !== state.phase) return state;

          if (state.phase === "lying") {
            if (Object.keys(state.lies).length < MIN_LIES_TO_SKIP) {
              throw new GameError(400, `Wait for at least ${MIN_LIES_TO_SKIP} lies first`);
            }
            return openGuessing(state, usesDecoys(ctx.session.content.data));
          }
          if (state.phase === "guessing") {
            if (Object.keys(state.picks).length < MIN_PICKS_TO_SKIP) {
              throw new GameError(400, "Wait for at least one guess first");
            }
            return closeRound(state);
          }
          throw new GameError(400, "Nothing to skip");
        });
      },
    },

    /** The game as this viewer may see it — for a browser catching up. */
    state: {
      method: "GET",
      access: "viewer",
      handler: async (ctx) => {
        const { state } = await load(ctx);
        return viewFor(state, ctx.viewer?.id ?? null);
      },
    },
  },

  PlayComponent: SubterfugeBoard,
  RevealComponent: SubterfugeReveal,
  ScreenComponent: SubterfugeScreen,
  ScreenRevealComponent: SubterfugeScreenReveal,
  BrowsePage,
});
