import { useState, useEffect, useRef, useCallback } from "react";
import ConfettiCanvas from "../components/ConfettiCanvas";
import {
  getStats, getHistory, getAverageScore,
  recordDailyResult, buildShareText,
  getLevel, getLevelProgress,
} from "../gameData";
import {
  playTick, playSuccess, playMiss, playVictory, playAchievement, playUrgent, isSoundOn,
} from "../sounds";

const QUESTION_TIME = 25;
const MAX_SCORE = 700;
const MERCH_URL = "https://numble.myshopify.com"; // update when live

function todayStr() { return new Date().toISOString().slice(0, 10); }

function getStoredResult() {
  try {
    const raw = localStorage.getItem(`numble_daily_${todayStr()}`);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function storeResult(result) {
  try { localStorage.setItem(`numble_daily_${todayStr()}`, JSON.stringify(result)); } catch {}
}

function getSavedName() {
  try { return localStorage.getItem("numble_name") ?? ""; } catch { return ""; }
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
  return `${Math.floor(diff / 3600000)}h ${Math.floor((diff % 3600000) / 60000)}m`;
}

function medalOf(i) { return ["🥇","🥈","🥉"][i] ?? ""; }

// ── Canvas result card ───────────────────────────────────────────────────────

function drawResultCard(canvas, date, totalScore, breakdown, streak) {
  const S = 540;
  canvas.width  = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  // Background
  const bg = ctx.createRadialGradient(S / 2, S / 3, 10, S / 2, S / 2, S * 0.75);
  bg.addColorStop(0, "#1a1a2e");
  bg.addColorStop(1, "#0f0f13");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Subtle grid pattern
  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x < S; x += 32) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,S); ctx.stroke(); }
  for (let y = 0; y < S; y += 32) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(S,y); ctx.stroke(); }

  // Header
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillStyle = "#f0f0f8";
  ctx.textAlign = "left";
  ctx.fillText("NUMBLE 🎯", 36, 54);
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillStyle = "#9090b0";
  ctx.textAlign = "right";
  ctx.fillText(date, S - 36, 54);
  ctx.textAlign = "left";

  // Divider
  ctx.strokeStyle = "#2e2e3e";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(36, 70); ctx.lineTo(S - 36, 70); ctx.stroke();

  // Score arc
  const cx = S / 2, cy = 210, r = 90;
  const pct = totalScore / MAX_SCORE;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#2e2e3e";
  ctx.lineWidth = 12;
  ctx.stroke();

  if (pct > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
    const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    grad.addColorStop(0, "#6c63ff");
    grad.addColorStop(1, "#22d3a0");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  ctx.font = "bold 42px system-ui, sans-serif";
  ctx.fillStyle = "#f0f0f8";
  ctx.textAlign = "center";
  ctx.fillText(String(totalScore), cx, cy + 14);
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillStyle = "#9090b0";
  ctx.fillText(`/ ${MAX_SCORE}`, cx, cy + 36);

  // Emoji row
  const dots = breakdown.map(b =>
    b.pts >= 70 ? "🟢" : b.pts >= 30 ? "🟡" : b.pts > 0 ? "🟠" : "🔴"
  );
  ctx.font = "36px system-ui, sans-serif";
  const rowW = dots.length * 44;
  dots.forEach((e, i) => ctx.fillText(e, cx - rowW / 2 + i * 44 + 22, 345));

  // Streak
  if (streak >= 2) {
    ctx.font = "bold 17px system-ui, sans-serif";
    ctx.fillStyle = "#fbbf24";
    ctx.textAlign = "center";
    ctx.fillText(`🔥 ${streak}-day streak`, cx, 388);
  }

  // Footer divider
  ctx.strokeStyle = "#2e2e3e";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(36, 430); ctx.lineTo(S - 36, 430); ctx.stroke();

  // URL
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillStyle = "#9090b0";
  ctx.textAlign = "center";
  ctx.fillText("numble.onrender.com", cx, 465);
}

// ── Bell curve ───────────────────────────────────────────────────────────────

