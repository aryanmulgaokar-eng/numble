import { useState } from "react";
import { GameProvider, useGame } from "./GameContext";
import HomeScreen from "./screens/HomeScreen";
import DailyScreen from "./screens/DailyScreen";
import LobbyScreen from "./screens/LobbyScreen";
import QuestionScreen from "./screens/QuestionScreen";
import RevealScreen from "./screens/RevealScreen";
import FinalScreen from "./screens/FinalScreen";
import { getStats, hasPlayedToday } from "./gameData";

function GameRouter() {
  const { room } = useGame();
  const [mode, setMode] = useState("home");

  // Active multiplayer game overrides everything
  if (room) {
    switch (room.phase) {
      case "LOBBY":      return <LobbyScreen onLeave={() => setMode("home")} />;
      case "GENERATING":
      case "QUESTION":   return <QuestionScreen />;
      case "REVEAL":     return <RevealScreen />;
      case "GAME_OVER":  return <FinalScreen onHome={() => setMode("home")} />;
      default: break;
    }
  }

  if (mode === "daily") return <DailyScreen onBack={() => setMode("home")} />;
  if (mode === "multi") return <HomeScreen onBack={() => setMode("home")} />;

  // Main landing
  const stats = getStats();
  const playedToday = hasPlayedToday();

  return (
    <div className="screen landing-screen">
      <div className="home-deco" aria-hidden="true">
        <span className="deco-blob blob-1" />
        <span className="deco-blob blob-2" />
      </div>

      <div className="home-hero" style={{ position: "relative", zIndex: 1 }}>
        <div className="home-logo">🎯</div>
        <h1 className="home-title">Numble</h1>
        <p className="home-sub">The number guessing game</p>
      </div>

      <div className="mode-cards" style={{ position: "relative", zIndex: 1 }}>
        <button type="button" className="mode-card mode-daily" onClick={() => setMode("daily")}>
          <div className="mode-card-icon">🗓️</div>
          <div className="mode-card-body">
            <div className="mode-card-title">
              Daily Challenge
              {playedToday && <span className="played-badge">✓ Done</span>}
            </div>
            <div className="mode-card-desc">7 questions · same for everyone · see how you rank</div>
            {stats.currentStreak >= 2 && (
              <div className="streak-chip">🔥 {stats.currentStreak}-day streak</div>
            )}
          </div>
          <div className="mode-card-arrow">→</div>
        </button>

        <button type="button" className="mode-card mode-multi" onClick={() => setMode("multi")}>
          <div className="mode-card-icon">🎮</div>
          <div className="mode-card-body">
            <div className="mode-card-title">Play with Friends</div>
            <div className="mode-card-desc">Create a room · real-time multiplayer</div>
          </div>
          <div className="mode-card-arrow">→</div>
        </button>
      </div>

      {/* Stats preview */}
      {stats.gamesPlayed > 0 && (
        <div className="landing-stats" style={{ position: "relative", zIndex: 1 }}>
          <span>{stats.gamesPlayed} games played</span>
          <span className="landing-stats-sep">·</span>
          <span>avg {Math.round(stats.totalScore / stats.gamesPlayed)}</span>
          <span className="landing-stats-sep">·</span>
          <span>best {stats.bestScore}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <GameRouter />
    </GameProvider>
  );
}
