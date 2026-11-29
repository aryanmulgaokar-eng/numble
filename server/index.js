require("dotenv").config();
const path = require("path");
const express = require("express");
const { createServer } = require("http");
const { Server } = require("socket.io");
const registerSocketHandlers = require("./socketHandlers");
const { getDailyQuestions, submitDailyAnswers, getDailyLeaderboard } = require("./dailyChallenge");

const PORT = process.env.PORT || 3002;
const isProduction = process.env.NODE_ENV === "production";

const app = express();
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: isProduction ? false : { origin: "http://localhost:5174", credentials: true },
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

if (isProduction) {
  const clientDist = path.join(__dirname, "../client/dist");
  app.use(express.static(clientDist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

httpServer.listen(PORT, () => {
  console.log(`Numble server running on port ${PORT}`);
});
