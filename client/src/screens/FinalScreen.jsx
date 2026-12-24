import { useState, useEffect, useRef } from "react";
import { useGame } from "../GameContext";
import ConfettiCanvas from "../components/ConfettiCanvas";
import AdUnit from "../components/AdUnit";
import { AD_SLOTS } from "../adConfig";
import { playVictory, playSuccess } from "../sounds";

function ScoreCounter({ score, delay = 0 }) {
  const [val, setVal] = useState(0);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const t = setTimeout(() => {
      const start = Date.now();
      const dur = Math.min(900, 300 + score * 0.4);
      function frame() {
        const p = Math.min(1, (Date.now() - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(score * eased));
        if (p < 1) requestAnimationFrame(frame);
        else setVal(score);
      }
      requestAnimationFrame(frame);
    }, delay);
    return () => clearTimeout(t);
  }, [score, delay]);
  return <>{val}</>;
}

function getRankDisplay(sorted, idx) {
  const myScore = sorted[idx].score;
  const rank = sorted.filter(p => p.score > myScore).length + 1;
  return ["🥇", "🥈", "🥉"][rank - 1] || `#${rank}`;
}

export default function FinalScreen({ onHome }) {
  const { room, selfId, playAgain } = useGame();
  const isHost = selfId === room.hostId;
  const isSpectator = room.isSpectator;
  const [shareState, setShareState] = useState("idle");
  const [confetti, setConfetti] = useState(false);
  const soundFired = useRef(false);

  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const topScore = sorted[0]?.score ?? 0;
  const winners = topScore > 0 ? sorted.filter(p => p.score >= topScore) : [];
  const isTie = winners.length > 1;
  const iWon = !isSpectator && winners.some(w => w.id === selfId);
  const myRank = isSpectator ? null : sorted.findIndex((p) => p.id === selfId) + 1;
  const myScore = isSpectator ? null : room.players.find((p) => p.id === selfId)?.score ?? 0;

  // Session record — only show if more than 1 game has been played
  const rec = room.sessionRecord || {};
  const recEntries = Object.values(rec).filter(r => r.games > 0);
  const showRecord = recEntries.some(r => r.games > 1);

  useEffect(() => {
    if (soundFired.current || isSpectator) return;
    soundFired.current = true;
    if (iWon) {
      playVictory();
      setConfetti(true);
      setTimeout(() => setConfetti(false), 5000);
    } else if (myRank !== null && myRank <= 3) {
      setTimeout(() => playSuccess(), 200);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleShare() {
    const lines = sorted.map((p, i) => {
      const m = medal(i) || `#${i + 1}`;
      const isSelf = p.id === selfId;
      return `${m} ${p.emoji || ""} ${p.name}${isSelf ? " (me)" : ""} — ${p.score} pts`;
    });
    const text = `Tallyon 🎮 · Room ${room.code}\n\n${lines.join("\n")}\n\n${window.location.hostname}`;
    if (navigator.share) {
      navigator.share({ text }).catch(() => copyText(text));
      return;
    }
    copyText(text);
  }

  function copyText(text) {
    const done = () => { setShareState("copied"); setTimeout(() => setShareState("idle"), 2000); };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text); done();
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch {}
    document.body.removeChild(ta);
  }

  return (
    <div className="screen final-screen">
      <ConfettiCanvas active={confetti} />
      <div className="final-deco" aria-hidden="true">
        <span className="deco-blob blob-1" />
        <span className="deco-blob blob-2" />
      </div>

      <div className="final-header">
        <div className="trophy-icon">🏆</div>
        <h1 className="final-title">Game over!</h1>
        {isSpectator ? (
          <p className="winner-line">You watched 👁</p>
        ) : winners.length === 0 ? (
          <p className="winner-line">No winner this round</p>
        ) : isTie ? (
          <p className="winner-line">
            {iWon
              ? "You tied for first! 🤝"
              : `${winners.map(w => `${w.emoji || ""}${w.name}`).join(" & ")} tied! 🤝`}
          </p>
        ) : (
          <>
            <p className="winner-line">
              {iWon
                ? "You win! 🎉"
                : `${winners[0].emoji || ""} ${winners[0].name} wins!`}
            </p>
            {!iWon && myRank !== null && (
              <p className="your-rank">You finished #{myRank} with {myScore} points</p>
            )}
          </>
        )}
      </div>

      <div className="card leaderboard-card">
        <h2 className="card-title">Final scores</h2>
        <ul className="final-list">
          {sorted.map((p, i) => {
            const isSelf = p.id === selfId;
            const rank1 = sorted.filter(q => q.score > p.score).length;
            return (
              <li key={p.id} className={`final-row${isSelf ? " final-self" : ""}${rank1 === 0 ? " winner" : ""}`}>
                <span className="final-medal">{getRankDisplay(sorted, i)}</span>
                <span className="player-emoji" style={{ fontSize: "1.1rem" }}>{p.emoji || "🎯"}</span>
                <span className="final-name">
                  {p.name}{isSelf ? " (you)" : ""}
                </span>
                <span className="final-score"><ScoreCounter score={p.score} delay={i * 120} /> pts</span>
              </li>
            );
          })}
        </ul>
      </div>

      <button type="button" className="share-btn" onClick={handleShare}>
        {shareState === "copied" ? "✓ Copied!" : navigator.share ? "📤 Share results" : "Share results"}
      </button>

      {showRecord && (
        <div className="card session-record-card">
          <h2 className="card-title">Session record</h2>
          <ul className="session-record-list">
            {recEntries
              .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
              .map((r, i) => {
                const isSelf = room.players.find(p => p.id === selfId)?.name === r.name;
                return (
                  <li key={i} className={`session-record-row${isSelf ? " sr-self" : ""}`}>
                    <span className="sr-name">{r.name}{isSelf ? " (you)" : ""}</span>
                    <span className="sr-wins">🏆 {r.wins}W</span>
                    {(r.draws || 0) > 0 && <span className="sr-draws">🤝 {r.draws}D</span>}
                    <span className="sr-losses">💀 {r.losses}L</span>
                    <span className="sr-games">{r.games} games</span>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      {(room.spectators || []).length > 0 && (
        <p className="final-spectators">
          👁 Watching: {room.spectators.map((s, i) => (
            <span key={s.id}>{s.emoji} {s.name}{i < room.spectators.length - 1 ? "," : ""}</span>
          ))}
        </p>
      )}

      <AdUnit slot={AD_SLOTS.finalScreen} />

      {isHost ? (
        <button type="button" className="btn-primary btn-large" onClick={playAgain}>
          Play again
        </button>
      ) : (
        <p className="waiting-hint">Waiting for host to start a new game…</p>
      )}
      <button type="button" className="btn-secondary btn-large" onClick={onHome}>
        ← Return to Daily Challenge
      </button>
    </div>
  );
}
