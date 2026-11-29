const { createRoom, findPlayer, getRoom, deleteRoom } = require("./rooms");
const { generateQuestion } = require("./questionGenerator");

const PHASES = {
  LOBBY: "LOBBY",
  GENERATING: "GENERATING",
  QUESTION: "QUESTION",
  REVEAL: "REVEAL",
  GAME_OVER: "GAME_OVER",
};

const QUESTION_DURATION_MS = 60000;
const REVEAL_DURATION_MS = 10000;

function calculateScore(guess, answer) {
  if (!isFinite(guess) || !isFinite(answer) || answer === 0) return 0;
  const percentOff = Math.abs(guess - answer) / Math.abs(answer);
  return Math.max(0, Math.round(100 * (1 - percentOff)));
}

function roomSnapshot(room, forPlayerId) {
  const showAnswer = room.phase === PHASES.REVEAL || room.phase === PHASES.GAME_OVER;
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    players: room.players,
    totalRounds: room.totalRounds,
    roundNumber: room.roundNumber,
    currentQuestion: room.currentQuestion,
    correctAnswer: showAnswer ? room.correctAnswer : null,
    answers: showAnswer ? room.answers : {},
    roundScores: showAnswer ? room.roundScores : {},
    phaseDeadline: room.phaseDeadline,
    myAnswer: room.answers[forPlayerId] ?? null,
    submitted: room.players.find((p) => p.id === forPlayerId)?.submitted ?? false,
  };
}

function broadcastRoomUpdate(io, room) {
  for (const player of room.players) {
    io.to(player.id).emit("room_update", roomSnapshot(room, player.id));
  }
}

