export function Lives({ count, max = 3 }) {
  return (
    <span className="lives-display">
      {Array.from({ length: max }).map((_, i) => (
        <span key={i} className={i < count ? "life-full" : "life-empty"}>
          {i < count ? "❤️" : "🖤"}
        </span>
      ))}
    </span>
  );
}

export function RegenBar({ progress, threshold }) {
  if (!threshold || threshold <= 0) return null;
  const pct = Math.min(100, Math.round(((progress ?? 0) / threshold) * 100));
  return (
    <div className="regen-bar-track" title={`${progress ?? 0}/${threshold} pts to regen`}>
      <div className="regen-bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}
