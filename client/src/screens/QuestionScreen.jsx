import { useState, useEffect, useRef } from "react";
import { useGame } from "../GameContext";
import { playUrgent } from "../sounds";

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
  const { room, selfId, submitAnswer, connected } = useGame();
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
    setDraft("");
    setSubmitted(false);
    if (inputRef.current) inputRef.current.focus();
  }, [room.roundNumber]);

  const prevSecsRef = useRef(null);
  useEffect(() => {
    if (!alreadySubmitted && secsLeft <= 5 && secsLeft > 0 && secsLeft !== prevSecsRef.current) {
      prevSecsRef.current = secsLeft;
      playUrgent();
    }
  }, [secsLeft, alreadySubmitted]);

  // Auto-submit when timer expires if player has a valid draft
  const autoSubmittedRef = useRef(false);
  useEffect(() => {
    if (msLeft === 0 && !alreadySubmitted && !autoSubmittedRef.current && draft.trim() !== "") {
      const num = Number(draft.replace(/,/g, ""));
      if (isFinite(num)) {
        autoSubmittedRef.current = true;
        submitAnswer(num);
        setSubmitted(true);
      }
    }
  }, [msLeft, alreadySubmitted, draft, submitAnswer]);

  useEffect(() => { autoSubmittedRef.current = false; }, [room.roundNumber]);

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || draft.trim() === "" || draft.trim() === "-") return;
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
      </div>

      <div className="submit-tally">
        {submittedCount}/{tallyGroup.length} answered
      </div>

      {!connected && (
        <div className="reconnect-overlay" role="alert">
          <div className="reconnect-overlay-inner">
            <span className="reconnect-spinner-lg" />
            <p>Reconnecting…</p>
          </div>
        </div>
      )}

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
              <li key={p.id} className={`answer-status-row${p.submitted ? " done" : ""}${p.disconnected ? " disconnected" : ""}`}>
                <span>{p.submitted ? "✓" : p.disconnected ? "↻" : "⏳"}</span>
                <span>{p.emoji || ""} {p.name}{p.id === selfId ? " (you)" : ""}{p.disconnected ? " · away" : ""}</span>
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
              step="any"
              autoFocus
            />
          </label>
          {draft.trim() !== "" && draft.trim() !== "-" && !isFinite(Number(draft)) && (
            <p className="input-error-hint" role="alert">Please enter a valid number</p>
          )}
          {msLeft === 0 && !alreadySubmitted && (
            <p className="timeout-message" role="alert">⏰ Time's up — no answer recorded</p>
          )}
          <button
            type="submit"
            className="btn-primary btn-large"
            disabled={msLeft === 0 || draft.trim() === "" || draft.trim() === "-" || !isFinite(Number(draft))}
          >
            Lock in answer →
          </button>
        </form>
      )}
    </div>
  );
}
