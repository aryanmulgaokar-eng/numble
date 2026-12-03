import { useState, useEffect, useRef } from "react";
import { useGame } from "../GameContext";

function useCountdown(deadline) {
  const [ms, setMs] = useState(deadline ? Math.max(0, deadline - Date.now()) : 0);
  useEffect(() => {
    if (!deadline) return;
    const tick = () => setMs(Math.max(0, deadline - Date.now()));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [deadline]);
  return ms;
}

function formatNumber(n) {
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
}

export default function QuestionScreen() {
  const { room, selfId, submitAnswer } = useGame();
  const [draft, setDraft] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const inputRef = useRef(null);
  const msLeft = useCountdown(room.phaseDeadline);
  const secsLeft = Math.ceil(msLeft / 1000);
  const pct = room.phaseDeadline && room.phaseDuration ? Math.min(1, msLeft / room.phaseDuration) : 1;

  const isGenerating = room.phase === "GENERATING";
  const myPlayer = room.players.find((p) => p.id === selfId);
  const alreadySubmitted = myPlayer?.submitted || submitted;
  const isEliminated = (room.eliminated || []).includes(selfId);

  // For life-based modes, show tally among active players only
  const eliminated = room.eliminated || [];
  const activePlayers = room.players.filter(p => !eliminated.includes(p.id));
  const isLifeMode = !!room.gameMode && room.gameMode !== "standard";
  const tallyGroup = isLifeMode ? activePlayers : room.players;
  const submittedCount = tallyGroup.filter((p) => p.submitted).length;

  useEffect(() => {
    // Reset local state each new question
    setDraft("");
    setSubmitted(false);
    if (inputRef.current) inputRef.current.focus();
  }, [room.roundNumber]);

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || num < 0 || draft.trim() === "") return;
    submitAnswer(num);
    setSubmitted(true);
  }

  if (isGenerating) {
    return (
      <div className="screen center-screen">
        <div className="generating-spinner" aria-label="Generating question" />
        <p className="generating-label">Generating question…</p>
        <p className="round-badge">Round {room.roundNumber} of {room.totalRounds}</p>
      </div>
    );
  }

  const { question, unit, hint } = room.currentQuestion ?? {};

  return (
    <div className="screen question-screen">
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
        <span className={`timer-badge${secsLeft <= 10 ? " urgent" : ""}`}>
          {secsLeft}s
        </span>
      </div>

      <div className="timer-bar-track">
        <div
          className={`timer-bar-fill${secsLeft <= 10 ? " urgent" : ""}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>

      <div className="question-card">
        <p className="question-text">{question}</p>
        {unit && <p className="unit-hint">Answer in: <strong>{unit}</strong></p>}
        {hint && <p className="magnitude-hint">💡 {hint}</p>}
      </div>

      <div className="submit-tally">
        {submittedCount}/{tallyGroup.length} answered
      </div>

      {isEliminated ? (
        <div className="eliminated-watch">
          <span className="eliminated-icon">💀</span>
          <p>You were eliminated — watching this round</p>
        </div>
      ) : alreadySubmitted ? (
        <div className="submitted-state">
          <div className="submitted-icon">✓</div>
          <p className="submitted-label">Answer locked in!</p>
          <p className="submitted-sub">Waiting for others…</p>
          <ul className="answer-status-list">
            {tallyGroup.map((p) => (
              <li key={p.id} className={`answer-status-row${p.submitted ? " done" : ""}`}>
                <span>{p.submitted ? "✓" : "⏳"}</span>
                <span>{p.emoji || ""} {p.name}{p.id === selfId ? " (you)" : ""}</span>
              </li>
            ))}
          </ul>
          <div className="live-standings">
            <div className="live-standings-title">Live standings</div>
            {[...room.players]
              .sort((a, b) => b.score - a.score)
              .map((p, i) => (
                <div key={p.id} className={`live-standing-row${p.id === selfId ? " ls-self" : ""}`}>
                  <span className="ls-rank">#{i + 1}</span>
                  <span className="ls-name">{p.emoji} {p.name}</span>
                  <span className="ls-score">{p.score}</span>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="answer-form">
          <label className="field-label answer-field">
            Your answer {unit ? `(${unit})` : ""}
            <input
              ref={inputRef}
              type="number"
              inputMode="decimal"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Enter a number…"
              min="0"
              step="any"
              autoFocus
            />
          </label>
          <button
            type="submit"
            className="btn-primary btn-large"
            disabled={draft.trim() === "" || !isFinite(Number(draft))}
          >
            Lock in answer →
          </button>
        </form>
      )}
    </div>
  );
}