module.exports = function registerSocketHandlers(io) {
  io.on("connection", (socket) => {
    function getMyRoom() {
      const code = socket.data?.roomCode;
      return code ? getRoom(code) : null;
    }

    function fail(msg) {
      socket.emit("error_message", msg);
    }

    // ── Lobby ──────────────────────────────────────────────────────────

    function safeEmoji(e) {
      if (typeof e !== "string") return "🎯";
      const trimmed = e.trim().slice(0, 8);
      return trimmed || "🎯";
    }

    socket.on("create_room", ({ playerName, emoji } = {}) => {
      const name = typeof playerName === "string" ? playerName.trim().slice(0, 20) : "";
      if (!name) return fail("Enter a name to create a room.");
      const room = createRoom(socket.id, name);
      room.players[0].emoji = safeEmoji(emoji);
      socket.join(room.code);
      socket.data.roomCode = room.code;
      broadcastRoomUpdate(io, room);
    });

    socket.on("join_room", ({ roomCode, playerName, emoji } = {}) => {
      const code = typeof roomCode === "string" ? roomCode.trim().toUpperCase() : "";
      const name = typeof playerName === "string" ? playerName.trim().slice(0, 20) : "";
      if (!name) return fail("Enter a name.");
      const room = getRoom(code);
      if (!room) return fail("Room not found — check the code.");
      if (room.phase !== PHASES.LOBBY) return fail("That game has already started.");
      if (room.players.length >= 20) return fail("Room is full.");
      if (room.players.find((p) => p.name.toLowerCase() === name.toLowerCase())) {
        return fail("That name is already taken.");
      }
      room.players.push({ id: socket.id, name, emoji: safeEmoji(emoji), score: 0, submitted: false });
      socket.join(room.code);
      socket.data.roomCode = room.code;
      broadcastRoomUpdate(io, room);
    });

    socket.on("set_rounds", ({ totalRounds } = {}) => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      const n = Number(totalRounds);
      if (!Number.isInteger(n) || n < 3 || n > 15) return;
      room.totalRounds = n;
      broadcastRoomUpdate(io, room);
    });

    socket.on("start_game", () => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      if (room.players.length < 2) return fail("Need at least 2 players to start.");
      startNextRound(room);
    });

    // ── Game loop ──────────────────────────────────────────────────────

    async function startNextRound(room) {
      room.roundNumber += 1;
      room.phase = PHASES.GENERATING;
      room.answers = {};
      room.roundScores = {};
      room.currentQuestion = null;
      room.correctAnswer = null;
      room.phaseDeadline = null;
      for (const p of room.players) p.submitted = false;
      broadcastRoomUpdate(io, room);

      let q;
      try {
        q = await generateQuestion();
      } catch {
        q = { question: "How many bones are in the adult human body?", answer: 206, unit: "bones", hint: "More than 100, less than 250" };
      }

      if (!getRoom(room.code)) return; // room was deleted while awaiting

      room.currentQuestion = { question: q.question, unit: q.unit, hint: q.hint };
      room.correctAnswer = q.answer;
      room.phase = PHASES.QUESTION;
      room.phaseDeadline = Date.now() + QUESTION_DURATION_MS;
      broadcastRoomUpdate(io, room);

      room.phaseTimer = setTimeout(() => {
        if (getRoom(room.code)?.phase === PHASES.QUESTION) {
          revealAnswers(room);
        }
      }, QUESTION_DURATION_MS);
    }

    function revealAnswers(room) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;

      // Fill null for anyone who didn't submit
      for (const p of room.players) {
        if (!(p.id in room.answers)) room.answers[p.id] = null;
      }

      // Score everyone
      room.roundScores = {};
      for (const p of room.players) {
        const guess = room.answers[p.id];
        const pts = guess !== null ? calculateScore(guess, room.correctAnswer) : 0;
        room.roundScores[p.id] = pts;
        p.score += pts;
      }

      room.phase = PHASES.REVEAL;
      room.phaseDeadline = Date.now() + REVEAL_DURATION_MS;
      broadcastRoomUpdate(io, room);

      room.phaseTimer = setTimeout(() => {
        if (!getRoom(room.code)) return;
        advanceAfterReveal(room);
      }, REVEAL_DURATION_MS);
    }

    function advanceAfterReveal(room) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
      if (room.roundNumber >= room.totalRounds) {
        room.phase = PHASES.GAME_OVER;
        room.phaseDeadline = null;
        broadcastRoomUpdate(io, room);
      } else {
        startNextRound(room);
      }
    }

    socket.on("submit_answer", ({ answer } = {}) => {
      const room = getMyRoom();
      if (!room || room.phase !== PHASES.QUESTION) return;
      const player = findPlayer(room, socket.id);
      if (!player || player.submitted) return;
      const num = Number(answer);
      if (!isFinite(num) || num < 0) return;
      player.submitted = true;
      room.answers[socket.id] = num;
      broadcastRoomUpdate(io, room);
      // Advance immediately if everyone submitted
      if (room.players.every((p) => p.submitted)) {
        revealAnswers(room);
      }
    });

    socket.on("next_round", () => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.REVEAL) return;
      advanceAfterReveal(room);
    });

    socket.on("play_again", () => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.GAME_OVER) return;
      clearTimeout(room.phaseTimer);
      room.phase = PHASES.LOBBY;
      room.roundNumber = 0;
      room.answers = {};
      room.roundScores = {};
      room.currentQuestion = null;
      room.correctAnswer = null;
      room.phaseDeadline = null;
      for (const p of room.players) {
        p.score = 0;
        p.submitted = false;
      }
      broadcastRoomUpdate(io, room);
    });

    socket.on("disconnect", () => {
      const room = getMyRoom();
      if (!room) return;
      room.players = room.players.filter((p) => p.id !== socket.id);
      if (room.players.length === 0) {
        clearTimeout(room.phaseTimer);
        deleteRoom(room.code);
        return;
      }
      if (room.hostId === socket.id) {
        room.hostId = room.players[0].id;
      }
      broadcastRoomUpdate(io, room);
    });
  });
};
