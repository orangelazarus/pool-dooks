// Turns a GameDefinition into the GamePlugin the session engine consumes. All
// request handling for SDK games goes through runAction below — the one place
// that authenticates, authorizes and validates before game code runs.
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, sessions } from "@/lib/db";
import type { Session } from "@/lib/db/schema";
import type { GamePlugin } from "@/lib/games/types";
import { buildContentContext, buildSessionContext, resolveAiCaller } from "./context";
import { aiStatus } from "@/lib/ai/service";
import { checkAiUse } from "@/lib/ai/limits";
import { claimDueDeadline, getDeadline, getVisibleContent, lockSession } from "./storage";
import { GameError } from "./errors";
import { checkContentAuth, checkSessionAccess, parseInput, type Refusal } from "./checks";
import { runInTransaction } from "./tx";
import type { ContentAction, GameDefinition, SessionAction, SessionContext } from "./types";
import { SCREEN_VIEW_HEADER } from "./screen-mode";

const GAME_TYPE = /^[a-z][a-z0-9_]*$/;
const SHARE_CODE = /^[A-Z0-9]{6}$/;
// Written for Pool Dooks, the first game to shuffle; others word their own.
const DEFAULT_RANDOMIZE_TEXT = { label: "Randomize blank order", description: "Players fill blanks in a shuffled order" };

/**
 * The client's address. Caddy sets X-Forwarded-For itself and drops what the
 * client sent, so the last entry is the real one. Local dev has none.
 */
const clientIp = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";

const fail = (status: number, error: string, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status });

const refuse = (refusal: Refusal) => fail(refusal.status, refusal.error, refusal.extra);

