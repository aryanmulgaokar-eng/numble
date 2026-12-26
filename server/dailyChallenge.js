const { getDailyQuestionsForDate } = require("./questionGenerator");

// In-memory cache: date string → { questions, answers, scores[] }
const cache = new Map();

function today() {
  return new Date().toISOString().slice(0, 10);
}

function calculateScore(guess, answer) {
  if (guess === null || !isFinite(guess) || answer === 0) return 0;
  const pctOff = Math.abs(guess - answer) / Math.abs(answer);
  if (pctOff > 2) return 0;
  return Math.max(1, Math.round(100 * Math.pow(1 - pctOff / 2, 2)));
}

function tomorrow() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function ensureToday() {
  const date = today();
  if (cache.has(date)) return cache.get(date);

  const rawQuestions = await getDailyQuestionsForDate(date);
  const questions = rawQuestions.map(q => ({ question: q.question, unit: q.unit, hint: q.hint }));
  const answers = rawQuestions.map(q => q.answer);

  const entry = { questions, answers, scores: [], leaderboard: [] };
  cache.set(date, entry);

  // Prune old dates
  for (const [d] of cache) {
    if (d < date) cache.delete(d);
  }

  // Pre-warm tomorrow's questions in the background so the first player of
  // the next day never waits on an AI call. Fire-and-forget — failures are
  // logged inside getDailyQuestionsForDate and fall back to the static bank.
  const tmr = tomorrow();
  if (!cache.has(tmr)) {
    getDailyQuestionsForDate(tmr).then((raw) => {
      if (cache.has(tmr)) return; // another request beat us to it
      const qs = raw.map(q => ({ question: q.question, unit: q.unit, hint: q.hint }));
      const ans = raw.map(q => q.answer);
      cache.set(tmr, { questions: qs, answers: ans, scores: [], leaderboard: [] });
      console.log(`[dailyChallenge] pre-warmed ${tmr} (${raw.length} questions)`);
    }).catch((err) => {
      console.warn(`[dailyChallenge] pre-warm for ${tmr} failed:`, err.message);
    });
  }

  return entry;
}

// Returns questions with answers so client can show per-question score reveals
async function getDailyQuestions() {
  const entry = await ensureToday();
  return { date: today(), questions: entry.questions, answers: entry.answers };
}

// Scores submitted answers server-side, records score, returns breakdown + distribution + leaderboard
async function submitDailyAnswers(guesses, name) {
  const entry = await ensureToday();
  if (!Array.isArray(guesses) || guesses.length !== 7) return null;

  let totalScore = 0;
  const breakdown = [];

  for (let i = 0; i < 7; i++) {
    const guess = typeof guesses[i] === "number" && isFinite(guesses[i]) ? guesses[i] : null;
    const pts = calculateScore(guess, entry.answers[i]);
    totalScore += pts;
    breakdown.push({
      question: entry.questions[i].question,
      unit: entry.questions[i].unit,
      correct: entry.answers[i],
      guess,
      pts,
    });
  }

  entry.scores.push(totalScore);

  // Leaderboard: top 10 named entries
  if (typeof name === "string" && name.trim()) {
    const safeName = name.trim().slice(0, 20);
    entry.leaderboard.push({ name: safeName, score: totalScore });
    entry.leaderboard.sort((a, b) => b.score - a.score);
    if (entry.leaderboard.length > 10) entry.leaderboard.length = 10;
  }

  return {
    totalScore,
    breakdown,
    distribution: [...entry.scores],
    leaderboard: [...entry.leaderboard],
  };
}

async function getDailyLeaderboard() {
  const entry = await ensureToday();
  return { leaderboard: [...entry.leaderboard], totalPlayers: entry.scores.length };
}

module.exports = { getDailyQuestions, submitDailyAnswers, getDailyLeaderboard };
