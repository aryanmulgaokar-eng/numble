import { useState, useEffect, useRef } from "react";
import { useGame } from "../GameContext";
import { Lives } from "../components/Lives";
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

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
}

export default function ChainScreen() {
  const { room, selfId, submitChainAnswer, submitChainHL } = useGame();
  const [draft, setDraft] = useState("");
  const [hlChoice, setHlChoice] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const inputRef = useRef(null);
  const msLeft = useCountdown(room.phaseDeadline);
  const secsLeft = Math.ceil(msLeft / 1000);
  const pct = room.phaseDeadline && room.phaseDuration ? Math.min(1, msLeft / room.phaseDuration) : 1;

  const isChainHolder = room.isChainHolder;
  const isSpectator = room.isSpectator;
  const chainHolderPlayer = room.players.find(p => p.id === room.chainHolder);
  const myPlayer = room.players.find(p => p.id === selfId);
  const alreadySubmitted = myPlayer?.submitted || submitted;
  const isEliminated = (room.eliminated || []).includes(selfId);
  const hasPrevious = room.chainPreviousAnswer !== null && room.chainPreviousAnswer !== undefined;
  const maxLives = room.settings?.startLives ?? 3;
  const myLives = room.lives?.[selfId] ?? maxLives;

  useEffect(() => {
    setDraft("");
    setHlChoice(null);
    setSubmitted(false);
  }, [room.roundNumber]);

  useEffect(() => {
    if (isChainHolder && hlChoice && inputRef.current) {
      inputRef.current.focus();
    }
  }, [hlChoice, isChainHolder]);

  const prevSecsRef = useRef(null);
  useEffect(() => {
    if (!alreadySubmitted && secsLeft <= 5 && secsLeft > 0 && secsLeft !== prevSecsRef.current) {
      prevSecsRef.current = secsLeft;
      playUrgent();
    }
  }, [secsLeft, alreadySubmitted]);

  function handleHLSelect(hl) {
    if (alreadySubmitted) return;
    setHlChoice(hl);

    // Non-holders submit immediately on H/L pick
    if (!isChainHolder) {
      submitChainHL(hl);
      setSubmitted(true);
    }
  }

  function handleHolderSubmit(e) {
    e.preventDefault();
    if (!isChainHolder) return;
    if (hasPrevious && !hlChoice) return;
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || num < 0 || draft.trim() === "") return;
    submitChainAnswer(num, hlChoice);
    setSubmitted(true);
  }

  const { question, unit, hint } = room.currentQuestion ?? {};

  return (
    <div className="screen chain-screen">
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
        <span className={`timer-badge${secsLeft <= 5 ? " urgent" : ""}`}>
          {secsLeft}s
        </span>
      </div>

      <div className="timer-bar-track">
        <div
          className={`timer-bar-fill chain-bar${secsLeft <= 5 ? " urgent" : ""}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>

      <div className="chain-holder-card">
        <div className="chain-holder-label">🔗 CHAIN HOLDER</div>
        <div className="chain-holder-name">
          {chainHolderPlayer?.emoji && <span>{chainHolderPlayer.emoji} </span>}
          {chainHolderPlayer?.name ?? "?"}
          {isChainHolder && <span className="you-tag"> (you!)</span>}
        </div>
        {chainHolderPlayer && (
          <Lives count={room.lives?.[chainHolderPlayer.id] ?? maxLives} max={maxLives} />
        )}
      </div>

      {hasPrevious && (
        <div className="chain-reference">
          <span className="chain-ref-label">Last answer was</span>
          <span className="chain-ref-value">{formatNum(room.chainPreviousAnswer)}{room.chainPreviousUnit ? ` ${room.chainPreviousUnit}` : ""}</span>
        </div>
      )}

      <div className="question-card">
        <p className="question-text">{question}</p>
        {unit && <p className="unit-hint">Answer in: <strong>{unit}</strong></p>}
      </div>

      {isSpectator ? (
        <div className="eliminated-watch">
          <span className="eliminated-icon">👁</span>
          <p>You're watching — no predictions for spectators</p>
        </div>
      ) : isEliminated ? (
        <div className="eliminated-watch">
          <span className="eliminated-icon">💀</span>
          <p>You were eliminated — watching</p>
        </div>
      ) : !hasPrevious && !isChainHolder ? (
        <div className="watching-state">
          <p className="watching-hint">⏳ Waiting for {chainHolderPlayer?.name} to answer…</p>
          <p className="watching-sub">First round — no prediction yet. Predictions start next round!</p>
        </div>
      ) : alreadySubmitted ? (
        <div className="submitted-state">
          <div className="submitted-icon">✓</div>
          <p className="submitted-label">
            {isChainHolder ? "Answer locked in!" : `Prediction locked: ${hlChoice === "H" ? "⬆️ HIGHER" : "⬇️ LOWER"}`}
          </p>
          <p className="submitted-sub">Waiting for others…</p>
          <ul className="answer-status-list">
            {room.players
              .filter(p => !(room.eliminated || []).includes(p.id))
              .map(p => (
                <li key={p.id} className={`answer-status-row${p.submitted ? " done" : ""}`}>
                  <span>{p.submitted ? "✓" : "⏳"}</span>
                  <span>{p.emoji || ""} {p.name}{p.id === selfId ? " (you)" : ""}</span>
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <>
          {hasPrevious && (
            <div className="hl-section">
              <p className="hl-label">
                {isChainHolder
                  ? "Will the answer be higher or lower than the last one?"
                  : "Predict: will the answer be higher or lower?"}
              </p>
              <div className="hl-buttons">
                <button
                  type="button"
                  className={`hl-btn hl-high${hlChoice === "H" ? " selected" : ""}`}
                  onClick={() => handleHLSelect("H")}
                >
                  ⬆️ HIGHER
                </button>
                <button
                  type="button"
                  className={`hl-btn hl-low${hlChoice === "L" ? " selected" : ""}`}
                  onClick={() => handleHLSelect("L")}
                >
                  ⬇️ LOWER
                </button>
              </div>
            </div>
          )}

          {isChainHolder && (
            <form onSubmit={handleHolderSubmit} className="answer-form">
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
                />
              </label>
              <button
                type="submit"
                className="btn-primary btn-large btn-chain"
                disabled={
                  draft.trim() === "" ||
                  !isFinite(Number(draft)) ||
                  (hasPrevious && !hlChoice)
                }
              >
                🔗 Lock in answer →
              </button>
            </form>
          )}

          {!isChainHolder && !hasPrevious && (
            <div className="watching-state">
              <p className="watching-hint">⏳ Waiting for {chainHolderPlayer?.name} to answer…</p>
              <p className="watching-sub">First round — no prediction yet. Predictions start next round!</p>
            </div>
          )}
        </>
      )}

      <div className="my-lives-bar">
        <span className="my-lives-label">Your lives:</span>
        <Lives count={myLives} max={maxLives} />
      </div>
    </div>
  );
}
