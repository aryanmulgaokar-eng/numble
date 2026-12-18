import { useMemo } from "react";

const W        = 500;
const H        = 190;
const PAD_L    = 28;
const PAD_R    = 28;
const AXIS_Y   = 148;
const LABEL_STEP    = 28;  // px per stagger level
const LABEL_MIN_GAP = 60;  // px before we bump to next level

const COLORS = [
  "#22d3a0", "#f87171", "#fbbf24", "#60a5fa",
  "#c084fc", "#fb923c", "#34d399", "#a78bfa",
];

function fmt(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  const abs = Math.abs(n);
  if (abs >= 1e12) return (n / 1e12).toPrecision(3) + "T";
  if (abs >= 1e9)  return (n / 1e9).toPrecision(3)  + "B";
  if (abs >= 1e6)  return (n / 1e6).toPrecision(3)  + "M";
  if (abs >= 10000) return new Intl.NumberFormat().format(Math.round(n));
  if (Number.isInteger(n)) return new Intl.NumberFormat().format(n);
  return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 }).format(n);
}

function axisRange(answer, guesses) {
  const all = [answer, ...guesses];
  const minV = Math.min(...all);
  const maxV = Math.max(...all);
  const span = maxV - minV || Math.abs(answer) * 0.5 || 1;
  return { lo: minV - span * 0.22, hi: maxV + span * 0.22 };
}

export default function NumberLine({ answer, answers, players, selfId, unit, revealed }) {
  const data = useMemo(() => {
    if (answer == null || !isFinite(answer)) return null;

    const pts = players
      .map((p, colorIdx) => ({
        id: p.id,
        name: p.name,
        emoji: p.emoji || "🎯",
        colorIdx,
        guess: (answers?.[p.id] ?? null),
      }))
      .filter(p => p.guess !== null && isFinite(p.guess));

    if (!pts.length) return null;

    const { lo, hi } = axisRange(answer, pts.map(p => p.guess));
    const span = hi - lo;

    function toX(v) {
      return PAD_L + ((v - lo) / span) * (W - PAD_L - PAD_R);
    }

    // Greedy stagger: sort by x, assign the lowest available level
    const sorted = [...pts].sort((a, b) => toX(a.guess) - toX(b.guess));
    const levelRightEdge = [];
    sorted.forEach(p => {
      const x = toX(p.guess);
      let lv = 0;
      while (levelRightEdge[lv] !== undefined && levelRightEdge[lv] > x - LABEL_MIN_GAP) lv++;
      p.level = lv;
      levelRightEdge[lv] = x + LABEL_MIN_GAP;
    });

    return { pts, toX, ansX: toX(answer), lo, hi };
  }, [answer, answers, players]);

  if (!data) return null;
  const { pts, toX, ansX, lo, hi } = data;

  const axisX1 = PAD_L;
  const axisX2 = W - PAD_R;
  const topAnswerY = 18;

  return (
    <div className="number-line-wrap">
      <div className="number-line-title">Where everyone landed</div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: "block", overflow: "visible" }}
        aria-label="Number line showing all guesses vs the correct answer"
      >
        {/* Axis */}
        <line x1={axisX1} y1={AXIS_Y} x2={axisX2} y2={AXIS_Y}
          stroke="var(--border)" strokeWidth="2" strokeLinecap="round" />

        {/* Axis end labels */}
        <text x={axisX1} y={AXIS_Y + 16} textAnchor="middle" fontSize="10" fill="var(--text2)">{fmt(lo)}</text>
        <text x={axisX2} y={AXIS_Y + 16} textAnchor="middle" fontSize="10" fill="var(--text2)">{fmt(hi)}</text>

        {/* Answer vertical guide */}
        <line
          x1={ansX} y1={topAnswerY + 24} x2={ansX} y2={AXIS_Y}
          stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4,3" opacity="0.6"
        />

        {/* Answer triangle marker on axis */}
        <polygon
          points={`${ansX},${AXIS_Y + 1} ${ansX - 8},${AXIS_Y - 15} ${ansX + 8},${AXIS_Y - 15}`}
          fill="var(--accent)"
        />

        {/* Answer label at top */}
        <text x={ansX} y={topAnswerY} textAnchor="middle" fontSize="12" fill="var(--accent)" fontWeight="700">
          🎯 {fmt(answer)}{unit ? ` ${unit}` : ""}
        </text>
        <text x={ansX} y={topAnswerY + 14} textAnchor="middle" fontSize="9.5" fill="var(--accent)" opacity="0.75">
          correct answer
        </text>

        {/* Player guess markers */}
        {pts.map((p, i) => {
          const isSelf   = p.id === selfId;
          const color    = isSelf ? "var(--accent)" : COLORS[p.colorIdx % COLORS.length];
          const x        = toX(p.guess);
          const isExact  = p.guess === answer;
          const labelY   = AXIS_Y - 26 - p.level * LABEL_STEP;
          const delay    = 120 + i * 75;

          return (
            <g
              key={p.id}
              className="nl-marker"
              style={{
                opacity: 0,
                animation: revealed ? `nlFadeIn 0.4s ${delay}ms forwards` : "none",
              }}
            >
              {/* Stem */}
              <line
                x1={x} y1={AXIS_Y - 2} x2={x} y2={labelY + 6}
                stroke={color} strokeWidth="1" opacity="0.35"
              />

              {/* Dot on axis */}
              <circle cx={x} cy={AXIS_Y} r={isSelf ? 8 : 6} fill={color} />
              {isExact && (
                <circle cx={x} cy={AXIS_Y} r={13} fill="none" stroke={color} strokeWidth="1.5" opacity="0.5" />
              )}

              {/* Player label */}
              <text
                x={x} y={labelY}
                textAnchor="middle" fontSize={isSelf ? 11.5 : 10}
                fill={color} fontWeight={isSelf ? "700" : "500"}
              >
                {p.emoji} {p.name}{isSelf ? " (you)" : ""}
              </text>

              {/* Guess value */}
              <text
                x={x} y={labelY + 13}
                textAnchor="middle" fontSize="9.5" fill="var(--text2)"
              >
                {fmt(p.guess)}{unit ? ` ${unit}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
