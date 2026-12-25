import { useState, useRef, useEffect } from "react";

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat().format(n);
}

function scorePts(guess, answer) {
  if (guess === null || answer === 0) return 0;
  if (guess === answer) return 100;
  const pctOff = Math.abs(guess - answer) / Math.abs(answer);
  return Math.min(99, Math.max(0, Math.round(100 * (1 - pctOff))));
}

function dotColor(pts) {
  if (pts >= 70) return "#22d3a0";
  if (pts >= 30) return "#fbbf24";
  if (pts > 0)  return "#f97316";
  return "#ef4444";
}

export default function PracticeScreen({ onBack, onPro, isPro }) {
  if (!isPro) {
    return (
      <div className="screen center-screen">
        <button className="back-btn" onClick={onBack} style={{ alignSelf: "flex-start" }}>← Back</button>
        <div style={{ textAlign: "center", maxWidth: 360 }}>
          <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>⚡</div>
          <h2 style={{ color: "#fff", marginBottom: "0.5rem" }}>Pro Feature</h2>
          <p style={{ color: "#9090b0", marginBottom: "0.5rem" }}>Upgrade to Tallyon Pro for unlimited practice questions.</p>
          <p style={{ color: "#6c63ff", marginBottom: "1.5rem" }}>$4.99/month · cancel anytime</p>
          <button className="btn-primary btn-large" onClick={onPro}>Upgrade to Pro →</button>
        </div>
      </div>
    );
  }
  const [phase, setPhase] = useState("loading"); // loading | question | reveal
  const [question, setQuestion] = useState(null);
  const [draft, setDraft] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const [history, setHistory] = useState([]); // [{pts}]
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  async function fetchQuestion() {
    setPhase("loading");
    setDraft("");
    setError(null);
    try {
      const res = await fetch("/api/practice/question");
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setQuestion(data);
      setPhase("question");
      setTimeout(() => inputRef.current?.focus(), 50);
    } catch {
      setError("Could not load a practice question. Please try again.");
      setPhase("question");
    }
  }

  useEffect(() => { fetchQuestion(); }, []);

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || draft.trim() === "" || draft.trim() === "-") return;
    const pts = scorePts(num, question.answer);
    setLastResult({ guess: num, pts });
    setHistory(h => [...h, { pts }]);
    setPhase("reveal");
  }

  function handleSkip() {
    setLastResult({ guess: null, pts: 0 });
    setHistory(h => [...h, { pts: 0 }]);
    setPhase("reveal");
  }

  const totalPracticed = history.length;
  const avgScore = totalPracticed > 0
    ? Math.round(history.reduce((s, h) => s + h.pts, 0) / totalPracticed)
    : 0;

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="screen practice-screen">
      <div className="archive-header">
        <button type="button" className="back-btn" onClick={onBack}>← Back</button>
        <h1 className="archive-title">🏋️ Practice</h1>
        {totalPracticed > 0 ? (
          <div className="practice-tally">{totalPracticed} done · avg {avgScore}</div>
        ) : <div />}
      </div>

      {/* Dot history */}
      {history.length > 0 && (
        <div className="practice-dots">
          {history.slice(-14).map((h, i) => (
            <div key={i} className="practice-dot" style={{ background: dotColor(h.pts) }} />
          ))}
        </div>
      )}

      {phase === "loading" && (
        <div className="center-screen" style={{ flex: 1 }}>
          <div className="generating-spinner" />
          <p className="generating-label">Loading question…</p>
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}

      {phase === "question" && question && (
        <>
          <div className="question-card practice-question-card">
            <div className="practice-label">Can you estimate this?</div>
            <p className="question-text">{question.question}</p>
            {question.unit && <p className="unit-hint">Answer in: <strong>{question.unit}</strong></p>}
          </div>

          <form onSubmit={handleSubmit} className="answer-form">
            <label className="field-label answer-field">
              Your estimate {question.unit ? `(${question.unit})` : ""}
              <input
                ref={inputRef}
                type="number"
                inputMode="decimal"
                value={draft}
                onChange={e => setDraft(e.target.value)}
                placeholder="Enter a number…"
                min="0"
                step="any"
              />
            </label>
            <button type="submit" className="btn-primary btn-large"
              disabled={draft.trim() === "" || draft.trim() === "-" || !isFinite(Number(draft.replace(/,/g, "")))}>
              Check answer →
            </button>
          </form>

          <button type="button" className="skip-btn" onClick={handleSkip}>
            Skip — show answer
          </button>
        </>
      )}

      {phase === "reveal" && question && lastResult && (
        <div className="practice-reveal">
          <div className="question-card">
            <p className="question-text">{question.question}</p>
          </div>

          <div className="practice-reveal-card">
            <div className="practice-correct-label">Correct answer</div>
            <div className="practice-correct-value">
              {formatNum(question.answer)}{question.unit ? ` ${question.unit}` : ""}
            </div>

            {lastResult.guess !== null && (
              <div className="practice-your-guess">
                Your guess: {formatNum(lastResult.guess)}{question.unit ? ` ${question.unit}` : ""}
              </div>
            )}

            <div className="practice-pts" style={{ color: dotColor(lastResult.pts) }}>
              +{lastResult.pts} <span className="practice-pts-label">pts</span>
            </div>

            <div className="practice-pts-bar-track">
              <div className="practice-pts-bar-fill"
                style={{ width: `${lastResult.pts}%`, background: dotColor(lastResult.pts), transition: "width 0.8s ease" }} />
            </div>
          </div>

          <button type="button" className="btn-primary btn-large" onClick={fetchQuestion}>
            Next question →
          </button>
        </div>
      )}
    </div>
  );
}
