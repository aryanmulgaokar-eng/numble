import { useState, useEffect, useRef, useCallback } from "react";
import { playTick, playSuccess, playMiss, playVictory, playUrgent } from "../sounds";

const QUESTION_TIME = 25;
const MAX_SCORE = 700;

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat().format(n);
}

function getArchiveResult(date) {
  try { return JSON.parse(localStorage.getItem(`tallyon_archive_${date}`) ?? "null"); } catch { return null; }
}
function saveArchiveResult(date, data) {
  try { localStorage.setItem(`tallyon_archive_${date}`, JSON.stringify(data)); } catch {}
}

function getLast30Days() {
  const days = [];
  const today = new Date();
  for (let i = 1; i <= 30; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr + "T12:00:00Z");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// ── Date Picker ───────────────────────────────────────────────────────────────

function DatePicker({ onSelect, onBack }) {
  const days = getLast30Days();

  return (
    <div className="screen archive-screen">
      <div className="archive-header">
        <button type="button" className="back-btn" onClick={onBack}>← Back</button>
        <h1 className="archive-title">📅 Archive</h1>
        <div />
      </div>
      <p className="archive-sub">Replay any of the last 30 days</p>
      <div className="archive-grid">
        {days.map(date => {
          const result = getArchiveResult(date);
          return (
            <button
              key={date}
              type="button"
              className={`archive-tile${result ? " played" : ""}`}
              onClick={() => onSelect(date)}
            >
              <span className="archive-tile-date">{formatDateLabel(date)}</span>
              {result ? (
                <span className="archive-tile-score">{result.totalScore}</span>
              ) : (
                <span className="archive-tile-new">Play</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Archive game ──────────────────────────────────────────────────────────────

export default function ArchiveScreen({ onBack, isPro }) {
  if (!isPro) {
    return (
      <div className="screen archive-screen">
        <div className="archive-header">
          <button type="button" className="back-btn" onClick={onBack}>← Back</button>
          <h1 className="archive-title">📅 Archive</h1>
          <div />
        </div>
        <div className="pro-gate">
          <div className="pro-gate-icon">⚡</div>
          <h2 className="pro-gate-title">Pro Feature</h2>
          <p className="pro-gate-sub">Upgrade to Tallyon Pro to replay any past daily challenge.</p>
          <p className="pro-gate-price">$4.99/month · cancel anytime</p>
          <button className="btn-primary" onClick={onBack}>← Back</button>
        </div>
      </div>
    );
  }
  const [phase, setPhase] = useState("picker"); // picker | loading | playing | submitting | results
  const [selectedDate, setSelectedDate] = useState(null);
  const [questions, setQuestions] = useState(null);
  const [qIdx, setQIdx] = useState(0);
  const [draft, setDraft] = useState("");
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);
  const inputRef = useRef(null);
  const answersRef = useRef(Array(7).fill(null));
  const draftRef = useRef("");

  async function selectDate(date) {
    setSelectedDate(date);
    setPhase("loading");
    setError(null);

    // Check if already played
    const prior = getArchiveResult(date);
    if (prior) {
      setResults(prior);
      setPhase("results");
      return;
    }

    try {
      const res = await fetch(`/api/archive/questions?date=${date}`);
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setQuestions(data.questions);
      setQIdx(0);
      answersRef.current = Array(7).fill(null);
      setDraft("");
      setTimeLeft(QUESTION_TIME);
      setPhase("playing");
    } catch {
      setError("Could not load questions for that date.");
      setPhase("picker");
    }
  }

  // Timer
  useEffect(() => {
    if (phase !== "playing") return;
    setTimeLeft(QUESTION_TIME);
    setDraft("");
    draftRef.current = "";
    if (inputRef.current) setTimeout(() => inputRef.current?.focus(), 50);

    timerRef.current = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 4 && t > 1) playUrgent();
        if (t <= 1) {
          clearInterval(timerRef.current);
          const d = draftRef.current.trim();
          const num = Number(d.replace(/,/g, ""));
          advanceQuestion(d !== "" && d !== "-" && isFinite(num) ? num : null);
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
    playTick();
    if (qIdx < 6) {
      setQIdx(i => i + 1);
    } else {
      submitAnswers([...answersRef.current]);
      setPhase("submitting");
    }
  }, [qIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitAnswers(finalAnswers) {
    try {
      const res = await fetch("/api/archive/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate, answers: finalAnswers }),
      });
      const data = await res.json();
      saveArchiveResult(selectedDate, data);
      setResults(data);
      if (data.totalScore >= 500) playVictory();
      else if (data.totalScore >= 300) playSuccess();
      else playMiss();
      setPhase("results");
    } catch {
      setError("Failed to submit — please try again.");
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

  if (phase === "picker") {
    return <DatePicker onSelect={selectDate} onBack={onBack} />;
  }

  if (phase === "loading" || phase === "submitting") {
    return (
      <div className="screen center-screen">
        <div className="generating-spinner" />
        <p className="generating-label">{phase === "submitting" ? "Scoring…" : "Loading questions…"}</p>
      </div>
    );
  }

  if (phase === "results" && results) {
    const pct = Math.round((results.totalScore / MAX_SCORE) * 100);
    return (
      <div className="screen archive-results-screen">
        <div className="archive-header">
          <button type="button" className="back-btn" onClick={() => setPhase("picker")}>← Archive</button>
          <h1 className="archive-title">📅 {formatDateLabel(selectedDate)}</h1>
          <button type="button" className="back-btn" onClick={onBack}>Home</button>
        </div>

        <div className="archive-mode-badge">Archive replay</div>

        <div className="results-hero">
          <div className="results-score-ring">
            <svg viewBox="0 0 120 120" width="120" height="120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="var(--border)" strokeWidth="10" />
              <circle cx="60" cy="60" r="52" fill="none" stroke="url(#archiveGrad)" strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                strokeDashoffset={`${2 * Math.PI * 52 * (1 - pct / 100)}`}
                transform="rotate(-90 60 60)"
                style={{ transition: "stroke-dashoffset 1.2s ease" }}
              />
              <defs>
                <linearGradient id="archiveGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6c63ff" />
                  <stop offset="100%" stopColor="#22d3a0" />
                </linearGradient>
              </defs>
              <text x="60" y="56" textAnchor="middle" fontSize="22" fontWeight="700"
                fill="var(--text)" fontFamily="Space Grotesk, sans-serif">{results.totalScore}</text>
              <text x="60" y="72" textAnchor="middle" fontSize="11" fill="var(--text2)">/ {MAX_SCORE}</text>
            </svg>
          </div>
          <div className="results-title">{selectedDate}</div>
        </div>

        <div className="breakdown-list">
          <div className="breakdown-header">Question breakdown</div>
          {results.breakdown.map((b, i) => (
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

  // Playing
  const q = questions?.[qIdx];
  const pct = timeLeft / QUESTION_TIME;
  const urgent = timeLeft <= 7;

  return (
    <div className="screen question-screen">
      <div className="archive-mode-badge">📅 Archive: {formatDateLabel(selectedDate)}</div>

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
      </div>

      <form onSubmit={handleSubmit} className="answer-form">
        <label className="field-label answer-field">
          Your answer {q?.unit ? `(${q.unit})` : ""}
          <input
            ref={inputRef}
            type="number"
            inputMode="decimal"
            value={draft}
            onChange={e => { setDraft(e.target.value); draftRef.current = e.target.value; }}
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

      {error && <div className="error-banner">{error}</div>}
    </div>
  );
}
