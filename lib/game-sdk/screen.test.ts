import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineGame, GameError } from "@/lib/game-sdk";
import { createTestSession } from "@/lib/game-sdk/testing";
import { checkSessionAccess } from "@/lib/game-sdk/checks";

interface Secrets {
  notes: Record<string, string>;
}

const Null = () => null;

// A game with a secret per player, to show the big screen never sees one.
const plugin = defineGame<Record<string, never>, Secrets>({
  gameType: "screen_test",
  displayName: "Screen test",
  description: "test",
  minPlayers: 2,
  maxPlayers: 4,
  async start(ctx) {
    await ctx.state.init({ notes: {} });
  },
  async buildPlayProps(ctx) {
    const notes = (await ctx.state.get())!.data.notes;
    return { mine: ctx.viewer ? (notes[ctx.viewer.id] ?? null) : null, count: Object.keys(notes).length };
  },
  async buildResult() {
    return {};
  },
  sessionActions: {
    note: {
      access: "player",
      input: z.object({ text: z.string() }),
      handler: async (ctx, { text }: { text: string }) => {
        const me = ctx.viewer!.id;
        await ctx.state.mutate((s) => ({ notes: { ...s.notes, [me]: text } }));
        return { ok: true };
      },
    },
    state: {
      method: "GET",
      access: "viewer",
      handler: async (ctx) => {
        const notes = (await ctx.state.get())!.data.notes;
        return { mine: ctx.viewer ? (notes[ctx.viewer.id] ?? null) : null, role: ctx.role };
      },
    },
    skip: {
      access: "host",
      handler: async () => {
        throw new GameError(418, "skipped");
      },
    },
  },
  PlayComponent: Null,
  RevealComponent: Null,
  ScreenComponent: Null,
  BrowsePage: Null,
});

describe("a host running the big screen", () => {
  it("may call host actions but not player ones, and reads views as an observer", async () => {
    const game = createTestSession(plugin, { players: 2, content: {}, screenHost: "tv" });
    await game.start();
    await expect(game.as("tv").act("note", { text: "x" })).rejects.toMatchObject({ status: 403 });
    // Gets past the access check to the handler.
    await expect(game.as("tv").act("skip")).rejects.toMatchObject({ status: 418 });
    // A seated non-host can't.
    await expect(game.as("p2").act("skip")).rejects.toMatchObject({ status: 403 });
    expect(await game.as("tv").act("state")).toEqual({ mine: null, role: "host" });
  });

  it("is turned away from a private game when it is neither host nor player", async () => {
    const game = createTestSession(plugin, { players: 2, content: {}, screenHost: "tv" });
    await game.start();
    await expect(game.screen("stranger").view()).rejects.toMatchObject({ status: 403 });
  });
});

describe("the big screen", () => {
  it("never carries the secrets of the player who opened it", async () => {
    const game = createTestSession(plugin, { players: 2, content: {} });
    await game.start();
    await game.as("p1").act("note", { text: "secret" });
    expect(await game.as("p1").act("state")).toEqual({ mine: "secret", role: "player" });
    expect(await game.screen("p1").view()).toEqual({ mine: null, role: "observer" });
    expect(await game.screen("p1").playProps()).toEqual({ mine: null, count: 1 });
  });
});

describe("plugin wiring", () => {
  it("exposes the ScreenComponent", () => {
    expect(plugin.ScreenComponent).toBe(Null);
  });

  it("checks: a seatless host gets a clear refusal for player actions", () => {
    const refusal = checkSessionAccess(
      { access: "player", handler: async () => null },
      { viewer: { id: "tv", username: "tv", isGuest: false }, role: "host" },
      { hostId: "tv", status: "in_progress" }
    );
    expect(refusal?.status).toBe(403);
    expect(refusal?.error).toMatch(/big screen/);
  });
});
