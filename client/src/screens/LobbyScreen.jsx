import { useState } from "react";
import AdUnit from "../components/AdUnit";
import { AD_SLOTS } from "../adConfig";
import { useGame } from "../GameContext";
import HowToPlayModal from "../components/HowToPlayModal";

function inviteUrl(code) {
  return `${window.location.origin}?room=${code}`;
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

function shareInvite(code) {
  const url = inviteUrl(code);
  if (navigator.share) {
    navigator.share({ title: "Join my Tallyon game", url }).catch(() => {});
  } else if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).catch(() => fallbackCopy(url));
  } else {
    fallbackCopy(url);
  }
}

const GAME_MODES = [
  { id: "standard", icon: "⭐", name: "Standard",      desc: "Everyone answers — most accurate score wins each round" },
  { id: "bomb",     icon: "💣", name: "Tallyon Bomb",   desc: "Take turns clockwise. Keep guessing until you score ≥20 pts or the timer runs out — time out and lose a life. Last standing wins!" },
  { id: "reaction", icon: "⚡", name: "Chain Reaction", desc: "Everyone answers at once — lowest scorer gets zapped. Last player standing wins!" },
  { id: "chain",    icon: "🔗", name: "Cosmic Chain",  desc: "Predict Higher or Lower, then prove it. Wrong prediction loses a life!" },
];

function PillRow({ options, labels, value, onChange }) {
  return (
    <div className="pill-row">
      {options.map((opt, i) => (
        <button
          key={opt}
          type="button"
          className={`pill-btn${opt === value ? " active" : ""}`}
          onClick={() => onChange(opt)}
        >
          {labels ? labels[i] : opt}
        </button>
      ))}
    </div>
  );
}

