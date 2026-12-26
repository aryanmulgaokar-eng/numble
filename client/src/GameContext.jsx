import { createContext, useContext, useEffect, useState, useRef } from "react";
import { socket } from "./socket";

const GameContext = createContext(null);

function loadSavedSession() {
  try {
    const name = localStorage.getItem("tallyon_name");
    const emoji = localStorage.getItem("tallyon_emoji");
    const code = localStorage.getItem("tallyon_room_code");
    if (name && emoji && code) return { creds: { playerName: name, emoji }, code };
  } catch {}
  return null;
}

function clearSavedRoom() {
  try { localStorage.removeItem("tallyon_room_code"); } catch {}
}

export function GameProvider({ children }) {
  const [room, setRoom] = useState(null);
  const [selfId, setSelfId] = useState(socket.id ?? null);
  const [error, setError] = useState(null);
  const [connected, setConnected] = useState(socket.connected);

  // Credentials for reconnection — pre-loaded from localStorage for refresh recovery
  const savedSession = loadSavedSession();
  const credRef = useRef(savedSession?.creds ?? null);
  const roomCodeRef = useRef(savedSession?.code ?? null);
  // Set to true before an intentional leave so room_closed is not treated as an error
  const intentionalLeaveRef = useRef(false);
  // Track the room code we just left so any in-flight room_update for that
  // room is discarded — prevents a concurrent broadcast (e.g. another player
  // joining at the same instant) from overwriting the client's null room state.
  const leftRoomCodeRef = useRef(null);

  useEffect(() => {
    function onConnect() {
      setSelfId(socket.id);
      setConnected(true);
      if (credRef.current && roomCodeRef.current) {
        socket.emit("join_room", { roomCode: roomCodeRef.current, ...credRef.current });
      }
    }
    function onDisconnect() { setConnected(false); }
    function onRoomUpdate(data) {
      // If the update is for the room we just left, discard it — a concurrent
      // broadcast (another player joining at the same moment) can otherwise
      // overwrite the null we set during leaveRoom and lock the UI on the lobby.
      if (leftRoomCodeRef.current && data?.code === leftRoomCodeRef.current) {
        return;
      }
      leftRoomCodeRef.current = null;
      setRoom(data);
      setError(null);
      if (data?.code) {
        roomCodeRef.current = data.code;
        try { localStorage.setItem("tallyon_room_code", data.code); } catch {}
      }
    }
    function onError(msg) {
      setError(msg);
      if (typeof msg === "string" && msg.toLowerCase().includes("room not found")) {
        roomCodeRef.current = null;
        clearSavedRoom();
      }
    }
    function onKicked() {
      setRoom(null);
      credRef.current = null;
      roomCodeRef.current = null;
      clearSavedRoom();
      setError("You were removed from the lobby by the host.");
    }
    function onRenameOk({ name }) {
      if (credRef.current) credRef.current = { ...credRef.current, playerName: name };
      try { localStorage.setItem("tallyon_name", name); } catch {}
    }
    function onRoomClosed() {
      setRoom(null);
      credRef.current = null;
      roomCodeRef.current = null;
      clearSavedRoom();
      if (!intentionalLeaveRef.current) {
        setError("The host left — game ended.");
      }
      intentionalLeaveRef.current = false;
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room_update", onRoomUpdate);
    socket.on("error_message", onError);
    socket.on("kicked", onKicked);
    socket.on("rename_ok", onRenameOk);
    socket.on("room_closed", onRoomClosed);

    // Page Visibility API: reconnect immediately when tab comes back
    function onVisibilityChange() {
      if (document.visibilityState === "visible" && !socket.connected) {
        socket.connect();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room_update", onRoomUpdate);
      socket.off("error_message", onError);
      socket.off("kicked", onKicked);
      socket.off("rename_ok", onRenameOk);
      socket.off("room_closed", onRoomClosed);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const value = {
    room,
    selfId,
    error,
    connected,
    clearError: () => setError(null),
    createRoom: (playerName, emoji) => {
      credRef.current = { playerName, emoji };
      try { localStorage.setItem("tallyon_emoji", emoji); localStorage.setItem("tallyon_name", playerName); } catch {}
      socket.emit("create_room", { playerName, emoji });
    },
    joinRoom: (roomCode, playerName, emoji) => {
      credRef.current = { playerName, emoji };
      try { localStorage.setItem("tallyon_emoji", emoji); localStorage.setItem("tallyon_name", playerName); } catch {}
      socket.emit("join_room", { roomCode, playerName, emoji });
    },
    setRounds: (n) => socket.emit("set_rounds", { totalRounds: n }),
    setGameMode: (mode) => socket.emit("set_game_mode", { mode }),
    setPublic: (isPublic) => socket.emit("set_public", { isPublic }),
    setSettings: (settings) => socket.emit("set_settings", { settings }),
    setSpectator: (spectator) => socket.emit("set_spectator", { spectator }),
    kickPlayer: (playerId) => socket.emit("kick_player", { playerId }),
    renameSelf: (name) => socket.emit("rename", { name }),
    startGame: () => socket.emit("start_game"),
    leaveRoom: () => {
      intentionalLeaveRef.current = true;
      leftRoomCodeRef.current = roomCodeRef.current; // guard against stale room_update
      credRef.current = null;
      roomCodeRef.current = null;
      clearSavedRoom();
      socket.emit("leave_room");
      setRoom(null);
    },
    submitAnswer: (answer) => socket.emit("submit_answer", { answer }),
    signalBombTyping: (draft) => socket.emit("bomb_typing", { draft }),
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
