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
  const exploded = room.bombExploded;
  const holderPlayer = room.players.find(p => p.id === room.bombHolder);
  const maxLives = room.settings?.startLives ?? 3;
  const threshold = room.settings?.regenThreshold ?? 150;
  const holderScore = room.roundScores?.[room.bombHolder] ?? 0;
  const holderGuess = room.answers?.[room.bombHolder];

  const iAmHolder = room.bombHolder === selfId;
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
        if (exploded) playPointsZap();
        else if (iAmHolder) playPtsForScore(holderScore);
      }, 350);
    }
  }, [revealed, exploded, iAmHolder, holderScore]);

  const isLastRound = room.roundNumber >= room.totalRounds;
  const autoSecs = useAutoAdvance(isHost && revealed, nextRound, 15);
  const myPts = iAmHolder ? holderScore : 0;
  const tier = getTier(myPts, exploded && iAmHolder);

  return (
    <div className="screen bomb-reveal-screen" style={{ background: `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 60%)` }}>
      <div className="q-header">
        <span className="round-badge">Round {room.roundNumber} of {room.totalRounds}</span>
      </div>

      <MyScoreBanner pts={iAmHolder ? holderScore : 0} zapped={exploded && iAmHolder} />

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
          const lives = room.lives?.[p.id] ?? maxLives;
          const elim = (room.eliminated || []).includes(p.id);
          const regenned = (room.regenPlayers || []).includes(p.id);
          const progress = room.regenProgress?.[p.id] ?? 0;
          return (
            <div key={p.id} className={`lives-row${elim ? " eliminated-row" : ""}`}>
              <div className="lives-row-main">
                <span className="lives-name">
                  {p.emoji} {p.name}{p.id === selfId ? " (you)" : ""}
                  {elim && " 💀"}
                </span>
                <div className="lives-right">
                  {regenned && <span className="regen-flash">💚 +1</span>}
                  <Lives count={lives} max={maxLives} />
                </div>
              </div>
              <RegenBar progress={progress} threshold={threshold} />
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
