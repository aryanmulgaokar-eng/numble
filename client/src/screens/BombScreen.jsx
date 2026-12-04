import { useState, useEffect, useRef } from "react";
import { useGame } from "../GameContext";
import { Lives } from "../components/Lives";
import { socket } from "../socket";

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

const ARENA = 270;

function PufferCircle({ players, selfId, lives, maxLives, eliminated, bombSurvived, bombTyping, question, unit }) {
  const n = players.length;
  const R = n <= 2 ? 80 : n <= 3 ? 90 : n <= 4 ? 98 : n <= 5 ? 110 : n <= 6 ? 118 : 124;

  return (
    <div className="puffer-arena">
      <div className="puffer-center-question">
        <span className="puffer-fish-small">🐡</span>
        <p className="puffer-center-text">{question}</p>
        {unit && <p className="puffer-center-unit">{unit}</p>}
      </div>
      {players.map((p, i) => {
        const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
        const x = Math.cos(angle) * R;
        const y = Math.sin(angle) * R;
        const isSelf = p.id === selfId;
        const isElim = eliminated.includes(p.id);
        const survived = bombSurvived?.[p.id];
        const isTyping = !survived && !isElim && (bombTyping || []).includes(p.id);
        const livesCount = lives?.[p.id] ?? maxLives;

        return (
          <div
            key={p.id}
            className={`pfc-card${isSelf ? " pfc-self" : ""}${isElim ? " pfc-elim" : ""}${survived ? " pfc-survived" : ""}`}
            style={{ transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
          >
            <div className="pfc-emoji-row">
              <span className="pfc-emoji">{p.emoji}</span>
              {survived && <span className="pfc-status-badge pfc-safe">✓</span>}
              {isTyping && <span className="pfc-status-badge pfc-typing">···</span>}
              {isElim && <span className="pfc-status-badge pfc-dead">💀</span>}
            </div>
            <div className="pfc-name">{isSelf ? `${p.name} ★` : p.name}</div>
            {!isElim && (
              <Lives count={livesCount} max={maxLives} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function BombScreen() {
  const { room, selfId, submitAnswer, signalBombTyping } = useGame();
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState(null); // { score, survived }
  const inputRef = useRef(null);
  const typingThrottle = useRef(false);
  const msLeft = useCountdown(room.phaseDeadline);
  const secsLeft = Math.ceil(msLeft / 1000);
  const pct = room.phaseDeadline && room.phaseDuration
    ? Math.min(1, msLeft / room.phaseDuration) : 1;

  const maxLives = room.settings?.startLives ?? 3;
  const isEliminated = (room.eliminated || []).includes(selfId);
  const iSurvived = room.bombSurvived?.[selfId];
  const { question, unit } = room.currentQuestion ?? {};

  // Listen for per-attempt feedback from server
  useEffect(() => {
    function onAttemptResult({ score, survived }) {
      setFeedback({ score, survived });
      if (!survived && inputRef.current) {
        setDraft("");
        inputRef.current.focus();
      }
    }
    socket.on("bomb_attempt_result", onAttemptResult);
    return () => socket.off("bomb_attempt_result", onAttemptResult);
  }, []);

  // Reset state on new round
  useEffect(() => {
    setDraft("");
    setFeedback(null);
    if (!isEliminated && !iSurvived && inputRef.current) {
      inputRef.current.focus();
    }
  }, [room.roundNumber]);

  function handleTyping(val) {
    setDraft(val);
    if (feedback?.score !== undefined && !feedback.survived) setFeedback(null);
    if (!typingThrottle.current) {
      typingThrottle.current = true;
      signalBombTyping();
      setTimeout(() => { typingThrottle.current = false; }, 2000);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || num < 0 || draft.trim() === "") return;
    submitAnswer(num);
    setDraft("");
  }

  const survivedCount = Object.values(room.bombSurvived || {}).filter(Boolean).length;
  const activeCount = room.activePlayerCount ?? 0;

  return (
    <div className="screen bomb-screen">
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber}</span>
        <span className="puffer-tally">{survivedCount}/{activeCount} safe</span>
        <span className={`timer-badge${secsLeft <= 5 ? " urgent" : ""}`}>{secsLeft}s</span>
      </div>

      <div className="timer-bar-track">
        <div
          className={`timer-bar-fill bomb-bar${secsLeft <= 5 ? " urgent" : ""}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>

      <PufferCircle
        players={room.players}
        selfId={selfId}
        lives={room.lives}
        maxLives={maxLives}
        eliminated={room.eliminated || []}
        bombSurvived={room.bombSurvived}
        bombTyping={room.bombTyping}
        question={question}
        unit={unit}
      />

      {isEliminated ? (
        <div className="eliminated-watch">
          <span className="eliminated-icon">💀</span>
          <p>You were eliminated — watching the chaos</p>
        </div>
      ) : iSurvived ? (
        <div className="puffer-safe-state">
          <div className="puffer-safe-icon">🛡️</div>
          <p className="puffer-safe-label">You're safe!</p>
          <p className="puffer-safe-pts">+{room.roundScores?.[selfId] ?? 0} pts</p>
        </div>
      ) : (
        <div className="puffer-input-area">
          {feedback && !feedback.survived && (
            <div className="puffer-feedback-bad">
              {feedback.score > 0
                ? `${feedback.score} pts — not close enough! Try a different number`
                : "Way off! Try a different number"}
            </div>
          )}
          <form onSubmit={handleSubmit} className="answer-form">
            <label className="field-label answer-field">
              Your answer {unit ? `(${unit})` : ""}
              <input
                ref={inputRef}
                type="number"
                inputMode="decimal"
                value={draft}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder="Enter a number…"
                min="0"
                step="any"
                autoFocus
              />
            </label>
            <button
              type="submit"
              className="btn-primary btn-large btn-bomb"
              disabled={draft.trim() === "" || !isFinite(Number(draft))}
            >
              💣 Submit →
            </button>
          </form>
          <p className="puffer-threshold-hint">Need ≥ 20 pts to survive</p>
        </div>
      )}
    </div>
  );
}
