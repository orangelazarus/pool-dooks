import { afterEach, expect, it, vi } from "vitest";
import { createTestSession } from "@/lib/game-sdk/testing";
import { plugin } from "./plugin";
import { bustChance } from "./scoring";
import type { FarkleStatePayload } from "./schema";

afterEach(() => vi.restoreAllMocks());

/** The next dice to come up, in order. */
function rolls(...faces: number[]) {
  const random = vi.spyOn(Math, "random");
  for (const f of faces) random.mockReturnValueOnce((f - 0.5) / 6);
}

it("passes the dice on when the player whose turn it is leaves", async () => {
  const t = createTestSession(plugin, { players: 3, content: { targetScore: 10000, ruleset: "original" } });
  await t.start();
  expect(t.currentPlayerId()).toBe("p1");
  await t.as("p1").act("roll");
  await t.leave("p1");
  expect(t.currentPlayerId()).toBe("p2");
  expect(t.state()).toMatchObject({ diceRolled: null, turnScore: 0 });

  // Down to one player, the game ends.
  await t.leave("p3");
  expect(t.status()).toBe("completed");
});

it("runs from a big screen whose host has no seat", async () => {
  const t = createTestSession(plugin, { players: 2, content: { targetScore: 10000, ruleset: "original" }, screenHost: "tv" });
  await t.start();
  expect(t.currentPlayerId()).toBe("p1");
  await expect(t.as("tv").act("roll")).rejects.toMatchObject({ status: 403 });

  await t.as("p1").act("roll");
  const props = await t.screen().playProps();
  // A bust passes the dice on, so compare with wherever the roll left the game.
  expect(props).toMatchObject({ initialCurrentPlayerId: t.currentPlayerId(), initialDice: t.state()!.diceRolled });
  expect(t.state()!.scores).not.toHaveProperty("tv");
});

it("tells everyone watching what was picked, kept, lost and banked", async () => {
  const t = createTestSession(plugin, { players: 2, content: { targetScore: 5000, ruleset: "kcd" }, screenHost: "tv" });
  await t.start();
  const last = () => t.broadcasts.at(-1)!;
  const event = () => (last().data as FarkleStatePayload).event;

  rolls(4, 4, 4, 1, 2, 3);
  await t.as("p1").act("roll");
  expect(event()).toEqual({ kind: "roll", playerId: "p1" });

  // Still choosing: shown to everyone, decides nothing.
  await t.as("p1").act("select", { roll: 1, diceIndices: [0, 1, 2] });
  expect(last()).toMatchObject({ name: "selecting", data: { playerId: "p1", roll: 1, diceIndices: [0, 1, 2] } });
  expect(t.state()).toMatchObject({ turnScore: 0, diceRolled: [4, 4, 4, 1, 2, 3] });
  await expect(t.as("p2").act("select", { roll: 1, diceIndices: [0] })).rejects.toMatchObject({ status: 403 });
  // About an earlier roll: dropped.
  const sent = t.broadcasts.length;
  await t.as("p1").act("select", { roll: 0, diceIndices: [0] });
  expect(t.broadcasts).toHaveLength(sent);

  await t.as("p1").act("keep", { diceIndices: [0, 1, 2] });
  const group = { dice: [4, 4, 4], points: 400, label: "Three 4s" };
  expect(event()).toEqual({ kind: "keep", playerId: "p1", group });
  expect(await t.screen().playProps()).toMatchObject({ initialKept: [group], initialTurnScore: 400 });

  await t.as("p1").act("bank");
  expect(event()).toEqual({ kind: "bank", playerId: "p1", amount: 400, total: 400 });
  expect(t.state()!.kept).toEqual([]);

  rolls(1, 2, 2, 3, 3, 4);
  await t.as("p2").act("roll");
  await t.as("p2").act("keep", { diceIndices: [0] });
  rolls(2, 2, 3, 3, 4);
  await t.as("p2").act("roll");
  expect(event()).toEqual({ kind: "bust", playerId: "p2", dice: [2, 2, 3, 3, 4], lost: 100 });
  // The busted dice are never a live roll.
  expect((last().data as FarkleStatePayload).dice).toBeNull();
});

it("knows how risky a roll is", () => {
  expect(bustChance(1, "kcd")).toBeCloseTo(4 / 6);
  expect(bustChance(2, "original")).toBeCloseTo(16 / 36);
  expect(bustChance(6, "original")).toBeLessThan(0.03);
});
