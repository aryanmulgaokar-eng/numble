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

function Lives({ count }) {
  return (
    <span className="lives-display">
      {Array.from({ length: 3 }).map((_, i) => (
        <span key={i} className={i < count ? "life-full" : "life-empty"}>
          {i < count ? "❤️" : "🖤"}
        </span>
      ))}
    </span>
  );
}

export default function BombScreen() {
  const { room, selfId, submitAnswer } = useGame();
  const [draft, setDraft] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const inputRef = useRef(null);
  const msLeft = useCountdown(room.phaseDeadline);
  const secsLeft = Math.ceil(msLeft / 1000);
  const pct = room.phaseDeadline ? Math.min(1, msLeft / 15000) : 1;

  const isBombHolder = room.isBombHolder;
  const bombHolderPlayer = room.players.find(p => p.id === room.bombHolder);
  const myPlayer = room.players.find(p => p.id === selfId);
  const alreadySubmitted = myPlayer?.submitted || submitted;

  useEffect(() => {
    setDraft("");
    setSubmitted(false);
    if (isBombHolder && inputRef.current) inputRef.current.focus();
  }, [room.roundNumber, isBombHolder]);

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || num < 0 || draft.trim() === "") return;
    submitAnswer(num);
    setSubmitted(true);
  }

  const { question, unit, hint } = room.currentQuestion ?? {};
  const myLives = room.lives?.[selfId] ?? 3;
  const isEliminated = (room.eliminated || []).includes(selfId);

  return (
    <div className="screen bomb-screen">
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
        <span className={`timer-badge${secsLeft <= 5 ? " urgent" : ""}`}>
          {secsLeft}s
        </span>
      </div>

      <div className="timer-bar-track">
        <div
          className={`timer-bar-fill bomb-bar${secsLeft <= 5 ? " urgent" : ""}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>

      <div className="bomb-holder-card">
        <div className="bomb-holder-label">💣 BOMB HOLDER</div>
        <div className="bomb-holder-name">
          {bombHolderPlayer?.emoji && <span>{bombHolderPlayer.emoji} </span>}
          {bombHolderPlayer?.name ?? "?"}
          {isBombHolder && <span className="you-tag"> (you!)</span>}
        </div>
        {bombHolderPlayer && (
          <Lives count={room.lives?.[bombHolderPlayer.id] ?? 3} />
        )}
      </div>

      <div className="question-card">
        <p className="question-text">{question}</p>
        {unit && <p className="unit-hint">Answer in: <strong>{unit}</strong></p>}
        {hint && <p className="magnitude-hint">💡 {hint}</p>}
      </div>

      {!isEliminated && (
        <div className="submit-tally">
          {isBombHolder ? "Your turn to answer!" : "Bomb holder is answering…"}
        </div>
      )}

      {isEliminated ? (
        <div className="eliminated-watch">
          <span className="eliminated-icon">💀</span>
          <p>You were eliminated — watching the chaos</p>
        </div>
      ) : isBombHolder ? (
        alreadySubmitted ? (
          <div className="submitted-state">
            <div className="submitted-icon">✓</div>
            <p className="submitted-label">Answer locked in!</p>
            <p className="submitted-sub">Waiting for reveal…</p>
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
              className="btn-primary btn-large btn-bomb"
              disabled={draft.trim() === "" || !isFinite(Number(draft))}
            >
              💣 Lock in answer →
            </button>
          </form>
        )
      ) : (
        <div className="watching-state">
          <p className="watching-hint">⏳ Waiting for {bombHolderPlayer?.name} to answer…</p>
          <div className="lives-overview">
            {room.players.filter(p => !(room.eliminated || []).includes(p.id)).map(p => (
              <div key={p.id} className="lives-row">
                <span className="lives-name">{p.emoji} {p.name}{p.id === selfId ? " (you)" : ""}</span>
                <Lives count={room.lives?.[p.id] ?? 3} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="my-lives-bar">
        <span className="my-lives-label">Your lives:</span>
        <Lives count={myLives} />
      </div>
    </div>
  );
}
