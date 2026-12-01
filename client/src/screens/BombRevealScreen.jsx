import { useEffect, useRef, useState } from "react";
import { useGame } from "../GameContext";

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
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

export default function BombRevealScreen() {
  const { room, selfId, nextRound } = useGame();
  const isHost = selfId === room.hostId;
  const [revealed, setRevealed] = useState(false);
  const revealedRef = useRef(false);

  const { question, unit } = room.currentQuestion ?? {};
  const answer = room.correctAnswer;
  const exploded = room.bombExploded;
  const holderPlayer = room.players.find(p => p.id === room.bombHolder);
  const holderScore = room.roundScores?.[room.bombHolder] ?? 0;
  const holderGuess = room.answers?.[room.bombHolder];

  useEffect(() => {
    if (!revealedRef.current) {
      revealedRef.current = true;
      setTimeout(() => setRevealed(true), 150);
    }
  }, []);

  const isLastRound = room.roundNumber >= room.totalRounds;

  return (
    <div className="screen bomb-reveal-screen">
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
      </div>

      <div className="answer-reveal-card">
        <p className="reveal-question">{question}</p>
        <div className="correct-answer">
          <span className="correct-label">Correct answer</span>
          <span className="correct-value">
            {formatNum(answer)}{unit ? ` ${unit}` : ""}
          </span>
        </div>
      </div>

      <div className={`bomb-status-card${exploded ? " exploded" : " safe"}`}>
        {exploded ? (
          <>
            <div className="bomb-status-icon">💥</div>
            <div className="bomb-status-text">BOOM!</div>
            <div className="bomb-status-sub">
              {holderPlayer?.emoji} {holderPlayer?.name} lost a life!
            </div>
          </>
        ) : (
          <>
            <div className="bomb-status-icon">🛡️</div>
            <div className="bomb-status-text">SAFE!</div>
            <div className="bomb-status-sub">Bomb passes to the next player…</div>
          </>
        )}
      </div>

      {holderPlayer && (
        <div className={`result-row${revealed ? " revealed" : ""}${holderPlayer.id === selfId ? " result-self" : ""}`}>
          <div className="result-body">
            <div className="result-top">
              <span className="result-name">
                💣 {holderPlayer.emoji} {holderPlayer.name}
                {holderPlayer.id === selfId ? " (you)" : ""}
              </span>
              <span className="result-pts">+{holderScore} pts</span>
            </div>
            <div className="result-guess-row">
              <span className="result-guess">
                {holderGuess !== null && holderGuess !== undefined
                  ? `Guessed: ${formatNum(holderGuess)}${unit ? ` ${unit}` : ""}`
                  : "No answer"}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="lives-overview">
        <h3 className="lives-title">Lives remaining</h3>
        {room.players.map(p => {
          const lives = room.lives?.[p.id] ?? 3;
          const elim = (room.eliminated || []).includes(p.id);
          return (
            <div key={p.id} className={`lives-row${elim ? " eliminated-row" : ""}`}>
              <span className="lives-name">
                {p.emoji} {p.name}{p.id === selfId ? " (you)" : ""}
                {elim && " 💀"}
              </span>
              <Lives count={lives} />
            </div>
          );
        })}
      </div>

      {isHost ? (
        <button type="button" className="btn-primary btn-large" onClick={nextRound}>
          {isLastRound ? "See final scores →" : "Next round →"}
        </button>
      ) : (
        <p className="waiting-hint">Waiting for host to continue…</p>
      )}
    </div>
  );
}
