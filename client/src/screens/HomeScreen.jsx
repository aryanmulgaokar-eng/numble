import { useState } from "react";
import { useGame } from "../GameContext";

export default function HomeScreen() {
  const { createRoom, joinRoom, error, clearError } = useGame();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [tab, setTab] = useState("create");

  function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    clearError();
    createRoom(name.trim());
  }

  function handleJoin(e) {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    clearError();
    joinRoom(code.trim().toUpperCase(), name.trim());
  }

  return (
    <div className="screen home-screen">
      <div className="home-deco" aria-hidden="true">
        <span className="deco-blob blob-1" />
        <span className="deco-blob blob-2" />
      </div>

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
              Create room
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
              Join room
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
