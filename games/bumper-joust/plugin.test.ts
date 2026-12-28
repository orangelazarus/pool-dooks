import { describe, expect, it } from "vitest";
import { createTestSession } from "@/lib/game-sdk/testing";
import { plugin } from "./plugin";
import { CreateSchema, type JoustDesktopView, type JoustView } from "./schema";

const intro = (id: string) => ({ v: 1, id: id.repeat(16), sdp: "v=0 203.0.113.7", ice: [["0", 0, "candidate:1 203.0.113.7"]] });

async function match(players: string[] | number = ["ann", "bob", "cat"]) {
  const t = createTestSession(plugin, { players, content: { arena: 3, obstacles: 1 }, isPublic: true });
  await t.start();
  return t;
}

describe("Bumper Joust", () => {
  it("introduces players to the host, and shows each introduction only to its addressee", async () => {
    const t = await match();
    await t.as("bob").act("signal", { to: "ann", data: intro("a") });
    const inbox = async (id: string | null) => (await t.as(id).act<JoustView>("state")).inbox;
    expect(await inbox("ann")).toEqual([{ from: "bob", data: intro("a") }]);
    expect(await inbox("bob")).toEqual([]);
    expect(await inbox("cat")).toEqual([]);
    expect(await inbox(null)).toEqual([]);
    // Neither the broadcast nor a spectator's page may carry an address.
    expect(JSON.stringify(t.broadcasts)).not.toContain("203.0.113.7");
    expect(JSON.stringify(await t.as(null).playProps())).not.toContain("203.0.113.7");
  });

  it("keeps only the latest introduction from each player", async () => {
    const t = await match();
    await t.as("bob").act("signal", { to: "ann", data: intro("a") });
    await t.as("bob").act("signal", { to: "ann", data: intro("b") });
    expect((await t.as("ann").act<JoustView>("state")).inbox).toEqual([{ from: "bob", data: intro("b") }]);
  });

  it("refuses strangers, player-to-player calls and malformed introductions", async () => {
    const t = await match();
    await expect(t.as(null).act("signal", { to: "ann", data: intro("a") })).rejects.toThrow();
    await expect(t.as("bob").act("signal", { to: "cat", data: intro("a") })).rejects.toThrow("host only");
    await expect(t.as("bob").act("signal", { to: "zed", data: intro("a") })).rejects.toThrow("No such player");
    await expect(t.as("bob").act("signal", { to: "ann", data: { ...intro("a"), sdp: "x".repeat(9000) } })).rejects.toThrow();
  });

  it("takes the score from the host only, once somebody has won", async () => {
    const t = await match();
    const scores = { ann: 1, bob: 3, cat: 0 };
    await expect(t.as("bob").act("result", { scores })).rejects.toThrow("Only the host");
    await expect(t.as("ann").act("result", { scores: { ann: 1, bob: 2 } })).rejects.toThrow("isn't over");
    await expect(t.as("ann").act("result", { scores: { ann: 1, zed: 3 } })).rejects.toThrow("Unknown player");
    expect(t.status()).toBe("in_progress");
    await t.as("ann").act("result", { scores });
    expect(t.status()).toBe("completed");
    expect((await t.result()).standings).toMatchObject([{ playerId: "bob", wins: 3 }, { playerId: "ann", wins: 1 }, { playerId: "cat", wins: 0 }]);
  });

  it("carries on when one of three leaves, and ends when only one is left", async () => {
    const t = await match();
    await t.as("bob").act("signal", { to: "ann", data: intro("a") });
    await t.leave("bob");
    expect((await t.as("ann").act<JoustView>("state")).inbox).toEqual([]);
    expect(t.status()).toBe("in_progress");
    await t.leave("cat");
    expect(t.status()).toBe("completed");
    expect((await t.result()).standings).toBeNull();
  });

  it("tells the downloadable game about the lobby, then the match", async () => {
    const t = createTestSession(plugin, { players: ["ann", "bob"], content: { arena: 3, obstacles: 1 }, isPublic: true });
    const ask = (id: string | null) => t.as(id).act<JoustDesktopView>("desktop");
    expect(await ask("bob")).toMatchObject({
      status: "lobby",
      me: "bob",
      hostId: "ann",
      players: [{ id: "ann" }, { id: "bob" }],
      settings: { arena: 3, obstacles: 1 },
      inbox: [],
    });
    await t.start();
    await t.as("ann").act("signal", { to: "bob", data: intro("a") });
    expect(await ask("bob")).toMatchObject({ status: "in_progress", inbox: [{ from: "ann" }] });
    expect(JSON.stringify(await ask(null))).not.toContain("203.0.113.7");
  });

  it("passes the goal on, and treats games from before it existed as the usual kind", async () => {
    const start = async (content: { arena: number; obstacles: number; goal?: number }) => {
      const t = createTestSession(plugin, { players: ["ann", "bob"], content, isPublic: true });
      await t.start();
      return t;
    };
    const hill = await start({ arena: 0, obstacles: 0, goal: 1 });
    expect((await hill.as("bob").act<JoustDesktopView>("desktop")).settings.goal).toBe(1);
    expect((await hill.as("ann").playProps()).settings).toMatchObject({ goal: 1 });
    await hill.as("ann").act("result", { scores: { ann: 3, bob: 1 } });
    expect((await hill.result()).settings).toBe("King of the hill · Classic arena · obstacles: none");
    const old = await start({ arena: 0, obstacles: 0 });
    await old.as("ann").act("result", { scores: { ann: 3, bob: 1 } });
    expect((await old.result()).settings).toBe("Classic arena · obstacles: none");
    expect(CreateSchema.parse({ arena: 0, obstacles: 0 }).goal).toBe(0);
    expect(CreateSchema.safeParse({ arena: 0, obstacles: 0, goal: 2 }).success).toBe(false);
  });

  it("can be played alone, against the computer", async () => {
    const t = await match(["ann"]);
    await expect(t.as("ann").act("result", { scores: { ann: 1, cpu9: 3 } })).rejects.toThrow("Unknown player");
    await t.as("ann").act("result", { scores: { ann: 2, cpu1: 3, cpu2: 0, cpu3: 1 } });
    expect((await t.result()).standings).toMatchObject([{ player: "Lady Crash", wins: 3 }, { playerId: "ann", wins: 2 }, { wins: 1 }, { wins: 0 }]);
  });

  it("has no computer drivers in the score of a game between people", async () => {
    const t = await match(["ann", "bob"]);
    await expect(t.as("ann").act("result", { scores: { ann: 1, cpu1: 3 } })).rejects.toThrow("Unknown player");
    await t.as("ann").act("result", { scores: { ann: 3, bob: 0 } });
    expect((await t.result()).standings).toHaveLength(2);
  });
});
