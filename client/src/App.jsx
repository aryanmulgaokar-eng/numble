import { useState } from "react";
import { GameProvider, useGame } from "./GameContext";
import HomeScreen from "./screens/HomeScreen";
import DailyScreen from "./screens/DailyScreen";
import ArchiveScreen from "./screens/ArchiveScreen";
import PracticeScreen from "./screens/PracticeScreen";
import ProfileScreen from "./screens/ProfileScreen";
import LobbyScreen from "./screens/LobbyScreen";
import QuestionScreen from "./screens/QuestionScreen";
import RevealScreen from "./screens/RevealScreen";
import FinalScreen from "./screens/FinalScreen";
import BombScreen from "./screens/BombScreen";
import BombRevealScreen from "./screens/BombRevealScreen";
import ReactionRevealScreen from "./screens/ReactionRevealScreen";
import ChainScreen from "./screens/ChainScreen";
import ChainRevealScreen from "./screens/ChainRevealScreen";
import NavMenu from "./components/NavMenu";
import SpaceBackground from "./components/SpaceBackground";

// ── Feature flag: flip to true when launching Pro tier ($4.99/mo) ────────────
const PRO_ENABLED = false;

function GameRouter() {
  const { room } = useGame();
  const [mode, setMode] = useState("daily");
  const [menuOpen, setMenuOpen] = useState(false);

  if (room) {
    switch (room.phase) {
      case "LOBBY":           return <LobbyScreen />;
      case "GENERATING":
      case "QUESTION":        return <QuestionScreen />;
      case "REACT_QUESTION":  return <QuestionScreen />;
      case "REVEAL":          return <RevealScreen />;
      case "BOMB_QUESTION":   return <BombScreen />;
      case "BOMB_REVEAL":     return <BombRevealScreen />;
      case "REACT_REVEAL":    return <ReactionRevealScreen />;
      case "CHAIN_QUESTION":  return <ChainScreen />;
      case "CHAIN_REVEAL":    return <ChainRevealScreen />;
      case "GAME_OVER":       return <FinalScreen onHome={() => setMode("daily")} />;
      default: break;
    }
  }

  function navigate(id) {
    if (id === "daily")    setMode("daily");
    if (id === "multi")    setMode("multi");
    if (id === "practice") setMode("practice");
    if (id === "archive")  setMode(PRO_ENABLED ? "archive" : "daily");
    if (id === "profile")  setMode("profile");
  }

  return (
    <>
      {menuOpen && (
        <NavMenu
          currentMode={mode}
          onNavigate={navigate}
          onClose={() => setMenuOpen(false)}
        />
      )}

      {mode === "multi"    && <HomeScreen onBack={() => setMode("daily")} />}
      {mode === "archive"  && <ArchiveScreen onBack={() => setMode("daily")} />}
      {mode === "practice" && <PracticeScreen onBack={() => setMode("daily")} />}
      {mode === "profile"  && <ProfileScreen onBack={() => setMode("daily")} />}
      {(mode === "daily" || !["multi","archive","practice","profile"].includes(mode)) && (
        <DailyScreen
          onMulti={() => setMode("multi")}
          onPractice={() => setMode("practice")}
          onArchive={PRO_ENABLED ? () => setMode("archive") : undefined}
          onMenuOpen={() => setMenuOpen(true)}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <GameProvider>
      <SpaceBackground />
      <GameRouter />
    </GameProvider>
  );
}
