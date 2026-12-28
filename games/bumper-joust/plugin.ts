import { z } from "zod";
import { Swords } from "lucide-react";
import { defineGame, GameError, type SessionContext } from "@/lib/game-sdk";
import {
  ARENAS,
  CPU_DRIVERS,
  CreateSchema,
  GOALS,
  OBSTACLES,
  ResultSchema,
  SignalSchema,
  WINS_NEEDED,
  type JoustContent,
  type JoustDesktopView,
  type JoustState,
  type JoustView,
} from "./schema";
import { JoustBoard } from "./components/JoustBoard";
import { JoustReveal } from "./components/JoustReveal";
import BrowsePage from "./pages/BrowsePage";

type Ctx = SessionContext<JoustContent, JoustState>;

/** Everyone who has been in the match, with the computer's drivers if it was started alone. */
function drivers(ctx: Ctx) {
  const people = [...ctx.session.players, ...ctx.session.leftPlayers].map((p) => ({ id: p.id, name: p.username }));
  return people.length > 1 ? people : [...people, ...Object.entries(CPU_DRIVERS).map(([id, name]) => ({ id, name }))];
}

const describe = (c: JoustContent) =>
  `${c.goal ? `${GOALS[c.goal]} · ` : ""}${ARENAS[c.arena]} arena · obstacles: ${OBSTACLES[c.obstacles].toLowerCase()}`;

function viewFor(state: JoustState | undefined, viewerId: string | undefined): JoustView {
  const mine = Object.values(state?.introductions ?? {}).filter((i) => i.to === viewerId);
  return { inbox: mine.map(({ from, data }) => ({ from, data })) };
}

const view = async (ctx: Ctx) => viewFor((await ctx.state.get())?.data, ctx.viewer?.id);

export const plugin = defineGame<JoustContent, JoustState>({
  gameType: "bumper_joust",
  displayName: "Bumper Joust",
  icon: Swords,
  description: "Bumper cars with jousting lances: build up speed and knock your friends out of their seats",
  minPlayers: 1, // Alone, you play the computer.
  maxPlayers: 4,

  async getLobbyMeta(ctx) {
    return { subtitle: describe(ctx.session.content.data) };
  },

  async start(ctx) {
    await ctx.state.init({ introductions: {}, scores: null });
  },

  async buildPlayProps(ctx) {
    return { settings: ctx.session.content.data, initialView: await view(ctx) };
  },

  async buildResult(ctx) {
    const scores = (await ctx.state.get())?.data.scores ?? null;
    return {
      settings: describe(ctx.session.content.data),
      standings: scores
        ? drivers(ctx)
            .map((p) => ({ playerId: p.id, player: p.name, wins: scores[p.id] ?? 0 }))
            .sort((a, b) => b.wins - a.wins)
        : null,
    };
  },

  // The host's browser fills an empty car with a computer driver by itself.
  async onPlayerLeft(ctx, { playerId }) {
    await ctx.state.mutate((s) => ({
      ...s,
      introductions: Object.fromEntries(
        Object.entries(s.introductions).filter(([, i]) => i.from !== playerId && i.to !== playerId)
      ),
    }));
    if (ctx.session.players.length < 2) await ctx.finish();
    await ctx.broadcast("changed", {});
  },

  contentActions: {
    list: {
      method: "GET",
      auth: "public",
      handler: async (ctx) =>
        (await ctx.content.list({ limit: 6 })).map((c) => ({ id: c.id, title: c.title, description: describe(c.data) })),
    },
    create: {
      auth: "user",
      input: CreateSchema,
      handler: async (ctx, input: z.infer<typeof CreateSchema>) => {
        const row = await ctx.content.create({ title: `Bumper Joust: ${ARENAS[input.arena]}`, data: input });
        return { id: row.id };
      },
    },
  },

  sessionActions: {
    state: { method: "GET", access: "viewer", handler: view },

    // Everything the downloadable game needs, in one request it can repeat: it
    // has no page to be given these and doesn't listen for broadcasts.
    desktop: {
      method: "GET",
      access: "viewer",
      handler: async (ctx): Promise<JoustDesktopView> => ({
        ...(await view(ctx)),
        status: ctx.session.status,
        me: ctx.viewer?.id ?? null,
        hostId: ctx.session.hostId,
        players: ctx.session.players.map((p) => ({ id: p.id, name: p.username })),
        settings: ctx.session.content.data,
      }),
    },

    // Passes one browser's introduction to another. The broadcast carries
    // nothing: introductions hold IP addresses, and anyone may be listening to
    // a public game. The browser it is for fetches it.
    signal: {
      access: "player",
      input: SignalSchema,
      handler: async (ctx, { to, data }: z.infer<typeof SignalSchema>) => {
        const from = ctx.viewer!.id;
        const { hostId, players } = ctx.session;
        if (to === from || !players.some((p) => p.id === to)) throw new GameError(400, "No such player");
        if (from !== hostId && to !== hostId) throw new GameError(400, "Players connect to the host only");
        const { data: state } = await ctx.state.mutate((s) => ({
          ...s,
          introductions: { ...s.introductions, [`${from}>${to}`]: { from, to, data } },
        }));
        await ctx.broadcast("changed", {});
        return viewFor(state, from);
      },
    },

    // The host's browser runs the match, so it is the one that knows the score.
    result: {
      access: "player",
      input: ResultSchema,
      handler: async (ctx, { scores }: z.infer<typeof ResultSchema>) => {
        if (ctx.viewer!.id !== ctx.session.hostId) throw new GameError(403, "Only the host reports the score");
        const known = new Set(drivers(ctx).map((p) => p.id));
        if (Object.keys(scores).some((id) => !known.has(id))) throw new GameError(400, "Unknown player in the score");
        if (Object.values(scores).filter((n) => n === WINS_NEEDED).length !== 1) {
          throw new GameError(400, "The match isn't over");
        }
        await ctx.state.mutate((s) => ({ introductions: {}, scores: s.scores ?? scores }));
        await ctx.finish();
        return { inbox: [], finished: true };
      },
    },
  },

  PlayComponent: JoustBoard,
  RevealComponent: JoustReveal,
  BrowsePage,
});
