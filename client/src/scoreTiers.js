// Shared tier data — used by ScoreRevealScreen and MyScoreBanner
export const SCORE_TIERS = [
  { min: 100, emoji: "⭐", phrase: "STELLAR!",         color: "#fbbf24" },
  { min: 90,  emoji: "🚀", phrase: "ESCAPE VELOCITY!", color: "#22d3a0" },
  { min: 75,  emoji: "💫", phrase: "IN ORBIT!",        color: "#a78bfa" },
  { min: 50,  emoji: "🛸", phrase: "LIFTOFF!",         color: "#6c63ff" },
  { min: 25,  emoji: "☄️", phrase: "OFF COURSE!",      color: "#f97316" },
  { min: 1,   emoji: "🌑", phrase: "LOST IN SPACE!",   color: "#ef4444" },
  { min: 0,   emoji: "🕳️", phrase: "BLACK HOLE!",      color: "#6b7280" },
];

export const ZAP_TIER = { emoji: "💥", phrase: "SOLAR FLARE!", color: "#ef4444" };

export function getTier(pts, zapped = false) {
  if (zapped) return ZAP_TIER;
  return SCORE_TIERS.find(t => pts >= t.min) ?? SCORE_TIERS[SCORE_TIERS.length - 1];
}
