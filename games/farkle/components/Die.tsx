import { cn } from "@/lib/utils";

// Pip positions on a 3x3 grid, by face.
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** A solid die for the big screen; its size comes from `className`. */
export function Die({ face, className, tone = "plain" }: { face: number; className?: string; tone?: "plain" | "picked" | "bust" }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-[22%] shadow-lg",
        tone === "picked" ? "bg-primary" : tone === "bust" ? "bg-destructive" : "bg-white",
        className
      )}
      role="img"
      aria-label={String(face)}
      data-die-face={face}
    >
      <span className="grid size-[76%] grid-cols-3 grid-rows-3 place-items-center">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={cn("size-[78%] rounded-full", PIPS[face].includes(i) && "bg-[#10222e]")} />
        ))}
      </span>
    </span>
  );
}
