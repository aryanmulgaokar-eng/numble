const STATS_KEY = "tallyon_stats";
const HISTORY_KEY = "tallyon_history";
const ACHIEVEMENTS_KEY = "tallyon_achievements";
const AVATAR_KEY = "tallyon_avatar";

export const ACHIEVEMENT_DEFS = [
  { id: "first_game",   icon: "🎯", label: "First Move",     desc: "Play your first daily challenge" },
  { id: "perfect",      icon: "💯", label: "Perfect Score",  desc: "Score 700/700 in a daily challenge" },
  { id: "sharpshooter", icon: "🏹", label: "Sharpshooter",   desc: "All 7 answers score 70+ pts" },
  { id: "streak_3",     icon: "🔥", label: "On a Roll",      desc: "3-day daily streak" },
  { id: "streak_7",     icon: "🔥", label: "Week Warrior",   desc: "7-day daily streak" },
  { id: "streak_30",    icon: "🏆", label: "Unstoppable",    desc: "30-day daily streak" },
  { id: "veteran",      icon: "🧠", label: "Number Nerd",    desc: "Play 10 daily challenges" },
  { id: "dedicated",    icon: "⭐", label: "Dedicated",      desc: "Play 50 daily challenges" },
  { id: "half_k",       icon: "🌟", label: "High Scorer",    desc: "Score 500+ in a daily challenge" },
];

