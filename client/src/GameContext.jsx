import { createContext, useContext, useEffect, useState, useRef } from "react";
import { socket } from "./socket";

const GameContext = createContext(null);

export function GameProvider({ children }) {
  const [room, setRoom] = useState(null);
  const [selfId, setSelfId] = useState(socket.id ?? null);
  const [error, setError] = useState(null);

  // Credentials for reconnection after tab-switch / brief disconnect
  const credRef = useRef(null);    // { playerName, emoji }
  const roomCodeRef = useRef(null);

  useEffect(() => {
    function onConnect() {
      setSelfId(socket.id);
      // Reconnect: if we were in a room, re-send join_room to restore session
      if (credRef.current && roomCodeRef.current) {
        socket.emit("join_room", { roomCode: roomCodeRef.current, ...credRef.current });
      }
    }
    function onRoomUpdate(data) {
      setRoom(data);
      setError(null);
      if (data?.code) roomCodeRef.current = data.code;
    }
    function onError(msg) { setError(msg); }

    socket.on("connect", onConnect);
    socket.on("room_update", onRoomUpdate);
    socket.on("error_message", onError);

    // Page Visibility API: reconnect immediately when tab comes back
    function onVisibilityChange() {
      if (document.visibilityState === "visible" && !socket.connected) {
        socket.connect();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      socket.off("connect", onConnect);
      socket.off("room_update", onRoomUpdate);
      socket.off("error_message", onError);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const value = {
    room,
    selfId,
    error,
    clearError: () => setError(null),
    createRoom: (playerName, emoji) => {
      credRef.current = { playerName, emoji };
      socket.emit("create_room", { playerName, emoji });
    },
    joinRoom: (roomCode, playerName, emoji) => {
      credRef.current = { playerName, emoji };
      socket.emit("join_room", { roomCode, playerName, emoji });
    },
    setRounds: (n) => socket.emit("set_rounds", { totalRounds: n }),
    setGameMode: (mode) => socket.emit("set_game_mode", { mode }),
    setPublic: (isPublic) => socket.emit("set_public", { isPublic }),
    setSettings: (settings) => socket.emit("set_settings", { settings }),
    setSpectator: (spectator) => socket.emit("set_spectator", { spectator }),
    startGame: () => socket.emit("start_game"),
    submitAnswer: (answer) => socket.emit("submit_answer", { answer }),
    signalBombTyping: () => socket.emit("bomb_typing"),
    submitChainAnswer: (answer, hl) => socket.emit("submit_answer", { answer, hl }),
    submitChainHL: (hl) => socket.emit("submit_answer", { hl }),
    nextRound: () => socket.emit("next_round"),
    playAgain: () => socket.emit("play_again"),
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  return useContext(GameContext);
}
