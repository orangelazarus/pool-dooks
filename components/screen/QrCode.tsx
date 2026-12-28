import { encode } from "uqr";

/** A QR code as an inline SVG, dark on white with a quiet zone so phones can read it from any theme. */
export function QrCode({ text, className }: { text: string; className?: string }) {
  const { data, size } = encode(text);
  const quiet = 2;
  const total = size + quiet * 2;
  // One path of 1×1 squares: crisp at any size, and no innerHTML.
  let d = "";
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    })
  );
  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className={className}
      role="img"
      aria-label={`QR code for ${text}`}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
