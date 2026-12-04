import { useEffect, useRef, useState } from "react";
import { useGame } from "../GameContext";
import { Lives, RegenBar } from "../components/Lives";
import MyScoreBanner from "../components/MyScoreBanner";
import { getTier } from "../scoreTiers";
import { playPtsForScore, playPointsZap } from "../sounds";
import useAutoAdvance from "../hooks/useAutoAdvance";

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
}

export default function BombRevealScreen() {
  const { room, selfId, nextRound } = useGame();
  const isHost = selfId === room.hostId;
  const [revealed, setRevealed] = useState(false);
  const revealedRef = useRef(false);

  const { question, unit } = room.currentQuestion ?? {};
  const answer = room.correctAnswer;
  const maxLives = room.settings?.startLives ?? 3;
  const threshold = room.settings?.regenThreshold ?? 150;

  const myPts = room.roundScores?.[selfId] ?? 0;
  const iSurvived = room.bombSurvived?.[selfId];
  const soundFiredRef = useRef(false);

  useEffect(() => {
    if (!revealedRef.current) {
      revealedRef.current = true;
      setTimeout(() => setRevealed(true), 150);
    }
  }, []);

  useEffect(() => {
    if (revealed && !soundFiredRef.current) {
      soundFiredRef.current = true;
      setTimeout(() => {
        if (!iSurvived) playPointsZap();
        else playPtsForScore(myPts);
      }, 350);
    }
  }, [revealed, iSurvived, myPts]);

  const autoSecs = useAutoAdvance(isHost && revealed, nextRound, 15);
  const tier = getTier(myPts, !iSurvived);

  // Sort: survivors first (by score desc), then non-survivors
  const active = room.players.filter(p => !(room.eliminated || []).includes(p.id) || room.roundScores?.[p.id]);
  const sorted = [...room.players].sort((a, b) => {
    const aSurv = room.bombSurvived?.[a.id] ? 1 : 0;
    const bSurv = room.bombSurvived?.[b.id] ? 1 : 0;
    if (aSurv !== bSurv) return bSurv - aSurv;
    return (room.roundScores?.[b.id] ?? 0) - (room.roundScores?.[a.id] ?? 0);
  });

  return (
    <div className="screen bomb-reveal-screen" style={{ background: `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 60%)` }}>
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber}</span>
      </div>

      <MyScoreBanner pts={myPts} zapped={!iSurvived} />

      <div className="answer-reveal-card">
        <p className="reveal-question">{question}</p>
        <div className="correct-answer">
          <span className="correct-label">Correct answer</span>
          <span className="correct-value">
            {formatNum(answer)}{unit ? ` ${unit}` : ""}
          </span>
        </div>
      </div>

      <div className="puffer-results-list">
        {sorted.map((p, i) => {
          const survived = room.bombSurvived?.[p.id];
          const pts = room.roundScores?.[p.id] ?? 0;
          const guess = room.answers?.[p.id];
          const isSelf = p.id === selfId;
          const isElim = (room.eliminated || []).includes(p.id);

          return (
            <div
              key={p.id}
              className={`puffer-result-row${isSelf ? " result-self" : ""}${revealed ? " revealed" : ""}`}
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <div className="prr-status">
                {survived ? <span className="prr-safe">✓</span> : <span className="prr-fail">✗</span>}
              </div>
              <div className="prr-body">
                <span className="prr-name">
                  {p.emoji} {p.name}{isSelf ? " (you)" : ""}{isElim ? " 💀" : ""}
                </span>
                <span className="prr-detail">
                  {guess !== null && guess !== undefined
                    ? `${formatNum(guess)}${unit ? ` ${unit}` : ""} · ${pts} pts`
                    : "No answer"}
                </span>
              </div>
              <div className="prr-lives">
                <Lives count={room.lives?.[p.id] ?? maxLives} max={maxLives} />
              </div>
            </div>
          );
        })}
      </div>

      {threshold > 0 && (
        <div className="regen-section">
          {room.players.map(p => {
            const progress = room.regenProgress?.[p.id] ?? 0;
            const regenned = (room.regenPlayers || []).includes(p.id);
            return (
              <div key={p.id} className="regen-row">
                <span className="regen-name">{p.emoji} {p.name}{regenned ? " 💚 +1" : ""}</span>
                <RegenBar progress={progress} threshold={threshold} />
              </div>
            );
          })}
        </div>
      )}

      {isHost ? (
        <>
          <button type="button" className="btn-primary btn-large" onClick={nextRound}>
            Next round →
          </button>
          {autoSecs > 0 && <p className="auto-advance-hint">Auto-advancing in {autoSecs}s</p>}
        </>
      ) : (
        <p className="waiting-hint">Waiting for host to continue…</p>
      )}
    </div>
  );
}
