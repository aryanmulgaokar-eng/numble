import { GameProvider, useGame } from "./GameContext";
import HomeScreen from "./screens/HomeScreen";
import LobbyScreen from "./screens/LobbyScreen";
import QuestionScreen from "./screens/QuestionScreen";
import RevealScreen from "./screens/RevealScreen";
import FinalScreen from "./screens/FinalScreen";

function GameRouter() {
  const { room } = useGame();

  if (!room) return <HomeScreen />;

  switch (room.phase) {
    case "LOBBY":      return <LobbyScreen />;
    case "GENERATING":
    case "QUESTION":   return <QuestionScreen />;
    case "REVEAL":     return <RevealScreen />;
    case "GAME_OVER":  return <FinalScreen />;
    default:           return <HomeScreen />;
  }
}

export default function App() {
  return (
    <GameProvider>
      <GameRouter />
    </GameProvider>
  );
}
