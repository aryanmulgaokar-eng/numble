const fs = require("fs");
const path = require("path");

const LOG_FILE = path.join(__dirname, "used-questions.json");

function load() {
  try {
    return fs.existsSync(LOG_FILE) ? JSON.parse(fs.readFileSync(LOG_FILE, "utf8")) : {};
  } catch {
    return {};
  }
}

function save(data) {
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 90);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    const pruned = Object.fromEntries(
      Object.entries(data).filter(([d]) => d >= cutoffStr)
    );
    fs.writeFileSync(LOG_FILE, JSON.stringify(pruned, null, 2));
  } catch (err) {
    console.error("[usedQuestions] save failed:", err.message);
  }
}

// Returns array of question strings used in the last N days (excluding today)
function getRecent(dateStr, daysBack = 90) {
  const data = load();
  const start = new Date(dateStr + "T00:00:00Z");
  start.setDate(start.getDate() - daysBack);
  const startStr = start.toISOString().slice(0, 10);

  return Object.entries(data)
    .filter(([d]) => d >= startStr && d < dateStr)
    .flatMap(([, qs]) => qs);
}

// Records the question texts used for a given date
function markUsed(dateStr, questions) {
  if (!Array.isArray(questions) || questions.length === 0) return;
  const data = load();
  if (!data[dateStr]) {
    data[dateStr] = questions.map(q => q.question);
    save(data);
  }
}

module.exports = { getRecent, markUsed };
