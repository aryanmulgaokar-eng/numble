const STATS_KEY = "numble_stats";
const HISTORY_KEY = "numble_history";
const ACHIEVEMENTS_KEY = "numble_achievements";
const AVATAR_KEY = "numble_avatar";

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
  try { return !!localStorage.getItem(`numble_daily_${date}`); } catch { return false; }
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

export function buildShareText(date, totalScore, breakdown) {
  const dots = breakdown.map((b) => {
    if (b.pts >= 70) return "🟢";
    if (b.pts >= 30) return "🟡";
    if (b.pts > 0)   return "🟠";
    return "🔴";
  }).join("");
  return `Numble 🎯 ${date}\n${totalScore}/700\n\n${dots}\n\nnumble.onrender.com`;
}
