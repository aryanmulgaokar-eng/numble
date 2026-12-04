import { useEffect, useRef } from "react";
import { useGame } from "../GameContext";
import { Lives } from "../components/Lives";
import { getTier } from "../scoreTiers";
import { playPtsForScore, playPointsZap } from "../sounds";

export default function BombRevealScreen() {
  const { room, selfId } = useGame();
  const result = room.lastTurnResult;
  const maxLives = room.settings?.startLives ?? 3;
  const soundFiredRef = useRef(false);

  const holderPlayer = result
    ? room.players.find(p => p.id === result.playerId) ?? null
    : null;

  const iWasHolder = result?.playerId === selfId;
  const myPts = iWasHolder ? (result?.pts ?? 0) : 0;
  const tier = getTier(myPts, iWasHolder && !result?.survived);

  useEffect(() => {
    if (soundFiredRef.current || !result) return;
    soundFiredRef.current = true;
    setTimeout(() => {
      if (iWasHolder) {
        if (result.survived) playPtsForScore(result.pts);
        else playPointsZap();
      }
    }, 200);
  }, [result, iWasHolder]);

  const msLeft = room.phaseDeadline ? Math.max(0, room.phaseDeadline - Date.now()) : 0;
  const pct = room.phaseDuration ? Math.min(1, msLeft / room.phaseDuration) : 0;

  return (
    <div
      className="screen bomb-reveal-screen bomb-transition-screen"
      style={{ background: `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 60%)` }}
    >
      {result ? (
        <div className={`bomb-turn-result ${result.survived ? "turn-safe" : "turn-fail"}`}>
          <div className="btr-icon">
            {result.survived ? "🛡️" : <span key={result.playerId} className="star-nova">⭐</span>}
          </div>
          <div className="btr-name">
            {holderPlayer?.emoji} {holderPlayer?.name ?? "?"}
          </div>
          <div className="btr-verdict" style={{ color: result.survived ? "#22d3a0" : "#ef4444" }}>
            {result.survived ? `SURVIVED! +${result.pts} pts` : "LOST A LIFE!"}
          </div>
        </div>
      ) : (
        <div className="bomb-turn-result">
          <div className="btr-icon">💣</div>
        </div>
      )}

      <div className="lives-overview">
        {room.players.map(p => {
          const lives = room.lives?.[p.id] ?? maxLives;
          const isElim = (room.eliminated || []).includes(p.id);
          const regenned = (room.regenPlayers || []).includes(p.id);
          return (
            <div key={p.id} className={`lives-row${isElim ? " eliminated-row" : ""}`}>
              <span className="lives-name">
                {p.emoji} {p.name}{p.id === selfId ? " (you)" : ""}
                {isElim ? " 💀" : ""}
                {regenned ? " 💚 +1" : ""}
              </span>
              <Lives count={lives} max={maxLives} />
            </div>
          );
        })}
      </div>

      <div className="bomb-transition-bar-track">
        <div className="bomb-transition-bar-fill" style={{ width: `${pct * 100}%` }} />
      </div>
      <p className="auto-advance-hint">Next turn starting…</p>
    </div>
  );
}
