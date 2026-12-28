// Shapes of what Farkle keeps in core's game storage. Validated here, in code —
// Farkle owns no database tables.
import { z } from "zod";
import type { Ruleset } from "./scoring";

/** Content row: the settings the host picked at creation time. */
export interface FarkleContent {
  targetScore: number;
  ruleset: Ruleset;
}

/** Dice set aside together, and what for. */
export interface KeptGroup {
  dice: number[];
  points: number;
  /** "Three 4s", "Single 5 + Single 1". */
  label: string;
}

/** Session state: the live turn. */
export interface FarkleState {
  /** The roll waiting to be resolved, or null between rolls. */
  diceRolled: number[] | null;
  diceRemaining: number;
  turnScore: number;
  rollsThisTurn: number;
  /** What this turn has set aside so far. Missing on games from before it was kept. */
  kept?: KeptGroup[];
  // Banked totals per playerId. Also doubles as the "has this player ever
  // banked" check (scores[id] ?? 0) > 0 for the Original ruleset's one-time
  // 500-point entry threshold.
  scores: Record<string, number>;
}

/** What every action returns and broadcasts: the turn as clients should now show it. */
export interface FarkleStatePayload {
  currentPlayerId: string;
  dice: number[] | null;
  diceRemaining: number;
  turnScore: number;
  rollsThisTurn: number;
  scores: Record<string, number>;
  farkled: boolean;
  banked: boolean;
  hotDice: boolean;
  bankedAmount?: number;
  /** What this turn has set aside so far. */
  kept: KeptGroup[];
  /** What the player did, for everyone watching. */
  event:
    | { kind: "roll"; playerId: string }
    | { kind: "keep"; playerId: string; group: KeptGroup }
    | { kind: "bank"; playerId: string; amount: number; total: number }
    | { kind: "bust"; playerId: string; dice: number[]; lost: number }
    | { kind: "left"; playerId: string };
}

/** Broadcast while a player is still choosing dice. Nothing is decided until they set them aside. */
export interface SelectingPayload {
  playerId: string;
  /** The roll this is about, so a late message can't mark the next one. */
  roll: number;
  diceIndices: number[];
}

export const CreateSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  targetScore: z.union([z.literal(2000), z.literal(3000), z.literal(5000)]),
  ruleset: z.enum(["original", "kcd"]),
});

export const KeepSchema = z.object({
  diceIndices: z.array(z.number().int().min(0)).min(1),
});

export const SelectSchema = z.object({
  roll: z.number().int().min(0),
  diceIndices: z.array(z.number().int().min(0).max(5)).max(6),
});
