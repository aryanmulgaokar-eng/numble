import { useState, useEffect, useRef, useCallback } from "react";
import {
  getStats, getHistory, getAverageScore,
  recordDailyResult, buildShareText,
} from "../gameData";

const QUESTION_TIME = 25;
const MAX_SCORE = 700;

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getStoredResult() {
  try {
    const raw = localStorage.getItem(`numble_daily_${todayStr()}`);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function storeResult(result) {
  try {
    localStorage.setItem(`numble_daily_${todayStr()}`, JSON.stringify(result));
  } catch {}
}

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat().format(n);
}

function timeUntilTomorrow() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(0, 0, 0, 0);
  const diff = tomorrow - now;
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return `${h}h ${m}m`;
}

// Bell curve component
function BellCurve({ distribution, myScore }) {
  if (!distribution || distribution.length === 0) return null;
  const BUCKETS = 10;
  const bucketSize = MAX_SCORE / BUCKETS;
  const counts = Array(BUCKETS).fill(0);
  for (const s of distribution) {
    const b = Math.min(BUCKETS - 1, Math.floor(s / bucketSize));
    counts[b]++;
  }
  const maxCount = Math.max(...counts, 1);
  const myBucket = Math.min(BUCKETS - 1, Math.floor(myScore / bucketSize));
  const total = distribution.length;
  const below = distribution.filter((s) => s < myScore).length;
  const percentile = Math.round((below / total) * 100);
  const W = 280, H = 120, PAD = 8;
  const barW = (W - PAD * 2) / BUCKETS - 2;
  return (
    <div className="bell-curve-wrap">
      <div className="bell-curve-label">
        Your score vs {total} player{total !== 1 ? "s" : ""} today
      </div>
      <svg width={W} height={H + 24} viewBox={`0 0 ${W} ${H + 24}`} className="bell-svg">
        {counts.map((c, i) => {
          const x = PAD + i * ((W - PAD * 2) / BUCKETS) + 1;
          const barH = (c / maxCount) * (H - 16);
          const y = H - barH;
          const isMe = i === myBucket;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={barH} rx={3}
                fill={isMe ? "var(--accent)" : "var(--border)"} opacity={isMe ? 1 : 0.7} />
              {c > 0 && (
                <text x={x + barW / 2} y={y - 2} textAnchor="middle" fontSize="9"
                  fill={isMe ? "var(--accent)" : "var(--text2)"}>{c}</text>
              )}
            </g>
          );
        })}
        {[0, 350, 700].map((val) => {
          const x = PAD + (val / MAX_SCORE) * (W - PAD * 2);
          return (
            <text key={val} x={x} y={H + 16} textAnchor="middle" fontSize="10" fill="var(--text2)">{val}</text>
          );
        })}
      </svg>
      <div className="bell-percentile">
        You scored better than <strong>{percentile}%</strong> of players today
      </div>
    </div>
  );
}