/** Reads and validates an action's input: the JSON body, or the query string for GET. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readInput(req: NextRequest, action: ContentAction<any, any> | SessionAction<any, any, any>) {
  if (!action.input) return { ok: true as const, value: undefined };
  let raw: unknown;
  if (req.method === "GET") {
    raw = Object.fromEntries(req.nextUrl.searchParams);
  } else {
    try {
      raw = await req.json();
    } catch {
      return { ok: false as const, response: fail(400, "Invalid JSON body") };
    }
  }
  const parsed = parseInput(action, raw);
  return parsed.ok ? { ok: true as const, value: parsed.value } : { ok: false as const, response: refuse(parsed.refusal) };
}

async function runAction<C, S>(def: GameDefinition<C, S>, req: NextRequest, path: string[]): Promise<NextResponse> {
  try {
    const [area, a, b, ...rest] = path;

    // /api/games/<gameType>/content/<action>
    if (area === "content" && a && !b) {
      const action = Object.hasOwn(def.contentActions ?? {}, a) ? def.contentActions![a] : undefined;
      if (!action || (action.method ?? "POST") !== req.method) return fail(404, "Not found");

      const ctx = await buildContentContext<C>(def.gameType, { ai: def.ai, ip: clientIp(req) });
      const refused = checkContentAuth(action, ctx.viewer);
      if (refused) return refuse(refused);

      const input = await readInput(req, action);
      if (!input.ok) return input.response;
      const result =
        req.method === "GET"
          ? await runInTransaction(() => action.handler(ctx, input.value), { readOnly: true })
          : await action.handler(ctx, input.value);
      return NextResponse.json(result ?? { ok: true });
    }

    // /api/games/<gameType>/ai/status: what the viewer's page should offer
    if (area === "ai" && a === "status" && !b && req.method === "GET") {
      return NextResponse.json(await aiStatus(def.gameType, def.ai ?? {}, await resolveAiCaller(clientIp(req))));
    }

    // /api/games/<gameType>/sessions/<shareCode>/<action>
    if (area === "sessions" && a && b && rest.length === 0) {
      const isDeadline = b === DEADLINE_ACTION && !!def.onDeadline && req.method === "POST";
      const action = Object.hasOwn(def.sessionActions ?? {}, b) ? def.sessionActions![b] : undefined;
      if (!isDeadline && (!action || (action.method ?? "POST") !== req.method)) return fail(404, "Not found");
      if (!SHARE_CODE.test(a)) return fail(404, "Session not found");

      let [row] = await db.select().from(sessions).where(eq(sessions.shareCode, a));
      // A session of another game is "not found" here, not "forbidden".
      if (!row || row.gameType !== def.gameType) return fail(404, "Session not found");

      // An overdue deadline is settled before anything else sees the session.
      const fired = await fireDueDeadline(def, row);
      if (fired) row = fired;

      if (isDeadline) {
        // A browser whose countdown reached zero. Anyone who may see the game may nudge it.
        const ctx = await buildSessionContext<C, S>(def.gameType, row);
        if (!ctx.role) return fail(403, "This game is private");
        const deadline = await ctx.deadline.get();
        return NextResponse.json({
          fired: !!fired,
          deadline: deadline && { at: deadline.at.toISOString(), key: deadline.key },
          serverNow: new Date().toISOString(),
        });
      }
      if (!action) return fail(404, "Not found");

      const ctx = await buildSessionContext<C, S>(def.gameType, row);
      const refused = checkSessionAccess(action, ctx, ctx.session);
      if (refused) return refuse(refused);

      const input = await readInput(req, action);
      if (!input.ok) return input.response;

      if (req.method === "GET") {
        // A big screen fetches its view as nobody in particular, so a player who
        // opens the screen on a shared display never puts their own secrets on it.
        const asScreen = req.headers.get(SCREEN_VIEW_HEADER) === "screen" && action.access === "viewer";
        const viewCtx = asScreen ? asScreenContext(ctx) : ctx;
        const result = await runInTransaction(() => action.handler(viewCtx, input.value), { readOnly: true });
        return NextResponse.json(result ?? { ok: true });
      }
      // All of the handler's writes commit together; realtime and push go out after.
      const result = await runInTransaction(async () => {
        // The check above ran before the transaction: a player could have been
        // removed, or the game ended, since. Lock the session (as leaving does)
        // and check again against the roster as it is now.
        const locked = await lockSession(row.id);
        if (!locked) throw new GameError(404, "Session not found");
        const current = await buildSessionContext<C, S>(def.gameType, locked, { viewer: ctx.viewer });
        const refusedNow = checkSessionAccess(action, current, current.session);
        if (refusedNow) throw new GameError(refusedNow.status, refusedNow.error, refusedNow.extra);
        return action.handler(current, input.value);
      });
      return NextResponse.json(result ?? { ok: true });
    }

    return fail(404, "Not found");
  } catch (err) {
    if (err instanceof GameError) return fail(err.status, err.message, err.extra);
    console.error(`[game:${def.gameType}]`, err);
    return fail(500, "Something went wrong");
  }
}

/** The context a big screen is served with: allowed in as its viewer, then shown only what an observer sees. */
function asScreenContext<C, S>(ctx: SessionContext<C, S>): SessionContext<C, S> {
  return { ...ctx, viewer: null, role: "observer" };
}

/** The route a browser calls when its countdown runs out. Game action names may not start with "_". */
const DEADLINE_ACTION = "_deadline";

/**
 * Runs the game's onDeadline if the session's deadline has passed. Returns the
 * session as it is afterwards, or null if there was nothing due.
 */
async function fireDueDeadline<C, S>(def: GameDefinition<C, S>, row: Session): Promise<Session | null> {
  if (!def.onDeadline || row.status !== "in_progress" || !row.deadlineAt || row.deadlineAt > new Date()) return null;
  const fired = await runInTransaction(async () => {
    const key = await claimDueDeadline(row.id, new Date());
    if (key === null) return false; // Someone else got there first.
    const ctx = await buildSessionContext<C, S>(def.gameType, row);
    await ctx.deadline.clear(); // Tells open browsers the countdown is over.
    await def.onDeadline!(ctx, key);
    return true;
  }).catch((err) => {
    // A GameError from onDeadline is the game declining; the claim stands either way.
    if (err instanceof GameError) return true;
    throw err;
  });
  if (!fired) return null;
  const [after] = await db.select().from(sessions).where(eq(sessions.id, row.id));
  return after ?? null;
}

/**
 * Declares a game. This is the whole of a game's contract with core: what it
 * is, how a session of it runs, and the actions its client can call.
 */
