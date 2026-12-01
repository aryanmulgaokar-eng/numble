import { useState } from "react";
import { useGame } from "../GameContext";

function copyCode(code) {
  const url = `${window.location.origin}?room=${code}`;
  navigator.clipboard?.writeText(url).catch(() => {});
}

const GAME_MODES = [
  {
    id: "standard",
    icon: "⭐",
    name: "Standard",
    desc: "Everyone answers, highest score wins",
  },
  {
    id: "bomb",
    icon: "💣",
    name: "Numble Bomb",
    desc: "Hot potato — answer before it explodes! 3 lives",
  },
  {
    id: "reaction",
    icon: "⚡",
    name: "Chain Reaction",
    desc: "Everyone answers — lowest score gets zapped. 3 lives",
  },
  {
    id: "chain",
    icon: "🔗",
    name: "Cosmic Chain",
    desc: "Predict Higher or Lower + answer it. 3 lives",
  },
];

export default function LobbyScreen() {
  const { room, selfId, setRounds, setGameMode, setPublic, startGame, error } = useGame();
  const isHost = selfId === room.hostId;
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    copyCode(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const ROUND_OPTIONS = [3, 5, 7, 10, 15];

  return (
    <div className="screen lobby-screen">
      <h1 className="screen-title">Waiting room</h1>

      <div className="room-code-block">
        <span className="room-code-label">Room code</span>
        <span className="room-code">{room.code}</span>
        <button type="button" className="btn-copy" onClick={handleCopy}>
          {copied ? "✓ Copied!" : "Copy invite link"}
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <h2 className="card-title">Players ({room.players.length})</h2>
        <ul className="player-list">
          {room.players.map((p) => (
            <li key={p.id} className="player-row">
              <span className="player-emoji">{p.emoji || "🎯"}</span>
              <span className="player-name">{p.name}</span>
              {p.id === room.hostId && <span className="host-badge">Host</span>}
              {p.id === selfId && <span className="you-badge">You</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h2 className="card-title">Game Mode</h2>
        <div className="mode-grid">
          {GAME_MODES.map((m) => {
            const active = (room.gameMode || "standard") === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={`mode-tile${active ? " active" : ""}`}
                onClick={isHost ? () => setGameMode(m.id) : undefined}
                disabled={!isHost}
              >
                <span className="mode-tile-icon">{m.icon}</span>
                <span className="mode-tile-name">{m.name}</span>
                <span className="mode-tile-desc">{m.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isHost && (
        <div className="card">
          <h2 className="card-title">Rounds</h2>
          <div className="round-options">
            {ROUND_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                className={`round-btn${room.totalRounds === n ? " active" : ""}`}
                onClick={() => setRounds(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="hint-text">{room.totalRounds} rounds selected</p>
        </div>
      )}

      {!isHost && (
        <div className="card settings-preview">
          <span className="hint-text">
            {room.totalRounds} rounds · {room.isPublic ? "🌐 Public lobby" : "🔒 Private"} · Waiting for host…
          </span>
        </div>
      )}

      {isHost && (
        <div className="card">
          <div className="public-toggle-row">
            <div className="public-toggle-info">
              <span className="public-toggle-label">
                {room.isPublic ? "🌐 Public lobby" : "🔒 Private room"}
              </span>
              <span className="public-toggle-hint">
                {room.isPublic
                  ? "Anyone can find and join from the lobby browser"
                  : "Only joinable with the room code"}
              </span>
            </div>
            <button
              type="button"
              className={`toggle-btn${room.isPublic ? " on" : ""}`}
              onClick={() => setPublic(!room.isPublic)}
              aria-pressed={room.isPublic}
            >
              {room.isPublic ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      )}

      {isHost ? (
        <button
          type="button"
          className="btn-primary btn-large"
          disabled={room.players.length < 2}
          onClick={startGame}
        >
          {room.players.length < 2 ? "Need at least 2 players" : "Start game →"}
        </button>
      ) : (
        <p className="waiting-hint">Waiting for the host to start the game…</p>
      )}
    </div>
  );
}
