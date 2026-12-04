import { useState, useEffect, useCallback } from "react";
import { useGame } from "../GameContext";
import { getAvatar, setAvatar } from "../gameData";

// -- Region detection (timezone heuristic, client-side) --
const SA_CITIES = new Set(["Sao_Paulo","Manaus","Recife","Fortaleza","Belem","Maceio","Cuiaba","Porto_Velho","Boa_Vista","Santarem","Buenos_Aires","Cordoba","Mendoza","Bogota","Lima","Caracas","La_Paz","Asuncion","Montevideo","Guayaquil","Paramaribo","Cayenne","Santiago"]);
function detectRegion() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz.startsWith("America/")) {
      const city = tz.slice("America/".length).split("/")[0];
      return SA_CITIES.has(city) ? "SA" : "NA";
    }
    if (tz.startsWith("Europe/") || tz.startsWith("Atlantic/")) return "EU";
    if (tz.startsWith("Asia/") || tz.startsWith("Indian/")) return "AS";
    if (tz.startsWith("Australia/") || tz.startsWith("Pacific/")) return "OC";
    if (tz.startsWith("Africa/")) return "AF";
  } catch {}
  return "NA";
}
const MY_REGION = detectRegion();

const MODE_FILTERS = [
  { value: "any",      label: "Any" },
  { value: "standard", label: "⭐ Standard" },
  { value: "bomb",     label: "💣 Bomb" },
  { value: "reaction", label: "⚡ Reaction" },
  { value: "chain",    label: "🔗 Chain" },
];

