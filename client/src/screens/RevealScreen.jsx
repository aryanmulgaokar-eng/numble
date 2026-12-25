import { useEffect, useRef, useState } from "react";
import { useGame } from "../GameContext";
import PointsBadge from "../components/PointsBadge";
import MyScoreBanner from "../components/MyScoreBanner";
import { getTier } from "../scoreTiers";
import { playPtsForScore } from "../sounds";
import useAutoAdvance from "../hooks/useAutoAdvance";
import NumberLine from "../components/NumberLine";

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
}

function calcScore(guess, answer) {
  if (guess === null || !isFinite(guess) || answer === 0) return 0;
  const pctOff = Math.abs(guess - answer) / Math.abs(answer);
  return Math.max(0, Math.round(100 * (1 - pctOff)));
}

function proximityPct(guess, answer) {
  if (guess === null) return 0;
  return calcScore(guess, answer);
}

function pctOffLabel(guess, answer) {
  if (answer === 0 || !isFinite(answer)) return null;
  const raw = Math.abs(guess - answer) / Math.abs(answer) * 100;
  if (raw === 0) return null; // exact — handled separately
  if (raw < 0.5) return "< 1% off";
  return `${Math.min(999, Math.round(raw))}% off`;
}

export default function RevealScreen() {
  const { room, selfId, nextRound } = useGame();
  const isHost = selfId === room.hostId;
  const [revealed, setRevealed] = useState(false);
  const revealedRef = useRef(false);

  const { question, unit } = room.currentQuestion ?? {};
  const answer = room.correctAnswer;

  // Sort players: submitted first (by score desc), then no-answer
  const sorted = [...room.players].sort((a, b) => {
    const sa = room.roundScores[a.id] ?? 0;
    const sb = room.roundScores[b.id] ?? 0;
    return sb - sa;
  });

  const myPts = room.roundScores?.[selfId] ?? 0;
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
      setTimeout(() => playPtsForScore(myPts), 350);
    }
  }, [revealed, myPts]);

  const isLastRound = room.roundNumber >= room.totalRounds;
  const autoSecs = useAutoAdvance(isHost && revealed, nextRound, 15);
  const tier = getTier(myPts);

  return (
    <div className="screen reveal-screen" style={{ background: `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 60%)` }}>
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
      </div>

      <MyScoreBanner pts={myPts} />

      <div className="answer-reveal-card">
        <p className="reveal-question">{question}</p>
        <div className="correct-answer">
          <span className="correct-label">Correct answer</span>
          <span className="correct-value">
            {formatNum(answer)}{unit ? ` ${unit}` : ""}
          </span>
        </div>
      </div>

      <NumberLine
        answer={answer}
        answers={room.answers}
        players={room.players}
        selfId={selfId}
        unit={unit}
        revealed={revealed}
      />

      <div className="results-list">
        {sorted.map((p, i) => {
          const guess = room.answers[p.id];
          const pts = room.roundScores[p.id] ?? 0;
          const bar = proximityPct(guess, answer);
          const isSelf = p.id === selfId;

          return (
            <div
              key={p.id}
              className={`result-row${isSelf ? " result-self" : ""}${revealed ? " revealed" : ""}`}
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="result-rank">#{i + 1}</div>
              <div className="result-body">
                <div className="result-top">
                  <span className="result-name">
                    {p.emoji && <span style={{ marginRight: "4px" }}>{p.emoji}</span>}
                    {p.name}{isSelf ? " (you)" : ""}
                  </span>
                  <PointsBadge pts={pts} revealed={revealed} delay={i * 80} />
                </div>
                <div className="result-guess-row">
                  <span className="result-guess">
                    {guess !== null ? `${formatNum(guess)}${unit ? ` ${unit}` : ""}` : "No answer"}
                  </span>
                  {guess !== null && (
                    <span className="result-pct-off">
                      {guess === answer
                        ? "Exact! 🎯"
                        : pts >= 90
                        ? `So close! 🔥${pctOffLabel(guess, answer) ? ` · ${pctOffLabel(guess, answer)}` : ""}`
                        : pts >= 50
                        ? `Not bad 👍${pctOffLabel(guess, answer) ? ` · ${pctOffLabel(guess, answer)}` : ""}`
                        : pts > 0
                        ? `Way off 😬${pctOffLabel(guess, answer) ? ` · ${pctOffLabel(guess, answer)}` : ""}`
                        : "No points 💀"}
                    </span>
                  )}
                </div>
                <div className="result-bar-track">
                  <div
                    className={`result-bar-fill${pts === 100 ? " exact" : ""}`}
                    style={{ width: revealed ? `${bar}%` : "0%" }}
                  />
                </div>
              </div>
              <div className="result-total">
                <span className="result-total-label">Total</span>
                <span className="result-total-score">{p.score}</span>
              </div>
            </div>
          );
        })}
      </div>

      {isHost ? (
        <>
          <button type="button" className="btn-primary btn-large" onClick={nextRound}>
            {isLastRound ? "See final scores →" : "Next round →"}
          </button>
          {autoSecs > 0 && <p className="auto-advance-hint">Auto-advancing in {autoSecs}s</p>}
        </>
      ) : (
        <p className="waiting-hint">Waiting for host to continue…</p>
      )}
    </div>
  );
}