export function defineGame<C = unknown, S = unknown>(def: GameDefinition<C, S>): GamePlugin & { definition: GameDefinition<C, S> } {
  if (!GAME_TYPE.test(def.gameType)) {
    throw new Error(`Invalid gameType "${def.gameType}": use lowercase letters, digits and underscores`);
  }
  for (const name of Object.keys(def.sessionActions ?? {})) {
    if (name.startsWith("_")) throw new Error(`${def.gameType}: session action "${name}" — names starting with "_" are core's`);
  }
  for (const [name, use] of Object.entries(def.ai ?? {})) {
    const problem = checkAiUse(name, use);
    if (problem) throw new Error(`${def.gameType}: ${problem}`);
  }
  if (def.timer) {
    if (!def.onDeadline) throw new Error(`${def.gameType}: a game with a timer must define onDeadline`);
    if (def.timer.options.length === 0 || def.timer.options.some((n) => !Number.isInteger(n) || n <= 0)) {
      throw new Error(`${def.gameType}: timer.options must be positive whole seconds`);
    }
  }
  const ctxFor = (session: Session) => buildSessionContext<C, S>(def.gameType, session);
  // Rendering a page settles an overdue deadline first, so nobody is shown a phase that has already ended.
  const settled = async (session: Session) => (await fireDueDeadline(def, session)) ?? session;

  return {
    gameType: def.gameType,
    displayName: def.displayName,
    icon: def.icon,
    description: def.description,
    browsePath: `/games/${def.gameType}`,
    minPlayers: def.minPlayers,
    maxPlayers: def.maxPlayers,
    randomize: def.supportsRandomize ? (def.randomizeText ?? DEFAULT_RANDOMIZE_TEXT) : null,
    timer: def.timer ? { options: [...def.timer.options], label: def.timer.label ?? "Timer" } : null,
    usesDeadlines: !!def.onDeadline,
    supportsLeaving: !!def.onPlayerLeft,

    async getContentMeta(gameContentId, viewerId) {
      const content = await getVisibleContent(def.gameType, gameContentId, viewerId);
      if (!content) throw new Error("Game content not found");
      return { title: content.title };
    },

    async start(session, randomize) {
      const ctx = await ctxFor(session);
      const started = (await def.start(ctx, { randomize })) ?? {};
      return {
        // The session engine needs a tokenOrder even from games that don't use
        // its turn model; give those one placeholder per player.
        tokenOrder: started.tokenOrder ?? ctx.session.players.map((p) => `turn_${p.id}`),
        firstPlayerId: started.firstPlayerId,
      };
    },

    async getAnswerHints(answer) {
      if (!def.getAnswerHints) return {};
      return def.getAnswerHints(await ctxFor(answer.session), {
        tokenId: answer.tokenId,
        value: answer.value,
        nextTokenId: answer.nextTokenId,
        nextPlayerId: answer.nextPlayerId,
      });
    },

    buildPlayProps: async (session) => def.buildPlayProps(await ctxFor(await settled(session))),
    buildScreenProps: async (session) => def.buildPlayProps(asScreenContext(await ctxFor(await settled(session)))),
    buildResult: async (session) => def.buildResult(await ctxFor(await settled(session))),
    async playerLeft(session, playerId, reason) {
      if (!def.onPlayerLeft) throw new Error(`${def.gameType} can't be left mid-game`);
      const ctx = await ctxFor(session);
      await def.onPlayerLeft(ctx, { playerId, reason });
      if (ctx.session.players.length === 0) await ctx.finish();
    },
    async getDeadline(session) {
      if (!def.onDeadline) return null;
      const deadline = await getDeadline(session.id);
      return deadline && { at: deadline.at.toISOString(), key: deadline.key };
    },
    getLobbyMeta: def.getLobbyMeta ? async (session) => def.getLobbyMeta!(await ctxFor(session)) : undefined,

    handleRequest: (req, path) => runAction(def, req, path),
    // For the test harness (lib/game-sdk/testing), which runs the game without HTTP or a database.
    definition: def,

    PlayComponent: def.PlayComponent,
    RevealComponent: def.RevealComponent,
    ScreenComponent: def.ScreenComponent,
    ScreenRevealComponent: def.ScreenRevealComponent,
    BrowsePage: def.BrowsePage,
    CreatePage: def.CreatePage,
    LibraryPage: def.LibraryPage,
  };
}
