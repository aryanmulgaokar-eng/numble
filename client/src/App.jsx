import { useState } from "react";
import { GameProvider, useGame } from "./GameContext";
import HomeScreen from "./screens/HomeScreen";
import DailyScreen from "./screens/DailyScreen";
import LobbyScreen from "./screens/LobbyScreen";
import QuestionScreen from "./screens/QuestionScreen";
import RevealScreen from "./screens/RevealScreen";
import FinalScreen from "./screens/FinalScreen";
import { getStats, hasPlayedToday, getLevel, getLevelProgress } from "./gameData";
import { isSoundOn, setSoundOn } from "./sounds";

const MERCH_URL = "https://numble.myshopify.com";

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
  // "daily" is the default — the daily challenge IS the homepage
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

  // Daily is home — multiplayer is secondary
  if (mode === "multi") return <HomeScreen onBack={() => setMode("daily")} />;

  return (
    <>
      <SoundToggle />
      <DailyScreen onMulti={() => setMode("multi")} />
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