function BellCurve({ distribution, myScore }) {
  if (!distribution || distribution.length === 0) return null;
  const BUCKETS = 10;
  const bucketSize = MAX_SCORE / BUCKETS;
  const counts = Array(BUCKETS).fill(0);
  for (const s of distribution) counts[Math.min(BUCKETS - 1, Math.floor(s / bucketSize))]++;
  const maxCount = Math.max(...counts, 1);
  const myBucket = Math.min(BUCKETS - 1, Math.floor(myScore / bucketSize));
  const total = distribution.length;
  const percentile = Math.round((distribution.filter(s => s < myScore).length / total) * 100);
  const W = 280, H = 120, PAD = 8;
  const barW = (W - PAD * 2) / BUCKETS - 2;
  return (
    <div className="bell-curve-wrap">
      <div className="bell-curve-label">Your score vs {total} player{total !== 1 ? "s" : ""} today</div>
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
              {c > 0 && <text x={x + barW / 2} y={y - 2} textAnchor="middle" fontSize="9"
                fill={isMe ? "var(--accent)" : "var(--text2)"}>{c}</text>}
            </g>
          );
        })}
        {[0, 350, 700].map(val => {
          const x = PAD + (val / MAX_SCORE) * (W - PAD * 2);
          return <text key={val} x={x} y={H + 16} textAnchor="middle" fontSize="10" fill="var(--text2)">{val}</text>;
        })}
      </svg>
      <div className="bell-percentile">You scored better than <strong>{percentile}%</strong> of players today</div>
    </div>
  );
}

// ── Sparkline ────────────────────────────────────────────────────────────────

