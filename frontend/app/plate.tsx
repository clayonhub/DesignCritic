import type { Graph } from "./state";

// A print-style illustration of the featured template. Coordinates only apply to
// this figure, never to the editable React Flow graph.
function Hardware({ kind }: { kind: string }) {
  if (kind === "PostgreSQL")
    return (
      <g>
        {[0, -24, -48].map((y) => (
          <g key={y} transform={`translate(0 ${y})`}>
            <path d="M-49 -14v19a49 20 0 0 0 98 0v-19Z" fill="var(--button)" />
            <ellipse cy="-14" rx="49" ry="20" fill="var(--bg)" />
            <path
              d="M-46 -6a46 18 0 0 0 92 0"
              fill="none"
              stroke="var(--button-type)"
              strokeWidth=".8"
            />
            <circle
              cx="25"
              cy="15"
              r="2"
              fill="var(--button-type)"
              stroke="none"
            />
          </g>
        ))}
        <ellipse cy="-62" rx="38" ry="14" fill="url(#engraving)" />
      </g>
    );
  if (kind === "Web Client")
    return (
      <g>
        <path d="M-53 5l40 -20 62 32 -40 21Z" fill="var(--soft)" />
        <path
          d="M-53 5v-69l7 -4 62 32v70l-7 4v-69l-62 -33"
          fill="var(--paper)"
        />
        <path d="M-53 5v-69l62 33v69Z" fill="var(--ink)" />
        <path d="M-46 0v-52L2 -27v52Z" fill="var(--bg)" />
        <path d="M-46 -41l48 25m-39 -11l26 13m-26 -5l14 7" fill="none" />
        <path d="M16 34l34 -17v6L9 44l-62 -32V5L9 38Z" fill="var(--bg)" />
      </g>
    );
  const rack = kind === "Application Server";
  return (
    <g>
      {(rack ? [0, -24, -48] : [0, -22]).map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <path d="M-56 -14L0 -42 56 -14 0 14Z" fill="var(--bg)" />
          <path d="M0 14L56 -14V5L0 33Z" fill="url(#engraving)" />
          <path
            d="M0 14L-56 -14V5L0 33Z"
            fill={rack ? "var(--ink)" : "var(--button)"}
          />
          <path
            d="M-49 -2l21 10m5 2l4 2m4 2l4 2"
            stroke={rack ? "var(--bg)" : "var(--button-type)"}
            strokeWidth="2"
          />
        </g>
      ))}
      {rack ? (
        <path
          d="M-25 -62l32 -16m-25 19l32 -16m-25 19l32 -16m-25 19l32 -16"
          strokeWidth="1"
        />
      ) : (
        <path
          d="M-21 -36H0l16 -8M0 -36l16 8m-9 -16h9v5M7 -28h9v-5"
          stroke="var(--accent)"
          strokeWidth="2.5"
          fill="none"
        />
      )}
    </g>
  );
}
const anchors: Record<string, number[]> = {
  n0: [85, 302],
  n1: [235, 228],
  n2: [361, 116],
  n4: [361, 350],
  n3: [512, 228],
};
export function Plate({ graph }: { graph: Graph }) {
  return (
    <svg
      className="plate"
      viewBox="0 0 600 446"
      role="img"
      aria-label={graph.edges
        .map((e) =>
          [e.source, e.target]
            .map((id) => graph.nodes.find((n) => n.id === id)?.label)
            .join(" to "),
        )
        .join(", ")}
    >
      <defs>
        <pattern
          id="engraving"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(26)"
        >
          <rect width="4" height="4" fill="var(--bg)" />
          <path d="M0 0v4" stroke="currentColor" strokeWidth="1.6" />
        </pattern>
        <pattern
          id="draft"
          width="17"
          height="17"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="1" cy="1" r=".85" fill="var(--grid)" />
        </pattern>
      </defs>
      <rect width="600" height="446" fill="url(#draft)" />
      <g stroke="currentColor" strokeWidth="1.2">
        <path d="M12 20h16M20 12v16M572 20h16M580 12v16M12 426h16M20 418v16M572 426h16M580 418v16" />
      </g>
      {graph.edges.map((e) => {
        const from = anchors[e.source],
          to = anchors[e.target];
        if (!from || !to) return null;
        const [x, y] = from,
          [a, b] = to;
        const angle = (Math.atan2(b - y, a - x) * 180) / Math.PI;
        return (
          <g
            key={e.id}
            fill="var(--accent)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <path d={`M${x} ${y}L${a} ${b}`} />
            <path
              transform={`translate(${(x + a) / 2} ${(y + b) / 2}) rotate(${angle})`}
              d="M-4 -4L5 0 -4 4Z"
            />
          </g>
        );
      })}
      {graph.nodes.map((n) => {
        const point = anchors[n.id];
        if (!point) return null;
        return (
          <g key={n.id} transform={`translate(${point.join(" ")})`}>
            <g stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path
                d="M-58 15L0 -14 58 15 0 44Z"
                fill="url(#engraving)"
                stroke="none"
              />
              <Hardware kind={n.kind} />
            </g>
            <text
              textAnchor="middle"
              x={n.kind === "Load Balancer" ? -25 : 0}
              y={n.kind === "Web Client" ? 73 : 66}
              fill="currentColor"
              fontSize="15"
            >
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
