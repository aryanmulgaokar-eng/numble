const rooms = new Map();

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function createRoom(hostSocketId, hostName) {
  let code;
  do { code = generateCode(); } while (rooms.has(code));

  const room = {
    code,
    hostId: hostSocketId,
    phase: "LOBBY",
    players: [{ id: hostSocketId, name: hostName, emoji: "🎯", score: 0, submitted: false }],
    spectators: [],
    totalRounds: 7,
    roundNumber: 0,
    currentQuestion: null,
    correctAnswer: null,
    answers: {},
    roundScores: {},
    phaseDeadline: null,
    phaseTimer: null,
    // Public lobby
    isPublic: false,
    region: null,
    // Game mode
    gameMode: "standard",
    // Customizable settings (host can change in lobby)
    settings: {
      startLives: 3,
      regenThreshold: 500,  // 0 = disabled; pts to earn 1 life back
      questionTime: 15,     // seconds
      bombTime: 8,
      reactionTime: 10,
      chainTime: 15,
      chainHLBonus: 30,
      maxPlayers: 20,
    },
    // Phase timing (sent to clients for timer bars)
    phaseDuration: null,
    // Lives-based modes (bomb, reaction, chain)
    lives: {},
    eliminated: [],
    regenProgress: {},  // cumulative pts toward next life regen
    regenPlayers: [],   // players who regenned this round (for UI)
    // Bomb mode (turn-based puffer party style)
    bombHolder: null,
    bombSurvived: {},
    bombTyping: [],
    lastTurnResult: null,
    // Reaction mode
    zappedPlayers: [],
    // Chain mode
    chainHolder: null,
    chainPlayerOrder: [],
    chainPreviousAnswer: null,
    chainRevealPrevAnswer: null,
    chainHLChoices: {},
  };
  rooms.set(code, room);
  return room;
}

function findPlayer(room, socketId) {
  return room.players.find((p) => p.id === socketId) ?? null;
}

function getRoom(code) { return rooms.get(code) ?? null; }
function deleteRoom(code) { rooms.delete(code); }

module.exports = { rooms, createRoom, findPlayer, getRoom, deleteRoom };
