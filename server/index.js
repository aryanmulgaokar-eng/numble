require("dotenv").config();
const path = require("path");
const express = require("express");
const { createServer } = require("http");
const { Server } = require("socket.io");
const registerSocketHandlers = require("./socketHandlers");
const { getDailyQuestions, submitDailyAnswers, getDailyLeaderboard } = require("./dailyChallenge");
const { pickForDate, QUESTION_BANK } = require("./questionGenerator");
const { rooms } = require("./rooms");
const { regionFromHeaders } = require("./region");

const { handleCheckout, handleSession, handleVerify, handleWebhook } = require("./pro");

const PORT = process.env.PORT || 3002;
const isProduction = process.env.NODE_ENV === "production";

const app = express();

// Stripe webhook needs raw body — register BEFORE express.json()
app.post("/api/pro/webhook", express.raw({ type: "application/json" }), handleWebhook);

app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: isProduction ? false : { origin: "http://localhost:5174", credentials: true },
  pingTimeout: 120000,   // 2 min — survives phone app-switching
  pingInterval: 25000,
});

registerSocketHandlers(io);

// Daily challenge endpoints
app.get("/api/daily/questions", async (_req, res) => {
  try {
    const data = await getDailyQuestions();
    res.json(data);
  } catch (err) {
    console.error("Failed to get daily questions:", err);
    res.status(500).json({ error: "Failed to generate questions" });
  }
});

app.post("/api/daily/submit", async (req, res) => {
  try {
    const { answers, name } = req.body ?? {};
    const result = await submitDailyAnswers(answers, name);
    if (!result) return res.status(400).json({ error: "Invalid submission" });
    res.json(result);
  } catch (err) {
    console.error("Failed to submit daily answers:", err);
    res.status(500).json({ error: "Submission failed" });
  }
});

app.get("/api/daily/leaderboard", async (_req, res) => {
  try {
    const data = await getDailyLeaderboard();
    res.json(data);
  } catch (err) {
    console.error("Failed to get leaderboard:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── Pro: Archive endpoints ───────────────────────────────────────────────────

function scoreArchive(rawQ, guesses) {
  let totalScore = 0;
  const breakdown = rawQ.map((q, i) => {
    const guess = typeof guesses[i] === "number" && isFinite(guesses[i]) ? guesses[i] : null;
    const pctOff = guess !== null && q.answer !== 0 ? Math.abs(guess - q.answer) / Math.abs(q.answer) : null;
    const pts = pctOff === null || pctOff > 2 ? 0 : guess === q.answer ? 100 : Math.min(99, Math.max(1, Math.round(100 * Math.pow(1 - pctOff / 2, 2))));
    totalScore += pts;
    return { question: q.question, unit: q.unit, correct: q.answer, guess, pts };
  });
  return { totalScore, breakdown };
}

app.get("/api/archive/questions", (req, res) => {
  const { date } = req.query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: "Invalid date" });
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (date >= todayStr) {
    return res.status(400).json({ error: "Only past dates are in the archive" });
  }
  const rawQ = pickForDate(date, QUESTION_BANK, 7);
  const questions = rawQ.map(q => ({ question: q.question, unit: q.unit, hint: q.hint }));
  res.json({ date, questions });
});

app.post("/api/archive/submit", (req, res) => {
  const { date, answers } = req.body ?? {};
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: "Invalid date" });
  }
  if (!Array.isArray(answers) || answers.length !== 7) {
    return res.status(400).json({ error: "Invalid answers" });
  }
  const rawQ = pickForDate(date, QUESTION_BANK, 7);
  res.json(scoreArchive(rawQ, answers));
});

// ── Pro: Practice endpoint ───────────────────────────────────────────────────

app.get("/api/practice/question", (req, res) => {
  // Exclude today's 7 questions so practice doesn't spoil them
  const todayStr = new Date().toISOString().slice(0, 10);
  const todaySet = new Set(pickForDate(todayStr, QUESTION_BANK, 7).map(q => q.question));
  const pool = QUESTION_BANK.filter(q => !todaySet.has(q.question));
  const q = pool[Math.floor(Math.random() * pool.length)];
  // Practice sends the answer so the client can reveal it
  res.json({ question: q.question, answer: q.answer, unit: q.unit, hint: q.hint });
});

// ── Pro subscription endpoints ───────────────────────────────────────────────
app.post("/api/pro/checkout", handleCheckout);
app.post("/api/pro/session",  handleSession);
app.post("/api/pro/verify",   handleVerify);

// ── Public lobby browser ─────────────────────────────────────────────────────

const MODE_LABELS = {
  standard: "⭐ Standard",
  bomb: "💣 Tallyon Bomb",
  reaction: "⚡ Chain Reaction",
  chain: "🔗 Cosmic Chain",
};

function collectPublicLobbies(viewerRegion, modeFilter) {
  const list = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.phase !== "LOBBY") continue;
    const max = room.settings?.maxPlayers ?? 16;
    if (room.players.length >= max) continue;
    if (modeFilter && modeFilter !== "any" && room.gameMode !== modeFilter) continue;
    list.push({
      code: room.code,
      playerCount: room.players.length,
      maxPlayers: max,
      gameMode: room.gameMode || "standard",
      modeLabel: MODE_LABELS[room.gameMode] || "⭐ Standard",
      region: room.region ?? null,
      rounds: room.totalRounds,
    });
  }
  // Same region first, then fullest
  list.sort((a, b) => {
    const ar = a.region === viewerRegion ? 1 : 0;
    const br = b.region === viewerRegion ? 1 : 0;
    if (ar !== br) return br - ar;
    return b.playerCount - a.playerCount;
  });
  return list;
}

// GET /api/lobbies?region=NA&mode=bomb
app.get("/api/lobbies", (req, res) => {
  const viewerRegion = req.query.region || regionFromHeaders(req.headers);
  const modeFilter = req.query.mode || null;
  const list = collectPublicLobbies(viewerRegion, modeFilter);
  res.json(list.slice(0, 10));
});

// GET /api/lobbies/quickplay?region=NA&mode=bomb
app.get("/api/lobbies/quickplay", (req, res) => {
  const viewerRegion = req.query.region || regionFromHeaders(req.headers);
  const modeFilter = req.query.mode || null;
  const list = collectPublicLobbies(viewerRegion, modeFilter);
  res.json({ code: list[0]?.code ?? null });
});

// POST /api/feedback — logs player feedback to Render logs (view in dashboard)
app.post("/api/feedback", (req, res) => {
  const { message } = req.body ?? {};
  if (!message?.trim()) return res.status(400).json({ error: "Message required" });
  console.log(`[FEEDBACK] ${new Date().toISOString()} | ${message.trim().slice(0, 1000)}`);
  res.json({ ok: true });
});

if (isProduction) {
  const clientDist = path.join(__dirname, "../client/dist");
  app.use(express.static(clientDist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

httpServer.listen(PORT, () => {
  console.log(`Tallyon server running on port ${PORT}`);
});