function ScoreSparkline({ history }) {
  if (!history || history.length < 2) return null;
  const recent = [...history].reverse().slice(-7);
  const max = Math.max(...recent.map(h => h.score), 100);
  const today = todayStr();
  const W = 280, H = 60, barW = Math.floor(W / recent.length - 4);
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

// ── Results view ─────────────────────────────────────────────────────────────

function TopNav({ onMulti, onArchive, onPractice }) {
  return (
    <div className="daily-top-nav">
      <div className="daily-nav-logo">🎯 <span>Numble</span></div>
      <div className="daily-nav-actions">
        {onPractice && (
          <button type="button" className="daily-nav-pro" onClick={onPractice}>🏋️ Practice</button>
        )}
        {onArchive && (
          <button type="button" className="daily-nav-pro" onClick={onArchive}>📅 Archive</button>
        )}
        <button type="button" className="daily-nav-multi" onClick={onMulti}>🎮 Multi</button>
      </div>
    </div>
  );
}

function ResultsView({ results, distribution, stats, newAchievements, leaderboard, onMulti, onArchive, onPractice }) {
  const { totalScore, breakdown } = results;
  const pct = Math.round((totalScore / MAX_SCORE) * 100);
  const history = getHistory();
  const lv = getLevel(stats?.totalScore ?? 0);
  const lvProg = getLevelProgress(stats?.totalScore ?? 0);
  const cardRef = useRef(null);
  const [shareState, setShareState] = useState("idle"); // idle | copied | shared
  const [cardReady, setCardReady] = useState(false);

  // Draw the result card onto the hidden canvas
  useEffect(() => {
    if (!cardRef.current) return;
    drawResultCard(cardRef.current, todayStr(), totalScore, breakdown, stats?.currentStreak ?? 0);
    setCardReady(true);
  }, [totalScore, breakdown, stats]);

  async function handleNativeShare() {
    const canvas = cardRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      const file = new File([blob], `numble-${todayStr()}.png`, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Numble", text: buildShareText(todayStr(), totalScore, breakdown) });
          setShareState("shared");
          setTimeout(() => setShareState("idle"), 2000);
          return;
        } catch {}
      }
      // Fallback: download
      const link = document.createElement("a");
      link.download = `numble-${todayStr()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    });
  }

  function handleTwitter() {
    const text = buildShareText(todayStr(), totalScore, breakdown);
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener");
  }

  function handleCopy() {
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
      <TopNav onMulti={onMulti} onArchive={onArchive} onPractice={onPractice} />

      {/* Streak banner */}
      {stats?.currentStreak >= 2 && (
        <div className="streak-banner">🔥 {stats.currentStreak}-day streak!</div>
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
            <circle cx="60" cy="60" r="52" fill="none" stroke="url(#scoreGrad)" strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 52}`}
              strokeDashoffset={`${2 * Math.PI * 52 * (1 - pct / 100)}`}
              transform="rotate(-90 60 60)"
              style={{ transition: "stroke-dashoffset 1.2s ease" }}
            />
            <defs>
              <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6c63ff" />
                <stop offset="100%" stopColor="#22d3a0" />
              </linearGradient>
            </defs>
            <text x="60" y="56" textAnchor="middle" fontSize="22" fontWeight="700"
              fill="var(--text)" fontFamily="Space Grotesk, sans-serif">{totalScore}</text>
            <text x="60" y="72" textAnchor="middle" fontSize="11" fill="var(--text2)">/ {MAX_SCORE}</text>
          </svg>
        </div>
        <div className="results-title">Today's score</div>
        <div className="results-date">{todayStr()}</div>
      </div>

      {/* Level progress */}
      {stats && (
        <div className="level-row card">
          <div className="level-left">
            <span className="level-icon">{lv.icon}</span>
            <div>
              <div className="level-name" style={{ color: lv.color }}>{lv.name}</div>
              {lvProg.next && (
                <div className="level-next">{lvProg.next.min - (stats.totalScore ?? 0)} XP to {lvProg.next.name}</div>
              )}
            </div>
          </div>
          <div className="level-bar-wrap">
            <div className="level-bar-fill" style={{ width: `${lvProg.pct}%`, background: lv.color }} />
          </div>
        </div>
      )}

      {/* Share section */}
      <div className="card share-section">
        <div className="card-title">Share your result</div>
        <canvas ref={cardRef} className="result-card-canvas" />
        <div className="share-buttons">
          <button type="button" className="share-opt share-opt-primary" onClick={handleNativeShare} disabled={!cardReady}>
            {shareState === "shared" ? "✓ Shared!" : "📤 Share image"}
          </button>
          <button type="button" className="share-opt share-opt-twitter" onClick={handleTwitter}>
            𝕏 Tweet
          </button>
          <button type="button" className="share-opt" onClick={handleCopy}>
            {shareState === "copied" ? "✓ Copied!" : "📋 Copy text"}
          </button>
        </div>
      </div>

      {/* Stats row */}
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
            <div className="stat-val">{stats.bestStreak}🔥</div>
            <div className="stat-lbl">Best streak</div>
          </div>
        </div>
      )}

      {/* Sparkline */}
      <ScoreSparkline history={history} />

      {/* Bell curve */}
      <BellCurve distribution={distribution} myScore={totalScore} />

      {/* Global leaderboard */}
      {leaderboard?.length > 0 && (
        <div className="card">
          <h2 className="card-title">Today's top players</h2>
          <ul className="lb-list">
            {leaderboard.slice(0, 5).map((entry, i) => (
              <li key={i} className="lb-row">
                <span className="lb-medal">{medalOf(i) || `#${i + 1}`}</span>
                <span className="lb-name">{entry.name}</span>
                <span className="lb-score">{entry.score}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Next challenge */}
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

      {/* Merch */}
      <a href={MERCH_URL} target="_blank" rel="noopener noreferrer" className="merch-banner">
        <span className="merch-icon">🛍️</span>
        <div className="merch-body">
          <div className="merch-title">Get Numble merch</div>
          <div className="merch-sub">Rep your love for numbers</div>
        </div>
        <span className="merch-arrow">→</span>
      </a>

      {/* Pro upsell */}
      <div className="pro-banner">
        <span className="pro-star">✨</span>
        <div className="pro-body">
          <div className="pro-title">Numble Pro <span className="pro-badge">Coming soon</span></div>
          <div className="pro-sub">90-day history · exclusive avatars · custom card themes</div>
        </div>
      </div>
    </div>
  );
}

// ── Main daily screen ─────────────────────────────────────────────────────────

export default function DailyScreen({ onMulti, onArchive, onPractice }) {
  const [phase, setPhase] = useState("loading");
  const [questions, setQuestions] = useState(null);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState(Array(7).fill(null));
  const [draft, setDraft] = useState("");
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [results, setResults] = useState(null);
  const [distribution, setDistribution] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [stats, setStats] = useState(null);
  const [newAchievements, setNewAchievements] = useState([]);
  const [confetti, setConfetti] = useState(false);
  const [playerName, setPlayerName] = useState(getSavedName);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);
  const inputRef = useRef(null);
  const answersRef = useRef(Array(7).fill(null));

  // Boot: check if already played today
  useEffect(() => {
    const stored = getStoredResult();
    if (stored) {
      setResults(stored.results);
      setDistribution(stored.distribution ?? []);
      setLeaderboard(stored.leaderboard ?? []);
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
        if (t <= 4 && t > 1) playUrgent();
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
    playTick();

    if (qIdx < 6) {
      setQIdx((i) => i + 1);
    } else {
      submitAnswers([...answersRef.current]);
      setPhase("submitting");
    }
  }, [qIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitAnswers(finalAnswers) {
    try {
      const name = playerName.trim() || undefined;
      const res = await fetch("/api/daily/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: finalAnswers, name }),
      });
      const data = await res.json();
      storeResult({ results: data, distribution: data.distribution, leaderboard: data.leaderboard ?? [] });
      const earned = recordDailyResult(todayStr(), data.totalScore, data.breakdown);
      const freshStats = getStats();

      setNewAchievements(earned);
      setStats(freshStats);
      setResults(data);
      setDistribution(data.distribution ?? []);
      setLeaderboard(data.leaderboard ?? []);

      // Fire sounds and confetti
      if (data.totalScore >= 500) {
        playVictory();
        setConfetti(true);
        setTimeout(() => setConfetti(false), 4000);
      } else if (data.totalScore >= 300) {
        playSuccess();
      } else {
        playMiss();
      }
      if (earned.length > 0) {
        setTimeout(() => playAchievement(), 600);
      }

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

  // ── Render ──────────────────────────────────────────────────────────────────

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
        <TopNav onMulti={onMulti} onArchive={onArchive} onPractice={onPractice} />
        <div className="daily-intro-hero">
          <div className="home-logo">🗓️</div>
          <h1 className="home-title">Daily Challenge</h1>
          <p className="home-sub">{todayStr()}</p>
        </div>
        <div className="daily-rules card">
          <div className="daily-rule"><span className="rule-icon">7️⃣</span> 7 questions, all with number answers</div>
          <div className="daily-rule"><span className="rule-icon">⏱️</span> 25 seconds per question</div>
          <div className="daily-rule"><span className="rule-icon">🎯</span> Closer = more points (100 max per question)</div>
          <div className="daily-rule"><span className="rule-icon">📊</span> See how you rank after all 7</div>
        </div>
        <div className="card">
          <label className="field-label">
            Your name (for the leaderboard)
            <input
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={20}
              placeholder="e.g. Jamie (optional)"
            />
          </label>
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
      <>
        <ConfettiCanvas active={confetti} />
        <ResultsView
          results={results}
          distribution={distribution}
          stats={stats}
          newAchievements={newAchievements}
          leaderboard={leaderboard}
          onMulti={onMulti}
          onArchive={onArchive}
          onPractice={onPractice}
        />
      </>
    );
  }

  // Playing
  const q = questions?.[qIdx];
  const pct = timeLeft / QUESTION_TIME;
  const urgent = timeLeft <= 7;

  return (
    <>
      <ConfettiCanvas active={confetti} />
      <div className="screen question-screen">
        <div className="daily-progress">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className={`progress-dot${i < qIdx ? " done" : i === qIdx ? " active" : ""}`} />
          ))}
        </div>

        <div className="q-header">
          <span className="round-badge">Question {qIdx + 1} of 7</span>
          <span className={`timer-badge${urgent ? " urgent" : ""}`}>{timeLeft}s</span>
        </div>

        <div className="timer-bar-track">
          <div className={`timer-bar-fill${urgent ? " urgent" : ""}`}
            style={{ width: `${pct * 100}%`, transition: "width 1s linear" }} />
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
    </>
  );
}
