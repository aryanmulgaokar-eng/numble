import { useState } from "react";
import { useGame } from "../GameContext";

function medal(i) {
  return ["🥇", "🥈", "🥉"][i] ?? "";
}

export default function FinalScreen() {
  const { room, selfId, playAgain } = useGame();
  const isHost = selfId === room.hostId;
  const [shareState, setShareState] = useState("idle");

  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  const myRank = sorted.findIndex((p) => p.id === selfId) + 1;
  const myScore = room.players.find((p) => p.id === selfId)?.score ?? 0;

  function handleShare() {
    const lines = sorted.map((p, i) => {
      const m = medal(i) || `#${i + 1}`;
      const isSelf = p.id === selfId;
      return `${m} ${p.emoji || ""} ${p.name}${isSelf ? " (me)" : ""} — ${p.score} pts`;
    });
    const text = `Numble 🎮 · Room ${room.code}\n\n${lines.join("\n")}\n\nnumble.onrender.com`;
    navigator.clipboard?.writeText(text).then(() => {
      setShareState("copied");
      setTimeout(() => setShareState("idle"), 2000);
    }).catch(() => {
      setShareState("copied");
      setTimeout(() => setShareState("idle"), 2000);
    });
  }

  return (
    <div className="screen final-screen">
      <div className="final-deco" aria-hidden="true">
        <span className="deco-blob blob-1" />
        <span className="deco-blob blob-2" />
      </div>

      <div className="final-header">
        <div className="trophy-icon">🏆</div>
        <h1 className="final-title">Game over!</h1>
        {winner && (
          <p className="winner-line">
            {winner.id === selfId
              ? "You win! 🎉"
              : `${winner.emoji || ""} ${winner.name} wins!`}
          </p>
        )}
        {selfId !== winner?.id && (
          <p className="your-rank">
            You finished #{myRank} with {myScore} points
          </p>
        )}
      </div>

      <div className="card leaderboard-card">
        <h2 className="card-title">Final scores</h2>
        <ul className="final-list">
          {sorted.map((p, i) => {
            const isSelf = p.id === selfId;
            return (
              <li key={p.id} className={`final-row${isSelf ? " final-self" : ""}${i === 0 ? " winner" : ""}`}>
                <span className="final-medal">{medal(i) || `#${i + 1}`}</span>
                <span className="player-emoji" style={{ fontSize: "1.1rem" }}>{p.emoji || "🎯"}</span>
                <span className="final-name">
                  {p.name}{isSelf ? " (you)" : ""}
                </span>
                <span className="final-score">{p.score} pts</span>
              </li>
            );
          })}
        </ul>
      </div>

      <button type="button" className="share-btn" onClick={handleShare}>
        {shareState === "copied" ? "✓ Copied!" : "Share results"}
      </button>

      {isHost ? (
        <button type="button" className="btn-primary btn-large" onClick={playAgain}>
          Play again
        </button>
      ) : (
        <p className="waiting-hint">Waiting for host to start a new game…</p>
      )}
    </div>
  );
}
