import { useState } from "react";
import { useGame } from "../GameContext";
import { getAvatar, setAvatar } from "../gameData";

const AVATAR_EMOJIS = [
  "🎯","🧠","🔥","⚡","🎲","🎮","🏆","🌟",
  "🦊","🐺","🦁","🐯","🐸","🤖","👾","👻",
  "🎭","🧙","🦄","💀","🐉","🦅","🌊","🎪",
];

function getSavedName() {
  try { return localStorage.getItem("numble_name") ?? ""; } catch { return ""; }
}

function saveName(n) {
  try { localStorage.setItem("numble_name", n); } catch {}
}

export default function HomeScreen({ onBack }) {
  const { createRoom, joinRoom, error, clearError } = useGame();
  const [avatar, setAvatarState] = useState(() => getAvatar());
  const [name, setName] = useState(getSavedName);
  const [code, setCode] = useState("");
  const [tab, setTab] = useState("create");

  function pickAvatar(e) {
    setAvatarState(e);
    setAvatar(e);
  }

  function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    clearError();
    saveName(name.trim());
    createRoom(name.trim(), avatar);
  }

  function handleJoin(e) {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    clearError();
    saveName(name.trim());
    joinRoom(code.trim().toUpperCase(), name.trim(), avatar);
  }

  return (
    <div className="screen home-screen">
      <div className="home-deco" aria-hidden="true">
        <span className="deco-blob blob-1" />
        <span className="deco-blob blob-2" />
      </div>

      {onBack && (
        <button type="button" className="back-btn" style={{ alignSelf: "flex-start", margin: "0 0 4px" }} onClick={onBack}>
          ← Daily Challenge
        </button>
      )}

      <div className="home-hero">
        <div className="home-logo">🎯</div>
        <h1 className="home-title">Numble</h1>
        <p className="home-sub">The number guessing game — closest answer wins.</p>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      <div className="card">
        {/* Avatar picker */}
        <div className="avatar-section">
          <div className="avatar-label">Your avatar</div>
          <div className="avatar-picker">
            {AVATAR_EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                className={`avatar-option${avatar === e ? " selected" : ""}`}
                onClick={() => pickAvatar(e)}
                aria-label={e}
              >
                {e}
              </button>
            ))}
          </div>
        </div>

        <div className="tab-row">
          <button
            type="button"
            className={`tab-btn${tab === "create" ? " active" : ""}`}
            onClick={() => setTab("create")}
          >
            Create room
          </button>
          <button
            type="button"
            className={`tab-btn${tab === "join" ? " active" : ""}`}
            onClick={() => setTab("join")}
          >
            Join room
          </button>
        </div>

        {tab === "create" ? (
          <form onSubmit={handleCreate} className="form-stack">
            <label className="field-label">
              Your name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                placeholder="e.g. Jamie"
                autoFocus
              />
            </label>
            <button type="submit" className="btn-primary" disabled={!name.trim()}>
              {avatar} Create room
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="form-stack">
            <label className="field-label">
              Your name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                placeholder="e.g. Jamie"
                autoFocus
              />
            </label>
            <label className="field-label">
              Room code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="e.g. AB3KX"
              />
            </label>
            <button type="submit" className="btn-primary" disabled={!name.trim() || !code.trim()}>
              {avatar} Join room
            </button>
          </form>
        )}
      </div>

      <p className="home-tagline">
        A question appears. Everyone guesses a number. The closer you are, the more points you earn.
      </p>
    </div>
  );
}