// Score history sparkline
function ScoreSparkline({ history }) {
  if (!history || history.length < 2) return null;
  const recent = [...history].reverse().slice(-7);
  const max = Math.max(...recent.map((h) => h.score), 100);
  const today = todayStr();
  const W = 280, H = 60, barW = Math.floor((W / recent.length) - 4);
  return (
    <div className="sparkline-wrap">
      <div className="sparkline-label">Score history</div>
      <svg width={W} height={H + 16} viewBox={`0 0 ${W} ${H + 16}`}>
        {recent.map((h, i) => {
          const barH = Math.max(4, Math.round((h.score / max) * (H - 10)));
          const x = i * (W / recent.length) + 2;
          const y = H - barH;
          const isToday = h.date === today;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={barH} rx={3}
                fill={isToday ? "var(--accent)" : "var(--border)"} />
              {isToday && (
                <text x={x + barW / 2} y={y - 3} textAnchor="middle" fontSize="10"
                  fill="var(--accent)" fontWeight="700">{h.score}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Results view
function ResultsView({ results, distribution, stats, newAchievements, onBack }) {
  const { totalScore, breakdown } = results;
  const pct = Math.round((totalScore / MAX_SCORE) * 100);
  const history = getHistory();
  const [shareState, setShareState] = useState("idle");

  function handleShare() {
    const text = buildShareText(todayStr(), totalScore, breakdown);
    navigator.clipboard?.writeText(text).then(() => {
      setShareState("copied");
      setTimeout(() => setShareState("idle"), 2000);
    }).catch(() => {
      setShareState("copied");
      setTimeout(() => setShareState("idle"), 2000);
    });
  }

  return (
    <div className="screen daily-results-screen">
      <button type="button" className="back-btn" onClick={onBack}>← Back</button>

      {/* Streak banner */}
      {stats?.currentStreak >= 2 && (
        <div className="streak-banner">
          🔥 {stats.currentStreak}-day streak!
        </div>
      )}

      {/* New achievements */}
      {newAchievements?.length > 0 && (
        <div className="achievements-earned">
          <div className="ach-header">Achievement{newAchievements.length > 1 ? "s" : ""} unlocked!</div>
          {newAchievements.map((a, i) => (
            <div key={a.id} className="achievement-card" style={{ animationDelay: `${i * 150}ms` }}>
              <span className="ach-icon">{a.icon}</span>
              <div>
                <div className="ach-label">{a.label}</div>
                <div className="ach-desc">{a.desc}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Score ring */}
      <div className="results-hero">
        <div className="results-score-ring">
          <svg viewBox="0 0 120 120" width="120" height="120">
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--border)" strokeWidth="10" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--accent)" strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 52}`}
              strokeDashoffset={`${2 * Math.PI * 52 * (1 - pct / 100)}`}
              transform="rotate(-90 60 60)"
              style={{ transition: "stroke-dashoffset 1s ease" }}
            />
            <text x="60" y="56" textAnchor="middle" fontSize="22" fontWeight="700"
              fill="var(--text)" fontFamily="Space Grotesk, sans-serif">{totalScore}</text>
            <text x="60" y="72" textAnchor="middle" fontSize="11" fill="var(--text2)">/ {MAX_SCORE}</text>
          </svg>
        </div>
        <div className="results-title">Today's score</div>
        <div className="results-date">{todayStr()}</div>
      </div>

      {/* Share button */}
      <button type="button" className="share-btn" onClick={handleShare}>
        {shareState === "copied" ? "✓ Copied to clipboard!" : "📤 Share your result"}
      </button>

      {/* Stats */}
      {stats && stats.gamesPlayed > 0 && (
        <div className="card stats-row">
          <div className="stat-item">
            <div className="stat-val">{stats.gamesPlayed}</div>
            <div className="stat-lbl">Played</div>
          </div>
          <div className="stat-item">
            <div className="stat-val">{getAverageScore()}</div>
            <div className="stat-lbl">Avg</div>
          </div>
          <div className="stat-item">
            <div className="stat-val">{stats.bestScore}</div>
            <div className="stat-lbl">Best</div>
          </div>
          <div className="stat-item">
            <div className="stat-val">{stats.bestStreak}</div>
            <div className="stat-lbl">Max streak</div>
          </div>
        </div>
      )}

      {/* Score history sparkline */}
      <ScoreSparkline history={history} />

      {/* Bell curve */}
      <BellCurve distribution={distribution} myScore={totalScore} />

      <div className="daily-next-hint">
        Next challenge in <strong>{timeUntilTomorrow()}</strong>
      </div>

      {/* Breakdown */}
      <div className="breakdown-list">
        <div className="breakdown-header">Question breakdown</div>
        {breakdown.map((b, i) => (
          <div key={i}
            className={`breakdown-row ${b.pts === 100 ? "exact" : b.pts >= 70 ? "close" : b.pts >= 30 ? "ok" : "miss"}`}
          >
            <div className="breakdown-num">Q{i + 1}</div>
            <div className="breakdown-body">
              <div className="breakdown-q">{b.question}</div>
              <div className="breakdown-answers">
                <span className="breakdown-correct">✓ {formatNum(b.correct)}{b.unit ? ` ${b.unit}` : ""}</span>
                <span className="breakdown-sep">·</span>
                <span className="breakdown-guess">
                  You: {b.guess !== null ? `${formatNum(b.guess)}${b.unit ? ` ${b.unit}` : ""}` : "No answer"}
                </span>
              </div>
            </div>
            <div className="breakdown-pts">+{b.pts}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Main daily game
export default function DailyScreen({ onBack }) {
  const [phase, setPhase] = useState("loading");
  const [questions, setQuestions] = useState(null);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState(Array(7).fill(null));
  const [draft, setDraft] = useState("");
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [results, setResults] = useState(null);
  const [distribution, setDistribution] = useState([]);
  const [stats, setStats] = useState(null);
  const [newAchievements, setNewAchievements] = useState([]);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);
  const inputRef = useRef(null);
  const answersRef = useRef(Array(7).fill(null));

  // Check if already played today
  useEffect(() => {
    const stored = getStoredResult();
    if (stored) {
      setResults(stored.results);
      setDistribution(stored.distribution ?? []);
      setStats(getStats());
      setNewAchievements([]);
      setPhase("already_played");
    } else {
      setPhase("intro");
    }
  }, []);

  async function startGame() {
    setPhase("loading");
    setError(null);
    try {
      const res = await fetch("/api/daily/questions");
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setQuestions(data.questions);
      setQIdx(0);
      setAnswers(Array(7).fill(null));
      answersRef.current = Array(7).fill(null);
      setDraft("");
      setTimeLeft(QUESTION_TIME);
      setPhase("playing");
    } catch {
      setError("Could not load today's questions. Please try again.");
      setPhase("intro");
    }
  }

  // Timer
  useEffect(() => {
    if (phase !== "playing") return;
    setTimeLeft(QUESTION_TIME);
    setDraft("");
    if (inputRef.current) setTimeout(() => inputRef.current?.focus(), 50);

    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timerRef.current);
          advanceQuestion(null);
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [phase, qIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  const advanceQuestion = useCallback((guess) => {
    clearInterval(timerRef.current);
    answersRef.current[qIdx] = guess;
    setAnswers([...answersRef.current]);

    if (qIdx < 6) {
      setQIdx((i) => i + 1);
    } else {
      submitAnswers([...answersRef.current]);
      setPhase("submitting");
    }
  }, [qIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitAnswers(finalAnswers) {
    try {
      const res = await fetch("/api/daily/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: finalAnswers }),
      });
      const data = await res.json();
      storeResult({ results: data, distribution: data.distribution });
      const earned = recordDailyResult(todayStr(), data.totalScore, data.breakdown);
      setNewAchievements(earned);
      setStats(getStats());
      setResults(data);
      setDistribution(data.distribution ?? []);
      setPhase("results");
    } catch {
      setError("Failed to submit — your score may not have been saved.");
      setPhase("results");
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || num < 0 || draft.trim() === "") return;
    advanceQuestion(num);
  }

  // ── Render ──

  if (phase === "loading" || phase === "submitting") {
    return (
      <div className="screen center-screen">
        <div className="generating-spinner" />
        <p className="generating-label">{phase === "submitting" ? "Submitting…" : "Loading questions…"}</p>
      </div>
    );
  }

  if (phase === "intro") {
    return (
      <div className="screen daily-intro-screen">
        <button type="button" className="back-btn" onClick={onBack}>← Back</button>
        <div className="daily-intro-hero">
          <div className="home-logo">🗓️</div>
          <h1 className="home-title">Daily Challenge</h1>
          <p className="home-sub">{todayStr()}</p>
        </div>
        <div className="daily-rules card">
          <div className="daily-rule"><span className="rule-icon">7️⃣</span> 7 questions, all with number answers</div>
          <div className="daily-rule"><span className="rule-icon">⏱️</span> 25 seconds per question</div>
          <div className="daily-rule"><span className="rule-icon">🎯</span> The closer your answer, the more points (100 max per question)</div>
          <div className="daily-rule"><span className="rule-icon">📊</span> See how you compare to everyone else after</div>
        </div>
        {error && <div className="error-banner">{error}</div>}
        <button type="button" className="btn-primary btn-large" onClick={startGame}>
          Start today's challenge →
        </button>
      </div>
    );
  }

  if (phase === "already_played" || phase === "results") {
    return (
      <ResultsView
        results={results}
        distribution={distribution}
        stats={stats}
        newAchievements={newAchievements}
        onBack={onBack}
      />
    );
  }

  // Playing
  const q = questions?.[qIdx];
  const pct = timeLeft / QUESTION_TIME;
  const urgent = timeLeft <= 7;

  return (
    <div className="screen question-screen">
      <div className="daily-progress">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i}
            className={`progress-dot${i < qIdx ? " done" : i === qIdx ? " active" : ""}`}
          />
        ))}
      </div>

      <div className="q-header">
        <span className="round-badge">Question {qIdx + 1} of 7</span>
        <span className={`timer-badge${urgent ? " urgent" : ""}`}>{timeLeft}s</span>
      </div>

      <div className="timer-bar-track">
        <div className={`timer-bar-fill${urgent ? " urgent" : ""}`}
          style={{ width: `${pct * 100}%`, transition: "width 1s linear" }}
        />
      </div>

      <div className="question-card">
        <p className="question-text">{q?.question}</p>
        {q?.unit && <p className="unit-hint">Answer in: <strong>{q.unit}</strong></p>}
        {q?.hint && <p className="magnitude-hint">💡 {q.hint}</p>}
      </div>

      <form onSubmit={handleSubmit} className="answer-form">
        <label className="field-label answer-field">
          Your answer {q?.unit ? `(${q.unit})` : ""}
          <input
            ref={inputRef}
            type="number"
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Enter a number…"
            min="0"
            step="any"
          />
        </label>
        <button type="submit" className="btn-primary btn-large"
          disabled={draft.trim() === "" || !isFinite(Number(draft))}>
          {qIdx < 6 ? "Next →" : "Submit →"}
        </button>
      </form>

      <button type="button" className="skip-btn" onClick={() => advanceQuestion(null)}>
        Skip (0 pts)
      </button>
    </div>
  );
}
