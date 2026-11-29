const { generateQuestion } = require("./questionGenerator");

// In-memory cache: date string → { questions, answers, scores[] }
const cache = new Map();

function today() {
  return new Date().toISOString().slice(0, 10);
}

function calculateScore(guess, answer) {
  if (guess === null || !isFinite(guess) || answer === 0) return 0;
  const pctOff = Math.abs(guess - answer) / Math.abs(answer);
  return Math.max(0, Math.round(100 * (1 - pctOff)));
}

async function ensureToday() {
  const date = today();
  if (cache.has(date)) return cache.get(date);

  // Generate 7 questions sequentially so we don't hammer the AI
  const questions = [];
  const answers = [];
  for (let i = 0; i < 7; i++) {
    try {
      const q = await generateQuestion();
      questions.push({ question: q.question, unit: q.unit, hint: q.hint });
      answers.push(q.answer);
    } catch {
      questions.push({ question: "How many bones are in the adult human body?", unit: "bones", hint: "More than 100, less than 250" });
      answers.push(206);
    }
  }

  const entry = { questions, answers, scores: [], leaderboard: [] };
  cache.set(date, entry);

  // Prune old dates
  for (const [d] of cache) {
    if (d < date) cache.delete(d);
  }

  return entry;
}

// Returns questions without answers (safe to send to client)
async function getDailyQuestions() {
  const entry = await ensureToday();
  return { date: today(), questions: entry.questions };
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
