import { useState, useEffect, useRef } from "react";
import { useGame } from "../GameContext";
import { Lives } from "../components/Lives";
import { getTier } from "../scoreTiers";
import { socket } from "../socket";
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

function RegenBar({ segments, regenThreshold }) {
  if (!regenThreshold || !segments?.length) {
    return (
      <div className="pfc-regen-bar-track">
        <div className="pfc-regen-bar-fill" style={{ width: "0%", background: "transparent" }} />
      </div>
    );
  }
  let used = 0;
  return (
    <div className="pfc-regen-bar-track">
      {segments.map((score, idx) => {
        const pct = Math.min(score, regenThreshold - used) / regenThreshold * 100;
        used += score;
        const color = getTier(score).color;
        return (
          <div
            key={idx}
            className="pfc-regen-bar-fill pfc-regen-bar-segment"
            style={{ width: `${pct}%`, background: color }}
          />
        );
      })}
    </div>
  );
}

function PufferCircle({ players, selfId, lives, maxLives, eliminated, bombHolder, bombTyping, bombDrafts, secsLeft, regenSegments, regenThreshold }) {
  const n = players.length;
  const R = n <= 2 ? 80 : n <= 3 ? 90 : n <= 4 ? 98 : n <= 5 ? 110 : n <= 6 ? 118 : 124;
  const starClass = secsLeft <= 3 ? "star-critical" : secsLeft <= 5 ? "star-warning" : "";
  const showRegen = regenThreshold > 0;

  return (
    <div className="puffer-arena">
      <div className={`puffer-center-label${starClass ? ` ${starClass}` : ""}`}>⭐</div>
      {players.map((p, i) => {
        const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
        const x = Math.cos(angle) * R;
        const y = Math.sin(angle) * R;
        const isSelf = p.id === selfId;
        const isElim = eliminated.includes(p.id);
        const isHolder = p.id === bombHolder;
        const isTyping = isHolder && (bombTyping || []).includes(p.id);
        const draftText = bombDrafts?.[p.id] ?? "";
        const isDisconnected = !!p.disconnected;
        const livesCount = lives?.[p.id] ?? maxLives;

        return (
          <div
            key={p.id}
            className={`pfc-card${isSelf ? " pfc-self" : ""}${isElim ? " pfc-elim" : ""}${isHolder ? " pfc-holder" : ""}${isDisconnected ? " pfc-disconnected" : ""}`}
            style={{ transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
          >
            <div className="pfc-emoji-row">
              <span className="pfc-emoji">{p.emoji}</span>
              {isTyping && <span className="pfc-status-badge pfc-typing">{draftText || "···"}</span>}
              {isElim && <span className="pfc-status-badge pfc-dead">💀</span>}
            </div>
            <div className="pfc-name">{isSelf ? `${p.name} ★` : p.name}</div>
            {isDisconnected && !isElim && <div className="pfc-disconnected-badge">↻ away</div>}
            {!isElim && <Lives count={livesCount} max={maxLives} />}
            {showRegen && !isElim && (
              <RegenBar segments={regenSegments?.[p.id] ?? []} regenThreshold={regenThreshold} />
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
  const [feedback, setFeedback] = useState(null);
  const inputRef = useRef(null);
  const msLeft = useCountdown(room.phaseDeadline);
  const secsLeft = Math.ceil(msLeft / 1000);
  const pct = room.phaseDeadline && room.phaseDuration
    ? Math.min(1, msLeft / room.phaseDuration) : 1;

  const maxLives = room.settings?.startLives ?? 3;
  const isEliminated = (room.eliminated || []).includes(selfId);
  const isBombHolder = room.isBombHolder;
  const holderPlayer = room.players.find(p => p.id === room.bombHolder);
  const { question, unit } = room.currentQuestion ?? {};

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

  useEffect(() => {
    setDraft("");
    setFeedback(null);
    if (isBombHolder && inputRef.current) inputRef.current.focus();
  }, [room.roundNumber]);

  // Urgency ticks in final 3 seconds
  const prevSecsRef = useRef(null);
  useEffect(() => {
    if (secsLeft <= 3 && secsLeft > 0 && secsLeft !== prevSecsRef.current) {
      prevSecsRef.current = secsLeft;
      playUrgent();
    }
  }, [secsLeft]);

  function handleTyping(val) {
    setDraft(val);
    if (feedback && !feedback.survived) setFeedback(null);
    signalBombTyping(val);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || num < 0 || draft.trim() === "") return;
    submitAnswer(num);
    setDraft("");
  }

  return (
    <div className="screen bomb-screen">
      <div className="q-header">
        <span className="round-badge">Turn {room.roundNumber}</span>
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
        bombHolder={room.bombHolder}
        bombTyping={room.bombTyping}
        bombDrafts={room.bombDrafts}
        secsLeft={secsLeft}
        regenSegments={room.regenSegments}
        regenThreshold={room.settings?.regenThreshold ?? 500}
      />

      <div className="question-card bomb-question-card">
        <div className="bomb-turn-label">
          {holderPlayer?.emoji} {holderPlayer?.name}'s turn
        </div>
        <p className="question-text">{question}</p>
        {unit && <p className="unit-hint">Answer in: <strong>{unit}</strong></p>}
      </div>

      {isEliminated ? (
        <div className="eliminated-watch">
          <span className="eliminated-icon">💀</span>
          <p>You were eliminated — watching the chaos</p>
        </div>
      ) : isBombHolder ? (
        <div className="puffer-input-area">
          {feedback && !feedback.survived && (
            <div className="puffer-feedback-bad">
              {feedback.score >= 15
                ? "So close! Try a bit higher or lower"
                : feedback.score > 0
                ? "Not close enough — try a different number"
                : "Way off! Try a completely different number"}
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
      ) : (
        <div className="watching-state">
          <p className="watching-hint">
            ⏳ Watching {holderPlayer?.name}'s turn…
          </p>
        </div>
      )}
    </div>
  );
}
