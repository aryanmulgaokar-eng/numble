import { useState } from "react";
import AdUnit from "../components/AdUnit";
import { AD_SLOTS } from "../adConfig";
import { useGame } from "../GameContext";

function copyCode(code) {
  const url = `${window.location.origin}?room=${code}`;
  navigator.clipboard?.writeText(url).catch(() => {});
}

const GAME_MODES = [
  { id: "standard", icon: "⭐", name: "Standard",      desc: "Everyone answers, highest score wins" },
  { id: "bomb",     icon: "💣", name: "Numble Bomb",   desc: "Hot potato — answer before it explodes! 3 lives" },
  { id: "reaction", icon: "⚡", name: "Chain Reaction", desc: "Everyone answers — lowest score gets zapped. 3 lives" },
  { id: "chain",    icon: "🔗", name: "Cosmic Chain",  desc: "Predict Higher or Lower + answer it. 3 lives" },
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
  const { room, selfId, setRounds, setGameMode, setPublic, setSettings, startGame, error } = useGame();
  const isHost = selfId === room.hostId;
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const s = room.settings || {};
  const mode = room.gameMode || "standard";
  const isLifeMode = mode !== "standard";

  function update(key, val) {
    setSettings({ [key]: val });
  }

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
        <h2 className="card-title">Players ({room.players.length}{s.maxPlayers && s.maxPlayers < 20 ? `/${s.maxPlayers}` : ""})</h2>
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

      {/* Advanced Settings — host only */}
      {isHost && (
        <div className="card">
          <button
            type="button"
            className="settings-toggle-btn"
            onClick={() => setSettingsOpen(!settingsOpen)}
            aria-expanded={settingsOpen}
          >
            <span>⚙️ Advanced Settings</span>
            <span className="settings-chevron">{settingsOpen ? "▲" : "▼"}</span>
          </button>

          {settingsOpen && (
            <div className="settings-panel">

              {/* Max players — always shown */}
              <SettingsRow label="Max players" hint="caps room capacity">
                <PillRow
                  options={[4, 6, 8, 12, 16, 20]}
                  value={s.maxPlayers ?? 20}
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
                      options={[0, 100, 150, 200, 300]}
                      labels={["OFF", "100", "150", "200", "300"]}
                      value={s.regenThreshold ?? 150}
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
                    options={[30, 45, 60, 90, 120]}
                    labels={["30s", "45s", "60s", "90s", "2m"]}
                    value={s.questionTime ?? 60}
                    onChange={v => update("questionTime", v)}
                  />
                </SettingsRow>
              )}
              {mode === "bomb" && (
                <SettingsRow label="Bomb timer">
                  <PillRow
                    options={[8, 10, 15, 20, 30]}
                    labels={["8s", "10s", "15s", "20s", "30s"]}
                    value={s.bombTime ?? 15}
                    onChange={v => update("bombTime", v)}
                  />
                </SettingsRow>
              )}
              {mode === "reaction" && (
                <SettingsRow label="Answer time">
                  <PillRow
                    options={[15, 20, 30, 45, 60]}
                    labels={["15s", "20s", "30s", "45s", "60s"]}
                    value={s.reactionTime ?? 20}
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

              {/* Bomb-specific: fuse range */}
              {mode === "bomb" && (
                <>
                  <div className="settings-divider">Bomb Fuse</div>
                  <SettingsRow label="Min fuse" hint="rounds before bomb can explode">
                    <PillRow
                      options={[1, 2, 3, 4, 5]}
                      value={s.bombFuseMin ?? 3}
                      onChange={v => update("bombFuseMin", v)}
                    />
                  </SettingsRow>
                  <SettingsRow label="Max fuse" hint="max rounds before guaranteed explode">
                    <PillRow
                      options={[2, 3, 4, 5, 6, 8]}
                      value={s.bombFuseMax ?? 6}
                      onChange={v => update("bombFuseMax", v)}
                    />
                  </SettingsRow>
                </>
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
            <span>{room.totalRounds} rounds</span>
            <span>·</span>
            <span>{room.isPublic ? "🌐 Public" : "🔒 Private"}</span>
            {isLifeMode && <><span>·</span><span>❤️ ×{s.startLives ?? 3}</span></>}
            {isLifeMode && (s.regenThreshold ?? 150) > 0 && (
              <><span>·</span><span>💚 regen @{s.regenThreshold ?? 150}pts</span></>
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
        <>
          <AdUnit slot={AD_SLOTS.lobby} />
          <p className="waiting-hint">Waiting for the host to start the game…</p>
        </>
      )}
    </div>
  );
}
