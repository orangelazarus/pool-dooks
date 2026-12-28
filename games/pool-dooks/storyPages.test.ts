import { expect, it } from "vitest";
import { storyPages } from "./storyPages";

const flat = (pages: ReturnType<typeof storyPages>) => pages.map((p) => p.map((x) => x.text).join(""));

it("cuts a story at sentence ends and loses nothing", () => {
  const sentence = "The **walrus** ate a very large lunch in the garden. ";
  const pages = storyPages(sentence.repeat(6).trim());
  expect(pages.length).toBeGreaterThan(1);
  expect(flat(pages).join("")).toBe(sentence.repeat(6).trim().replaceAll("**", ""));
  for (const page of flat(pages)) expect(page.trim()).toMatch(/garden\.$/);
});

it("never cuts inside a word someone gave", () => {
  const pages = storyPages(`${"x".repeat(100)} **Dr. No. 5! ok** said hi.`);
  expect(pages).toHaveLength(1);
  expect(pages[0].filter((p) => p.given)).toEqual([{ text: "Dr. No. 5! ok", given: true }]);
});
