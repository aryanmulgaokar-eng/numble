import { useState } from "react";
import { GameProvider, useGame } from "./GameContext";
import HomeScreen from "./screens/HomeScreen";
import DailyScreen from "./screens/DailyScreen";
import ArchiveScreen from "./screens/ArchiveScreen";
import PracticeScreen from "./screens/PracticeScreen";
import LobbyScreen from "./screens/LobbyScreen";
import QuestionScreen from "./screens/QuestionScreen";
import RevealScreen from "./screens/RevealScreen";
import FinalScreen from "./screens/FinalScreen";
import { isSoundOn, setSoundOn } from "./sounds";

// ── Feature flag: flip to true when launching Pro tier ───────────────────────
const PRO_ENABLED = false;

function SoundToggle() {
  const [on, setOn] = useState(isSoundOn);
  function toggle() { const next = !on; setSoundOn(next); setOn(next); }
  return (
    <button type="button" className="sound-toggle" onClick={toggle} title={on ? "Mute" : "Unmute"}>
      {on ? "🔊" : "🔇"}
    </button>
  );
}

function GameRouter() {
  const { room } = useGame();
  const [mode, setMode] = useState("daily");

  if (room) {
    switch (room.phase) {
      case "LOBBY":      return <LobbyScreen />;
      case "GENERATING":
      case "QUESTION":   return <QuestionScreen />;
      case "REVEAL":     return <RevealScreen />;
      case "GAME_OVER":  return <FinalScreen onHome={() => setMode("daily")} />;
      default: break;
    }
  }

  if (mode === "multi")    return <HomeScreen onBack={() => setMode("daily")} />;
  if (mode === "archive")  return <ArchiveScreen onBack={() => setMode("daily")} />;
  if (mode === "practice") return <PracticeScreen onBack={() => setMode("daily")} />;

  return (
    <>
      <SoundToggle />
      <DailyScreen
        onMulti={() => setMode("multi")}
        onArchive={PRO_ENABLED ? () => setMode("archive") : undefined}
        onPractice={PRO_ENABLED ? () => setMode("practice") : undefined}
      />
    </>
  );
}

export default function App() {
  return (
    <GameProvider>
      <GameRouter />
    </GameProvider>
  );
}
