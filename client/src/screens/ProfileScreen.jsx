import { getStats, getHistory, getAverageScore, getLevel, getLevelProgress, CREATURES, getCreature, ACHIEVEMENT_DEFS, getUnlockedAchievements } from "../gameData";

export default function ProfileScreen({ onBack }) {
  const stats = getStats();
  const history = getHistory();
  const lv = getLevel(stats.totalScore ?? 0);
  const lvProg = getLevelProgress(stats.totalScore ?? 0);
  const currentCreature = getCreature(stats.currentStreak ?? 0);
  const unlocked = getUnlockedAchievements();

  return (
    <div className="profile-screen">
      <div className="profile-top-nav">
        <button className="profile-back-btn" onClick={onBack}>← Back</button>
        <div className="profile-nav-title">🚀 MY TALLYON</div>
        <div />
      </div>

      {/* Current creature hero */}
      <div className="profile-creature-hero">
        <div className="profile-creature-emoji">{currentCreature.emoji}</div>
        <div className="profile-creature-name">{currentCreature.name}</div>
        {currentCreature.streak > 0 && (
          <div className="profile-creature-sub">🔥 {stats.currentStreak}-day streak</div>
        )}
      </div>

      {/* Stats grid */}
      <div className="profile-stats-grid">
        <div className="profile-stat">
          <div className="profile-stat-val">{stats.gamesPlayed}</div>
          <div className="profile-stat-lbl">PLAYED</div>
        </div>
        <div className="profile-stat">
          <div className="profile-stat-val">{stats.currentStreak}</div>
          <div className="profile-stat-lbl">STREAK</div>
        </div>
        <div className="profile-stat">
          <div className="profile-stat-val">{getAverageScore()}</div>
          <div className="profile-stat-lbl">AVG SCORE</div>
        </div>
        <div className="profile-stat">
          <div className="profile-stat-val">{stats.bestScore}</div>
          <div className="profile-stat-lbl">BEST SCORE</div>
        </div>
      </div>

      {/* Level progress */}
      <div className="profile-level-card">
        <div className="profile-level-row">
          <span className="profile-level-icon" style={{ color: lv.color }}>{lv.icon} {lv.name}</span>
          {lvProg.next && (
            <span className="profile-level-next">→ {lvProg.next.name} ({lvProg.pct}%)</span>
          )}
        </div>
        <div className="profile-level-bar-track">
          <div className="profile-level-bar-fill" style={{ width: `${lvProg.pct}%`, background: lv.color }} />
        </div>
        <div className="profile-level-xp">{stats.totalScore.toLocaleString()} total XP</div>
      </div>

      {/* Creature gallery */}
      <div className="profile-section-label">EXPLORER REGISTRY</div>
      <div className="creature-gallery">
        {CREATURES.map(c => {
          const owned = (stats.currentStreak ?? 0) >= c.streak || (stats.bestStreak ?? 0) >= c.streak;
          const isCurrent = c.streak === currentCreature.streak;
          return (
            <div key={c.streak} className={`creature-card${owned ? " owned" : " locked"}${isCurrent ? " current" : ""}`}>
              <div className="creature-card-emoji">{owned ? c.emoji : "🔒"}</div>
              <div className="creature-card-name">{c.name}</div>
              <div className="creature-card-req">
                {c.streak === 0 ? "Starter" : `${c.streak}-day streak`}
              </div>
            </div>
          );
        })}
      </div>

      {/* Achievements */}
      <div className="profile-section-label">ACHIEVEMENTS</div>
      <div className="profile-achievements">
        {ACHIEVEMENT_DEFS.map(a => {
          const earned = unlocked.has(a.id);
          return (
            <div key={a.id} className={`profile-ach${earned ? " earned" : " locked"}`}>
              <span className="profile-ach-icon">{a.icon}</span>
              <div>
                <div className="profile-ach-label">{a.label}</div>
                <div className="profile-ach-desc">{a.desc}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Score history */}
      {history.length > 0 && (
        <>
          <div className="profile-section-label">RECENT DIVES</div>
          <div className="profile-history">
            {history.slice(0, 10).map((h, i) => (
              <div key={i} className="profile-history-row">
                <span className="profile-history-date">{h.date}</span>
                <div className="profile-history-bar-track">
                  <div className="profile-history-bar" style={{ width: `${(h.score / 700) * 100}%` }} />
                </div>
                <span className="profile-history-score">{h.score}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
