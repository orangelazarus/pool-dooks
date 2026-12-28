// Shapes of what Bumper Joust keeps in core's game storage. The match itself
// runs in the players' browsers (github.com/orangelazarus/bumperjoust); this
// side seats the players, introduces their browsers to each other and records
// the score.
import { z } from "zod";

/** In the order the game itself numbers them. */
export const ARENAS = ["Classic", "Grand", "Colossal", "Tiltyard"] as const;
export const OBSTACLES = ["None", "A few", "Lots"] as const;
/** What wins a round. */
export const GOALS = ["Last one seated", "King of the hill"] as const;
export const WINS_NEEDED = 3;
/** Who fills the other cars when somebody plays alone. The game reports their wins under these ids. */
export const CPU_DRIVERS: Record<string, string> = { cpu1: "Lady Crash", cpu2: "Baron Bump", cpu3: "Dame Dodgem" };

/** Content row: the settings the host picked at creation time. */
export interface JoustContent {
  arena: number;
  obstacles: number;
  /** Missing from games made before there was a choice: 0. */
  goal?: number;
}

export const CreateSchema = z.object({
  arena: z.number().int().min(0).max(ARENAS.length - 1),
  obstacles: z.number().int().min(0).max(OBSTACLES.length - 1),
  goal: z.number().int().min(0).max(GOALS.length - 1).default(0),
});

/** A WebRTC offer or answer with its network candidates. Holds IP addresses. */
export const IntroductionSchema = z.object({
  v: z.number().int(),
  id: z.string().regex(/^[0-9a-f]{16}$/),
  sdp: z.string().max(8000),
  ice: z.array(z.tuple([z.string().max(100), z.number().int(), z.string().max(500)])).max(40),
});
export type Introduction = z.infer<typeof IntroductionSchema>;

export const SignalSchema = z.object({ to: z.string().max(64), data: IntroductionSchema });

/** Player id (or computer driver id, in a solo game) -> rounds won. */
export const ResultSchema = z.object({
  scores: z.record(z.string().max(64), z.number().int().min(0).max(WINS_NEEDED)),
});

/** Session state. Server-side only: each introduction is for one player's eyes. */
export interface JoustState {
  /** The latest introduction for each pair, keyed "from>to". */
  introductions: Record<string, { from: string; to: string; data: Introduction }>;
  /** Null until the match is over. */
  scores: Record<string, number> | null;
}

/** What one browser is shown: only introductions addressed to it. */
export interface JoustView {
  inbox: Array<{ from: string; data: Introduction }>;
}

/** What the downloadable game is shown. Released copies read this, so only add to it. */
export interface JoustDesktopView extends JoustView {
  status: string;
  me: string | null;
  hostId: string;
  players: Array<{ id: string; name: string }>;
  settings: JoustContent;
}
