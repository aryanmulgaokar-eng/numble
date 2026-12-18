import { useEffect, useRef, useState } from "react";
import { useGame } from "../GameContext";
import { Lives, RegenBar } from "../components/Lives";
import PointsBadge from "../components/PointsBadge";
import MyScoreBanner from "../components/MyScoreBanner";
import { getTier } from "../scoreTiers";
import { playPtsForScore, playPointsZap } from "../sounds";
import useAutoAdvance from "../hooks/useAutoAdvance";

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  if (!isFinite(n)) return String(n);
  return new Intl.NumberFormat().format(n);
}

export default function ChainRevealScreen() {
  const { room, selfId, nextRound } = useGame();
  const isHost = selfId === room.hostId;
  const [revealed, setRevealed] = useState(false);
  const revealedRef = useRef(false);

  const { question, unit } = room.currentQuestion ?? {};
  const answer = room.correctAnswer;
  const prevAnswer = room.chainRevealPrevAnswer;
  const prevUnit = room.chainRevealPrevUnit;
  const isBaselineRound = prevAnswer === null || prevAnswer === undefined;
  const isChainHolder = room.chainHolder === selfId;
  const wasZapped = (room.zappedPlayers || []).includes(selfId);
  const showPersonalFeedback = !isBaselineRound || isChainHolder;
  const maxLives = room.settings?.startLives ?? 3;
  const threshold = room.settings?.regenThreshold ?? 150;

  const sorted = [...room.players]
    .filter(p => !(room.eliminated || []).includes(p.id) || (room.roundScores?.[p.id] ?? 0) > 0)
    .sort((a, b) => {
      const sa = room.roundScores?.[a.id] ?? 0;
      const sb = room.roundScores?.[b.id] ?? 0;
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
      setTimeout(() => {
        if (wasZapped) playPointsZap();
        else playPtsForScore(myPts);
      }, 350);
    }
  }, [revealed, myPts, wasZapped]);

  const isLastRound = room.roundNumber >= room.totalRounds;
  const autoSecs = useAutoAdvance(isHost && revealed, nextRound, 15);

  const tier = getTier(myPts, wasZapped);

  return (
    <div className="screen reveal-screen chain-reveal-screen" style={{ background: `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 60%)` }}>
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
        <span className="mode-badge">🔗 Cosmic Chain</span>
      </div>

      {showPersonalFeedback && <MyScoreBanner pts={myPts} zapped={wasZapped} />}

      <div className="answer-reveal-card">
        <p className="reveal-question">{question}</p>
        <div className="correct-answer">
          <span className="correct-label">Correct answer</span>
          <span className="correct-value">
            {formatNum(answer)}{unit ? ` ${unit}` : ""}
          </span>
        </div>
        {isBaselineRound ? (
          <div className="chain-direction">
            <span className="direction-baseline">📍 Baseline round — predictions start next round</span>
          </div>
        ) : (
          <div className="chain-direction">
            {answer > prevAnswer
              ? <span className="direction-higher">⬆️ Higher than last ({formatNum(prevAnswer)}{prevUnit ? ` ${prevUnit}` : ""})</span>
              : answer < prevAnswer
              ? <span className="direction-lower">⬇️ Lower than last ({formatNum(prevAnswer)}{prevUnit ? ` ${prevUnit}` : ""})</span>
              : <span className="direction-equal">➡️ Same as last ({formatNum(prevAnswer)}{prevUnit ? ` ${prevUnit}` : ""}) — Lower wins</span>
            }
          </div>
        )}
      </div>

      {!isBaselineRound && wasZapped && (
        <div className="zap-banner">
          ⚡ Wrong prediction — you lost a life!
        </div>
      )}

      <div className="results-list">
        {sorted.map((p, i) => {
          const guess = room.answers?.[p.id];
          const pts = room.roundScores?.[p.id] ?? 0;
          const isZapped = (room.zappedPlayers || []).includes(p.id);
          const isHolder = p.id === room.chainHolder;
          const hl = room.chainHLChoices?.[p.id];
          const isSelf = p.id === selfId;
          const lives = room.lives?.[p.id] ?? maxLives;
          const regenned = (room.regenPlayers || []).includes(p.id);
          const progress = room.regenProgress?.[p.id] ?? 0;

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
                    {isHolder && <span className="holder-tag"> 🔗</span>}
                    {isZapped && <span className="zap-tag"> ⚡</span>}
                  </span>
                  <PointsBadge pts={pts} revealed={revealed} delay={i * 80} />
                </div>
                <div className="result-guess-row">
                  {isHolder && guess != null && (
                    <span className="result-guess">
                      {formatNum(guess)}{unit ? ` ${unit}` : ""}
                    </span>
                  )}
                  {hl && (
                    <span className={`hl-result-tag${isZapped ? " wrong" : " correct"}`}>
                      {hl === "H" ? "⬆️ Higher" : "⬇️ Lower"} {isZapped ? "✗" : "✓"}
                    </span>
                  )}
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