function SettingsRow({ label, hint, children }) {
  return (
    <div className="settings-row">
      <div className="settings-row-label">
        <span className="settings-label">{label}</span>
        {hint && <span className="settings-hint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export default function LobbyScreen() {
  const { room, selfId, setRounds, setGameMode, setPublic, setSettings, setSpectator, kickPlayer, renameSelf, startGame, leaveRoom, error } = useGame();
  const isHost = selfId === room.hostId;
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [htpOpen, setHtpOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");

  function startEditName() {
    const me = room.players.find(p => p.id === selfId);
    setNameDraft(me?.name ?? "");
    setEditingName(true);
  }

  function submitName(e) {
    e && e.preventDefault();
    const trimmed = nameDraft.trim();
    if (trimmed) renameSelf(trimmed);
    setEditingName(false);
  }

  const s = room.settings || {};
  const mode = room.gameMode || "standard";
  const isLifeMode = mode !== "standard";

  function update(key, val) {
    setSettings({ [key]: val });
  }

  function handleCopy() {
    shareInvite(room.code);
    if (!navigator.share) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const ROUND_OPTIONS = [3, 5, 7, 10, 15];

  return (
    <div className="screen lobby-screen">
      {htpOpen && <HowToPlayModal onClose={() => setHtpOpen(false)} />}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h1 className="screen-title" style={{ margin: 0 }}>Waiting room</h1>
        <button type="button" className="htp-open-btn" onClick={() => setHtpOpen(true)}>📖 Rules</button>
      </div>

      <div className="room-code-block">
        <span className="room-code-label">Room code</span>
        <span className="room-code">{room.code}</span>
        <button type="button" className="btn-copy" onClick={handleCopy}>
          {copied ? "✓ Copied!" : navigator.share ? "Share invite" : "Copy invite link"}
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <h2 className="card-title">Players ({room.players.length}/{s.maxPlayers ?? 16})</h2>
        <ul className="player-list">
          {room.players.map((p) => {
            const isSelf = p.id === selfId;
            return (
              <li key={p.id} className={`player-row${p.disconnected ? " disconnected" : ""}`}>
                <span className="player-emoji">{p.emoji || "🎯"}</span>
                {isSelf && editingName ? (
                  <form onSubmit={submitName} className="rename-form">
                    <input
                      className="rename-input"
                      value={nameDraft}
                      onChange={e => setNameDraft(e.target.value)}
                      maxLength={20}
                      autoFocus
                      onBlur={submitName}
                    />
                    <button type="submit" className="rename-confirm">✓</button>
                  </form>
                ) : (
                  <>
                    <span className="player-name">{p.name}</span>
                    {p.id === room.hostId && <span className="host-badge">Host</span>}
                    {isSelf && <span className="you-badge">You</span>}
                    {p.disconnected && <span className="disconnected-tag">away</span>}
                    {isSelf && !editingName && (
                      <button type="button" className="rename-btn" title="Change your name" onClick={startEditName}>✏️</button>
                    )}
                    {isHost && !isSelf && !p.disconnected && (
                      <button type="button" className="kick-btn" title={`Kick ${p.name}`} onClick={() => kickPlayer(p.id)}>✕</button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {(room.spectators || []).length > 0 && (
          <div className="spectator-list">
            <span className="spectator-list-label">👁 Watching:</span>
            {room.spectators.map(s => (
              <span key={s.id} className="spectator-chip">{s.emoji} {s.name}</span>
            ))}
          </div>
        )}
        <div className="spectator-toggle-row">
          {room.players.find(p => p.id === selfId) ? (
            <button type="button" className="btn-spectator" onClick={() => setSpectator(true)}>
              👁 Watch as spectator
            </button>
          ) : (room.spectators || []).find(s => s.id === selfId) ? (
            <button type="button" className="btn-spectator btn-spectator-join" onClick={() => setSpectator(false)}>
              🎮 Join as player
            </button>
          ) : null}
        </div>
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

      {isHost && mode !== "bomb" && (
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
      {isHost && mode === "bomb" && (
        <div className="card">
          <p className="hint-text" style={{ textAlign: "center", padding: "8px 0" }}>
            💣 Tallyon Bomb has no rounds — play continues until one player remains
          </p>
        </div>
      )}

      {/* Advanced Settings — host only */}
      {isHost && (
        <div className="card">
          <button
            type="button"
            className="settings-toggle-btn"
            onClick={() => setSettingsOpen(!settingsOpen)}
            aria-expanded={settingsOpen}
          >
            <span>⚙️ Settings</span>
            <span className="settings-chevron">{settingsOpen ? "▲" : "▼"}</span>
          </button>

          {settingsOpen && (
            <div className="settings-panel">

              {/* Max players — always shown */}
              <SettingsRow label="Max players" hint="caps room capacity">
                <PillRow
                  options={[4, 6, 8, 12, 16]}
                  value={s.maxPlayers ?? 16}
                  onChange={v => update("maxPlayers", v)}
                />
              </SettingsRow>

              {/* Lives — only for life modes */}
              {isLifeMode && (
                <>
                  <div className="settings-divider">Lives</div>
                  <SettingsRow label="Starting lives">
                    <PillRow
                      options={[1, 2, 3, 4, 5]}
                      value={s.startLives ?? 3}
                      onChange={v => update("startLives", v)}
                    />
                  </SettingsRow>
                  <SettingsRow label="Life regen" hint="pts earned to regain 1 life">
                    <PillRow
                      options={[0, 500, 750, 1000]}
                      labels={["OFF", "500", "750", "1000"]}
                      value={s.regenThreshold ?? 500}
                      onChange={v => update("regenThreshold", v)}
                    />
                  </SettingsRow>
                </>
              )}

              {/* Timer — mode-specific */}
              <div className="settings-divider">Timer</div>
              {mode === "standard" && (
                <SettingsRow label="Question time">
                  <PillRow
                    options={[8, 10, 12, 15, 20]}
                    labels={["8s", "10s", "12s", "15s", "20s"]}
                    value={s.questionTime ?? 15}
                    onChange={v => update("questionTime", v)}
                  />
                </SettingsRow>
              )}
              {mode === "bomb" && (
                <SettingsRow label={`Bomb timer — ${s.bombTime ?? 8}s`}>
                  <input
                    type="range"
                    className="timer-slider"
                    min={5} max={30} step={1}
                    value={s.bombTime ?? 8}
                    onChange={e => update("bombTime", Number(e.target.value))}
                  />
                </SettingsRow>
              )}
              {mode === "reaction" && (
                <SettingsRow label="Answer time">
                  <PillRow
                    options={[5, 8, 10, 12, 15]}
                    labels={["5s", "8s", "10s", "12s", "15s"]}
                    value={s.reactionTime ?? 10}
                    onChange={v => update("reactionTime", v)}
                  />
                </SettingsRow>
              )}
              {mode === "chain" && (
                <SettingsRow label="Chain timer">
                  <PillRow
                    options={[8, 10, 15, 20, 30]}
                    labels={["8s", "10s", "15s", "20s", "30s"]}
                    value={s.chainTime ?? 15}
                    onChange={v => update("chainTime", v)}
                  />
                </SettingsRow>
              )}

              {/* Chain-specific: H/L bonus */}
              {mode === "chain" && (
                <>
                  <div className="settings-divider">Predictions</div>
                  <SettingsRow label="Correct H/L bonus pts">
                    <PillRow
                      options={[10, 20, 30, 50, 75, 100]}
                      value={s.chainHLBonus ?? 30}
                      onChange={v => update("chainHLBonus", v)}
                    />
                  </SettingsRow>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Settings summary for non-hosts */}
      {!isHost && (
        <div className="card settings-preview">
          <div className="settings-summary-row">
            {mode !== "bomb"
              ? <><span>{room.totalRounds} rounds</span><span>·</span></>
              : <><span>💣 Last player standing</span><span>·</span></>
            }
            <span>{room.isPublic ? "🌐 Public" : "🔒 Private"}</span>
            {isLifeMode && <><span>·</span><span>❤️ ×{s.startLives ?? 3}</span></>}
            {isLifeMode && (s.regenThreshold ?? 500) > 0 && (
              <><span>·</span><span>💚 regen @{s.regenThreshold ?? 500}pts</span></>
            )}
          </div>
          <span className="hint-text" style={{ fontSize: "0.78rem" }}>Waiting for host to start…</span>
        </div>
      )}

      {/* Make Public toggle — host only */}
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
              {room.isPublic ? "🔒 Make private" : "🌐 Make public"}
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
        <>
          <AdUnit slot={AD_SLOTS.lobby} />
          <p className="waiting-hint">Waiting for the host to start the game…</p>
        </>
      )}

      <button type="button" className="btn-leave-room" onClick={leaveRoom}>
        ← Leave room
      </button>
    </div>
  );
}