function useCopyShare(code) {
  const [state, setState] = useState(null); // "copied" | null
  function trigger() {
    const url = `${window.location.origin}?room=${code}`;
    if (navigator.share) {
      navigator.share({ title: "Join my Numble game", url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).catch(() => {});
      setState("copied");
      setTimeout(() => setState(null), 1800);
    }
  }
  return [state === "copied", trigger];
}

function LobbyRow({ lobby, name, onJoin }) {
  const [copied, triggerShare] = useCopyShare(lobby.code);
  return (
    <div className="public-lobby-row">
      <div className="lobby-row-info">
        <div className="lobby-row-top">
          <span className="lobby-code">{lobby.code}</span>
          <span className="lobby-mode-badge">{lobby.modeLabel}</span>
          {lobby.region === MY_REGION && <span className="lobby-nearby">📍 Nearby</span>}
        </div>
        <span className="lobby-meta">
          {lobby.playerCount}/{lobby.maxPlayers} players
          {lobby.gameMode !== "bomb" ? ` · ${lobby.rounds} rounds` : " · Last player standing"}
        </span>
      </div>
      <div className="lobby-row-actions">
        <button
          type="button"
          className="lobby-share-btn"
          onClick={triggerShare}
          title="Copy invite link"
        >
          {copied ? "✓" : navigator.share ? "📤" : "🔗"}
        </button>
        <button
          type="button"
          className="btn-primary lobby-join-btn"
          disabled={!name.trim()}
          onClick={() => onJoin(lobby.code)}
        >
          Join
        </button>
      </div>
    </div>
  );
}

function PublicLobbies({ name, avatar, onJoin }) {
  const [lobbies, setLobbies] = useState(null);
  const [modeFilter, setModeFilter] = useState("any");
  const [refreshing, setRefreshing] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickMsg, setQuickMsg] = useState(null);

  const fetchLobbies = useCallback(() => {
    setRefreshing(true);
    const params = new URLSearchParams({ region: MY_REGION });
    if (modeFilter !== "any") params.set("mode", modeFilter);
    fetch(`/api/lobbies?${params}`)
      .then(r => r.json())
      .then(data => { setLobbies(data); setRefreshing(false); })
      .catch(() => { setLobbies([]); setRefreshing(false); });
  }, [modeFilter]);

  useEffect(() => {
    fetchLobbies();
    const id = setInterval(fetchLobbies, 5000);
    return () => clearInterval(id);
  }, [fetchLobbies]);

  async function quickPlay() {
    if (!name.trim()) return;
    setQuickBusy(true);
    setQuickMsg(null);
    let joined = false;
    try {
      const params = new URLSearchParams({ region: MY_REGION });
      if (modeFilter !== "any") params.set("mode", modeFilter);
      const res = await fetch(`/api/lobbies/quickplay?${params}`);
      const data = await res.json();
      if (data.code) {
        joined = true;
        onJoin(data.code);
      } else {
        setQuickMsg("No open lobbies right now — try a different filter or create your own.");
      }
    } catch {
      setQuickMsg("Something went wrong. Please try again.");
    } finally {
      if (!joined) setQuickBusy(false);
    }
  }

  return (
    <div className="public-lobbies">
      <div className="lobby-filters">
        {MODE_FILTERS.map(f => (
          <button
            key={f.value}
            type="button"
            className={`lobby-filter-btn${modeFilter === f.value ? " active" : ""}`}
            onClick={() => { setModeFilter(f.value); setQuickMsg(null); }}
          >
            {f.label}
          </button>
        ))}
        {refreshing && <span className="lobby-spin">↻</span>}
      </div>

      <button
        type="button"
        className="btn-primary btn-large quick-play-btn"
        disabled={!name.trim() || quickBusy}
        onClick={quickPlay}
      >
        {quickBusy ? "Finding game…" : "⚡ Quick Play"}
      </button>
      {!name.trim() && (
        <p className="lobby-hint">Enter your name on the Create tab first</p>
      )}
      {quickMsg && <p className="lobby-hint">{quickMsg}</p>}

      <div className="lobby-divider">or browse open rooms</div>

      {!lobbies ? (
        <p className="lobby-hint">Loading…</p>
      ) : lobbies.length === 0 ? (
        <p className="lobby-hint">No public lobbies right now — create one and toggle it public!</p>
      ) : (
        lobbies.map(l => (
          <LobbyRow key={l.code} lobby={l} name={name} onJoin={onJoin} />
        ))
      )}

      <p className="lobby-footer-note">Auto-refreshes every 5s · Up to 10 rooms near you</p>
    </div>
  );
}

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

  // Auto-fill room code from invite link: ?room=XXXXX
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invited = params.get("room");
    if (invited) {
      setCode(invited.toUpperCase());
      setTab("join");
      // Clean the URL without reloading
      const clean = window.location.pathname;
      window.history.replaceState({}, "", clean);
    }
  }, []);

  function handlePublicJoin(roomCode) {
    if (!name.trim()) return;
    clearError();
    saveName(name.trim());
    joinRoom(roomCode, name.trim(), avatar);
  }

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
            Create
          </button>
          <button
            type="button"
            className={`tab-btn${tab === "join" ? " active" : ""}`}
            onClick={() => setTab("join")}
          >
            Join
          </button>
          <button
            type="button"
            className={`tab-btn${tab === "public" ? " active" : ""}`}
            onClick={() => setTab("public")}
          >
            🌐 Public
          </button>
        </div>

        {tab === "create" && (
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
        )}

        {tab === "join" && (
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

        {tab === "public" && (
          <>
            {!name.trim() && (
              <div className="pub-name-prompt">
                <label className="field-label">
                  Your name (required to join)
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={20}
                    placeholder="e.g. Jamie"
                    autoFocus
                  />
                </label>
              </div>
            )}
            <PublicLobbies name={name} avatar={avatar} onJoin={handlePublicJoin} />
          </>
        )}
      </div>

      <p className="home-tagline">
        A question appears. Everyone guesses a number. The closer you are, the more points you earn.
      </p>

      <div className="home-social-footer">
        <a
          href="https://twitter.com/intent/follow?screen_name=numblehq"
          target="_blank"
          rel="noopener noreferrer"
          className="home-social-link"
        >
          𝕏 Follow
        </a>
        <span style={{ opacity: 0.3 }}>·</span>
        <a
          href="https://numble.myshopify.com"
          target="_blank"
          rel="noopener noreferrer"
          className="home-social-link"
        >
          🎽 Shop
        </a>
      </div>
    </div>
  );
}
