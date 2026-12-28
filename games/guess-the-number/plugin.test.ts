import { describe, expect, it } from "vitest";
import { createTestSession } from "@/lib/game-sdk/testing";
import { plugin } from "./plugin";

describe("Guess the Number", () => {
  it("runs from a big screen whose host has no seat, and the screen never gets the number", async () => {
    const t = createTestSession(plugin, { players: 2, content: { minNumber: 1, maxNumber: 100, secretNumber: 42 }, screenHost: "tv" });
    await t.start();
    // Only the seated players get a turn.
    expect(t.currentPlayerId()).toBe("p1");

    t.answer("p1", "guess_p1", "77");
    const props = await t.screen().playProps();
    expect(props).toMatchObject({ min: 1, max: 100, tokenOrder: ["guess_p1", "guess_p2"], initialTokenIndex: 1 });
    expect(JSON.stringify(props)).not.toMatch(/42|77/);
  });
});