function tryRead(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function tryWrite(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

export function getStats() {
  return tryRead(STATS_KEY) ?? {
    gamesPlayed: 0, totalScore: 0, bestScore: 0,
    currentStreak: 0, bestStreak: 0, lastPlayedDate: null,
  };
}

export function getHistory() {
  return tryRead(HISTORY_KEY) ?? [];
}

export function getUnlockedAchievements() {
  return new Set(tryRead(ACHIEVEMENTS_KEY) ?? []);
}

export function getAvatar() {
  return tryRead(AVATAR_KEY) ?? "🎯";
}

export function setAvatar(emoji) {
  tryWrite(AVATAR_KEY, emoji);
}

export function getAverageScore() {
  const s = getStats();
  if (!s.gamesPlayed) return 0;
  return Math.round(s.totalScore / s.gamesPlayed);
}

export function hasPlayedToday() {
  const date = new Date().toISOString().slice(0, 10);
  try { return !!localStorage.getItem(`tallyon_daily_${date}`); } catch { return false; }
}

// Called once after submitting daily answers. Returns array of newly earned achievement defs.
export function recordDailyResult(date, totalScore, breakdown) {
  const stats = getStats();
  if (stats.lastPlayedDate === date) return []; // already recorded today

  // History
  const history = getHistory();
  history.unshift({ date, score: totalScore });
  if (history.length > 30) history.splice(30);
  tryWrite(HISTORY_KEY, history);

  // Stats
  stats.gamesPlayed += 1;
  stats.totalScore += totalScore;
  if (totalScore > stats.bestScore) stats.bestScore = totalScore;

  const yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  if (stats.lastPlayedDate === yesterdayStr) {
    stats.currentStreak += 1;
  } else {
    stats.currentStreak = 1;
  }
  if (stats.currentStreak > stats.bestStreak) stats.bestStreak = stats.currentStreak;
  stats.lastPlayedDate = date;
  tryWrite(STATS_KEY, stats);

  // Achievements
  const unlocked = getUnlockedAchievements();
  const newlyEarned = [];

  function earn(id) {
    if (!unlocked.has(id)) {
      newlyEarned.push(ACHIEVEMENT_DEFS.find((a) => a.id === id));
      unlocked.add(id);
    }
  }

  earn("first_game");
  if (totalScore === 700) earn("perfect");
  if (breakdown.every((b) => b.pts >= 70)) earn("sharpshooter");
  if (totalScore >= 500) earn("half_k");
  if (stats.currentStreak >= 3)  earn("streak_3");
  if (stats.currentStreak >= 7)  earn("streak_7");
  if (stats.currentStreak >= 30) earn("streak_30");
  if (stats.gamesPlayed >= 10)   earn("veteran");
  if (stats.gamesPlayed >= 50)   earn("dedicated");

  tryWrite(ACHIEVEMENTS_KEY, [...unlocked]);
  return newlyEarned.filter(Boolean);
}

// ── Level / XP ─────────────────────────────────────────────────────────────

export const LEVELS = [
  { min: 0,     name: "Rookie",     icon: "🌱", color: "#9090b0" },
  { min: 500,   name: "Apprentice", icon: "📐", color: "#22d3a0" },
  { min: 1500,  name: "Explorer",   icon: "🔭", color: "#6c63ff" },
  { min: 3500,  name: "Analyst",    icon: "🧮", color: "#8b5cf6" },
  { min: 7000,  name: "Expert",     icon: "⚡", color: "#fbbf24" },
  { min: 12500, name: "Master",     icon: "🏆", color: "#f97316" },
  { min: 20000, name: "Legend",     icon: "👑", color: "#ef4444" },
];

export function getLevel(totalXP) {
  let lv = LEVELS[0];
  for (const l of LEVELS) { if (totalXP >= l.min) lv = l; }
  return lv;
}

export function getLevelProgress(totalXP) {
  const cur  = getLevel(totalXP);
  const idx  = LEVELS.indexOf(LEVELS.find((l) => l.min === cur.min));
  const next = LEVELS[idx + 1] ?? null;
  if (!next) return { cur, next: null, pct: 100 };
  const pct = Math.min(100, Math.round(((totalXP - cur.min) / (next.min - cur.min)) * 100));
  return { cur, next, pct };
}

// ── Streak creatures ────────────────────────────────────────────────────────

export const CREATURES = [
  { streak: 0,   emoji: "🌍", name: "THE EARTHLING",    desc: "Everyone starts on the ground." },
  { streak: 3,   emoji: "🛩️", name: "CADET",            desc: "3-day streak" },
  { streak: 7,   emoji: "🚀", name: "ROCKETEER",        desc: "7-day streak" },
  { streak: 14,  emoji: "🛸", name: "UFO SPOTTER",      desc: "14-day streak" },
  { streak: 21,  emoji: "🌙", name: "MOONWALKER",       desc: "21-day streak" },
  { streak: 30,  emoji: "⭐", name: "STARGAZER",        desc: "30-day streak" },
  { streak: 45,  emoji: "🌠", name: "COMET CHASER",     desc: "45-day streak" },
  { streak: 60,  emoji: "🪐", name: "ORBITER",          desc: "60-day streak" },
  { streak: 75,  emoji: "🌌", name: "NEBULA DRIFTER",   desc: "75-day streak" },
  { streak: 100, emoji: "☀️", name: "SOLAR DEITY",      desc: "100-day streak" },
  { streak: 365, emoji: "👾", name: "COSMIC LEGEND",    desc: "365-day streak" },
];

export function getCreature(streak) {
  let c = CREATURES[0];
  for (const cr of CREATURES) { if (streak >= cr.streak) c = cr; }
  return c;
}

// ── Tallies ─────────────────────────────────────────────────────────────────

export function scoreToTallies(score) {
  return Math.floor(score / 100);
}

// ── Share card ──────────────────────────────────────────────────────────────

export function buildShareText(date, totalScore, breakdown) {
  const tallies = scoreToTallies(totalScore);
  const tallyRow = "✦".repeat(tallies) + "✧".repeat(7 - tallies);
  const dots = breakdown.map((b) => {
    if (b.pts >= 70) return "🟢";
    if (b.pts >= 30) return "🟡";
    if (b.pts > 0)   return "🟠";
    return "🔴";
  }).join("");
  return `Tallyon 🚀 ${date}\n${tallyRow}  ${tallies}/7 tallies\nScore: ${totalScore}/700\n\n${dots}\n\n${typeof window !== "undefined" ? window.location.hostname : "tallyon.io"}`;
}
