#!/usr/bin/env node
// Big screen: a host runs Subterfuge from a shared screen without a seat, two
// guests play on their "phones", and the screen follows the game through a
// question and on to the final scores without ever showing a secret. 3 guest sign-ups.
//
//   node scripts/e2e/big-screen.mjs                # private session (needs migration 0017)
//   PUBLIC=1 node scripts/e2e/big-screen.mjs       # public session
//   BASE=https://pooldooks.com node scripts/e2e/big-screen.mjs
//   SHOTS=1 node scripts/e2e/big-screen.mjs        # also screenshot the screen at each stage
//
// Never prints question prompts or answers.
import { join as joinPath } from "node:path";
import { BASE, checker, closeDb, guest, guestName, join, launch, publicContentId, root, screenshotAll, until } from "./lib.mjs";

const { check, fail, done } = checker();
const browser = await launch();
const isPublic = process.env.PUBLIC === "1";

const lieBox = (page) => page.getByPlaceholder("Write a convincing lie");
const screenText = (page) => page.locator("[data-big-screen]").innerText();
/** SHOTS=1: the screen at one stage, TV-sized. These show question prompts, so look before sharing them. */
const shot = async (page, stage) => {
  if (process.env.SHOTS !== "1") return;
  await page.screenshot({ path: joinPath(root, "scripts", "e2e", "shots", `big-screen-${stage}.png`), fullPage: true });
};

/** Writes a lie on a phone; the text is unique, so the test can look for it on the screen. */
async function writeLie(page, text) {
  await lieBox(page).waitFor({ timeout: 15000 });
  await lieBox(page).fill(text);
  await page.getByRole("button", { name: "Submit" }).click();
  // The last lie in moves the game straight on to guessing.
  await page.locator("text=/Your lie:|Which one is the truth\\?/").first().waitFor({ timeout: 15000 });
}

/** Picks any choice that isn't the phone's own lie. */
async function pickSomething(page) {
  await page.getByText("Which one is the truth?").waitFor({ timeout: 15000 });
  const choices = page.locator("div.space-y-2 > button:not([disabled])");
  await choices.first().click();
  // The last pick moves the game straight on to the results.
  await page.locator("text=/Locked in\\.|Next question|See final scores/").first().waitFor({ timeout: 15000 });
}

try {
  const contentId = await publicContentId("subterfuge");
  const tv = await guest(browser, "T", `/sessions/new?gameType=subterfuge&gameContentId=${contentId}`);
  await tv.setViewportSize({ width: 1600, height: 900 });
  await tv.getByRole("switch", { name: "Run it on a big screen" }).click();
  if (isPublic) await tv.getByRole("switch", { name: "Public game" }).click();
  await tv.getByRole("button", { name: "Create Session" }).click();
  await tv.waitForURL(/\/screen\/[A-Z0-9]{6}$/);
  const code = tv.url().split("/").pop();
  console.log(`Subterfuge session ${code} (${isPublic ? "public" : "private"})`);

  // ── Lobby ────────────────────────────────────────────────────────────────
  check("lobby: screen shows the code", await until(() => tv.locator("[data-share-code]").getByText(code).isVisible()));
  check("lobby: screen shows a QR code", await until(() => tv.getByRole("img", { name: /QR code for/ }).isVisible()));
  check("lobby: host has no seat", (await screenText(tv)).includes(`0 of`));

  const p1 = await join(browser, "P", code);
  const p2 = await join(browser, "Q", code);
  check(
    "lobby: screen roster updates live",
    await until(async () => {
      const roster = await tv.locator("[data-screen-roster]").innerText();
      return roster.includes(guestName("P")) && roster.includes(guestName("Q"));
    })
  );
  await shot(tv, "1-lobby");
  check("lobby: phones offer the big screen", await p1.locator("[data-open-screen]").isVisible());
  check("lobby: phones don't list the screen host", !(await p1.getByText(guestName("T")).isVisible()));

  await tv.getByRole("button", { name: "Start game" }).click();
  check("start: phones reach /play", await until(async () => [p1, p2].every((p) => p.url().endsWith("/play"))));
  check("start: screen shows the question", await until(() => tv.locator("[data-screen-prompt]").isVisible()));

  // ── One question ─────────────────────────────────────────────────────────
  const lie1 = `SCREENLIE ${guestName("P")}`.toUpperCase();
  const lie2 = `SCREENLIE ${guestName("Q")}`.toUpperCase();
  await writeLie(p1, lie1);
  check(
    "lying: screen shows who's done, live",
    await until(async () => (await tv.locator("[data-screen-progress] [data-state=done]").count()) === 1)
  );
  await shot(tv, "2-lying");
  check("lying: screen doesn't show the lie", !(await screenText(tv)).includes(lie1));

  // P1 opens the screen too: it must not carry P1's own lie.
  const p1Screen = await p1.context().newPage();
  await p1Screen.goto(`${BASE}/screen/${code}`);
  await p1Screen.locator("[data-screen-prompt]").waitFor({ timeout: 15000 });
  check("lying: a player's screen doesn't show their lie", !(await screenText(p1Screen)).includes(lie1));

  await writeLie(p2, lie2);
  check("guessing: screen shows the choices", await until(() => tv.locator("[data-screen-choices]").isVisible()));
  const guessingText = await screenText(tv);
  await shot(tv, "3-guessing");
  check("guessing: both lies are among them", guessingText.includes(lie1) && guessingText.includes(lie2));
  check("guessing: no authors before results", !guessingText.includes("'s lie") && !guessingText.includes("The truth"));

  await pickSomething(p1);
  await pickSomething(p2);
  check("results: screen shows the results", await until(() => tv.locator("[data-screen-results]").isVisible()));
  await shot(tv, "4-results");
  // The lies come out one at a time first; the truth is last.
  check("results: the truth comes out", await until(async () => (await tv.locator("[data-truth]").count()) === 1, 30000));
  check("results: scores follow", await until(() => tv.locator("[data-screen-results][data-finished]").isVisible()));
  check("results: the player's screen follows too", await until(() => p1Screen.locator("[data-screen-results]").isVisible()));

  // ── Where the seatless host is sent ──────────────────────────────────────
  const tvPhone = await tv.context().newPage();
  await tvPhone.goto(`${BASE}/sessions/${code}/play`);
  check("host's /play goes to the screen", await until(async () => tvPhone.url().endsWith(`/screen/${code}`)));
  await tvPhone.close();

  // ── To the end ───────────────────────────────────────────────────────────
  for (let round = 1; ; round++) {
    const last = await p1.getByRole("button", { name: "See final scores" }).isVisible();
    await p1.getByRole("button", { name: last ? "See final scores" : "Next question" }).click();
    if (last) break;
    await writeLie(p1, `${lie1} ${round}`);
    await writeLie(p2, `${lie2} ${round}`);
    await pickSomething(p1);
    await pickSomething(p2);
    await p1.locator("text=/Next question|See final scores/").first().waitFor({ timeout: 15000 });
  }
  check("end: screen shows the final scores", await until(() => tv.locator("[data-screen-winner]").isVisible(), 20000));
  await shot(tv, "5-end");
  check("end: screen stays on /screen", tv.url().endsWith(`/screen/${code}`));
  check("end: host gets 'Pick the next game'", await tv.getByRole("link", { name: "Pick the next game" }).isVisible());
} catch (err) {
  console.log(`FAIL  run stopped: ${err.message.split("\n")[0]}`);
  fail();
  await screenshotAll(browser, "big-screen");
} finally {
  await browser.close();
  await closeDb();
  done();
}
