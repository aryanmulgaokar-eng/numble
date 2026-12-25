import { useEffect, useRef, useState } from "react";
import { useGame } from "../GameContext";
import { Lives, RegenBar } from "../components/Lives";
import PointsBadge from "../components/PointsBadge";
import MyScoreBanner from "../components/MyScoreBanner";
import { getTier } from "../scoreTiers";
import { playPtsForScore, playPointsZap } from "../sounds";
import useAutoAdvance from "../hooks/useAutoAdvance";
import NumberLine from "../components/NumberLine";

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
}

function pctOffLabel(guess, answer) {
  if (answer === 0 || !isFinite(answer)) return null;
  const raw = Math.abs(guess - answer) / Math.abs(answer) * 100;
  if (raw === 0) return null;
  if (raw < 0.5) return "< 1% off";
  return `${Math.min(999, Math.round(raw))}% off`;
}

export default function ReactionRevealScreen() {
  const { room, selfId, nextRound } = useGame();
  const isHost = selfId === room.hostId;
  const [revealed, setRevealed] = useState(false);
  const revealedRef = useRef(false);

  const { question, unit } = room.currentQuestion ?? {};
  const answer = room.correctAnswer;

  const sorted = [...room.players]
    .filter(p => !(room.eliminated || []).includes(p.id) || room.answers[p.id] != null)
    .sort((a, b) => {
      const sa = room.roundScores?.[a.id] ?? 0;
      const sb = room.roundScores?.[b.id] ?? 0;
      return sb - sa;
    });

  const isLastRound = room.roundNumber >= room.totalRounds;
  const autoSecs = useAutoAdvance(isHost && revealed, nextRound, 15);
  const wasZapped = (room.zappedPlayers || []).includes(selfId);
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
      setTimeout(() => {
        if (wasZapped) playPointsZap();
        else playPtsForScore(myPts);
      }, 350);
    }
  }, [revealed, myPts, wasZapped]);
  const maxLives = room.settings?.startLives ?? 3;
  const threshold = room.settings?.regenThreshold ?? 150;

  const tier = getTier(myPts, wasZapped);

  return (
    <div className="screen reveal-screen reaction-reveal-screen" style={{ background: `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 60%)` }}>
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
        <span className="mode-badge">⚡ Chain Reaction</span>
      </div>

      <MyScoreBanner pts={myPts} zapped={wasZapped} />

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
          const guess = room.answers?.[p.id];
          const pts = room.roundScores?.[p.id] ?? 0;
          const isZapped = (room.zappedPlayers || []).includes(p.id);
          const isSelf = p.id === selfId;
          const lives = room.lives?.[p.id] ?? maxLives;
          const regenned = (room.regenPlayers || []).includes(p.id);
          const progress = room.regenProgress?.[p.id] ?? 0;
          const pctBar = answer ? Math.max(0, Math.round(100 * (1 - Math.abs((guess ?? 0) - answer) / Math.abs(answer)))) : 0;

          return (
            <div
              key={p.id}
              className={`result-row${isSelf ? " result-self" : ""}${revealed ? " revealed" : ""}${isZapped ? " zapped-row" : ""}`}
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="result-rank">#{i + 1}</div>
              <div className="result-body">
                <div className="result-top">
                  <span className="result-name">
                    {p.emoji && <span style={{ marginRight: "4px" }}>{p.emoji}</span>}
                    {p.name}{isSelf ? " (you)" : ""}
                    {isZapped && <span className="zap-tag"> ⚡</span>}
                  </span>
                  <PointsBadge pts={pts} revealed={revealed} delay={i * 80} />
                </div>
                <div className="result-guess-row">
                  <span className="result-guess">
                    {guess != null ? `${formatNum(guess)}${unit ? ` ${unit}` : ""}` : "No answer"}
                  </span>
                  {guess != null && answer && (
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
                    style={{ width: revealed ? `${pctBar}%` : "0%" }}
                  />
                </div>
                <div className="result-lives-row">
                  {regenned && <span className="regen-flash">💚 +1</span>}
                  <Lives count={lives} max={maxLives} />
                  <RegenBar progress={progress} threshold={threshold} />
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
