import { describe, expect, it } from "vitest";
import { createTestSession } from "@/lib/game-sdk/testing";
import { plugin } from "./plugin";
import type { PoolDookContent } from "./schema";

const STORY = "The {{t1}} ate a {{t2}} in the secret garden.";

const content: PoolDookContent = {
  theme: "silly",
  bodyJson: {},
  bodyText: STORY,
  tokens: [
    { id: "t1", label: "an animal", type: "noun", position: 0, occurrence: 0 },
    { id: "t2", label: "a food", type: "noun", position: 1, occurrence: 0 },
  ],
  aiGenerated: false,
  extraWeird: false,
  importSource: null,
};

describe("Pool Dooks", () => {
  it("runs from a big screen whose host has no seat, and the screen never gets the story", async () => {
    const t = createTestSession(plugin, { players: 2, content, screenHost: "tv" });
    await t.start();
    expect(t.currentPlayerId()).toBe("p1");

    t.answer("p1", "t1", "walrus");
    const props = await t.screen().playProps();
    expect(props).toMatchObject({ tokenOrder: ["t1", "t2"], initialAnswers: { t1: { value: "walrus" } } });
    expect(JSON.stringify(props)).not.toContain("secret garden");
  });
});
