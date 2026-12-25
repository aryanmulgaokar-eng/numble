import { getStats, getLevel, getAverageScore } from "../gameData";

const MERCH_URL = "https://tallyon.myshopify.com";

const NAV_TILES = [
  { id: "daily",    icon: "🚀", label: "DAILY LAUNCH",  primary: true },
  { id: "practice", icon: "∞",  label: "PRACTICE" },
  { id: "multi",    icon: "🎮", label: "MULTIPLAYER" },
  { id: "archive",  icon: "↺",  label: "ARCHIVE" },
  { id: "packs",    icon: "⊞",  label: "THEMED PACKS",  disabled: true },
  { id: "profile",  icon: "👤", label: "MY TALLYON" },
];

export default function NavMenu({ currentMode, isPro, onNavigate, onClose }) {
  const stats = getStats();
  const lv = stats ? getLevel(stats.totalScore ?? 0) : null;

  function go(id) {
    onNavigate(id);
    onClose();
  }

  return (
    <div className="nav-overlay" onClick={onClose}>
      <div className="nav-panel" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="nav-panel-header">
          <div className="nav-panel-logo">🚀 TALLYON</div>
          <button type="button" className="nav-close-btn" onClick={onClose}>✕</button>
        </div>

        {/* Player blurb */}
        {stats && lv && (
          <div className="nav-player-row">
            <span className="nav-player-icon">{lv.icon}</span>
            <div>
              <div className="nav-player-level" style={{ color: lv.color }}>{lv.name}</div>
              <div className="nav-player-stats">
                🔥 {stats.currentStreak} streak · {stats.gamesPlayed} played · avg {getAverageScore()}
              </div>
            </div>
          </div>
        )}

        {/* Tile grid */}
        <div className="nav-section-label">LAUNCH PAD</div>
        <div className="nav-tile-grid">
          {NAV_TILES.map(tile => (
            <button
              key={tile.id}
              type="button"
              className={`nav-tile${currentMode === tile.id ? " active" : ""}${tile.disabled ? " nav-tile-disabled" : ""}`}
              disabled={tile.disabled}
              onClick={() => !tile.disabled && go(tile.id)}
            >
              <span className="nav-tile-icon">{tile.icon}</span>
              <span className="nav-tile-label">{tile.label}</span>
              {tile.disabled && <span className="nav-tile-soon">SOON</span>}
            </button>
          ))}
        </div>

        {/* Pro */}
        <button
          type="button"
          className={`nav-pro-row${isPro ? " nav-pro-active" : ""}`}
          onClick={() => go("pro")}
        >
          <span className="nav-pro-icon">⚡</span>
          <div>
            <div className="nav-pro-title">{isPro ? "PRO ACTIVE" : "GO PRO"}</div>
            <div className="nav-pro-sub">{isPro ? "Practice + Full Archive unlocked" : "Unlimited Practice + Archive · $4.99/mo"}</div>
          </div>
          {!isPro && <span className="nav-pro-arrow">→</span>}
        </button>

        {/* Merch */}
        <a href={MERCH_URL} target="_blank" rel="noopener noreferrer" className="nav-merch-row">
          <span className="nav-merch-icon">🎽</span>
          <div>
            <div className="nav-merch-title">MERCH</div>
            <div className="nav-merch-sub">Tees, sweats &amp; caps</div>
          </div>
          <span className="nav-merch-arrow">↗</span>
        </a>
      </div>
    </div>
  );
}
