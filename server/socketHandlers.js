const { createRoom, findPlayer, getRoom, deleteRoom } = require("./rooms");
const { QUESTION_BANK, generateQuestionsForGame } = require("./questionGenerator");
const { regionFromHeaders } = require("./region");
const { isBadName } = require("./profanity");

const PHASES = {
  LOBBY: "LOBBY",
  GENERATING: "GENERATING",
  QUESTION: "QUESTION",
  REVEAL: "REVEAL",
  GAME_OVER: "GAME_OVER",
  BOMB_QUESTION: "BOMB_QUESTION",
  BOMB_REVEAL: "BOMB_REVEAL",
  REACT_QUESTION: "REACT_QUESTION",
  REACT_REVEAL: "REACT_REVEAL",
  CHAIN_QUESTION: "CHAIN_QUESTION",
  CHAIN_REVEAL: "CHAIN_REVEAL",
};

const REVEAL_PHASES = new Set([
  PHASES.REVEAL, PHASES.GAME_OVER,
  PHASES.BOMB_REVEAL, PHASES.REACT_REVEAL, PHASES.CHAIN_REVEAL,
]);

// Reveal auto-advance durations (not user-configurable)
const REVEAL_DURATION_MS = 10000;
const BOMB_REVEAL_MS     = 2500;
const REACT_REVEAL_MS    = 10000;
const CHAIN_REVEAL_MS    = 8000;

function calculateScore(guess, answer) {
  if (!isFinite(guess) || !isFinite(answer) || answer === 0) return 0;
  const pctOff = Math.abs(guess - answer) / Math.abs(answer);
  if (pctOff > 2) return 0;
  return Math.max(1, Math.round(100 * Math.pow(1 - pctOff / 2, 2)));
}

// Pre-fetch a batch of AI questions into room.questionPool in the background.
async function prefetchQuestions(room, count = 40) {
  try {
    const qs = await generateQuestionsForGame(count);
    if (!room.questionPool) room.questionPool = [];
    const used = room.usedQuestions || new Set();
    for (const q of qs) {
      if (!used.has(q.question)) room.questionPool.push(q);
    }
  } catch {}
}

function pickQuestion(room) {
  if (!room.usedQuestions) room.usedQuestions = new Set();
  if (!room.questionPool) room.questionPool = [];

  // Prefer AI-generated pool (richer variety), fall back to static bank
  const aiAvail   = room.questionPool.filter(q => !room.usedQuestions.has(q.question));
  const statAvail = QUESTION_BANK.filter(q => !room.usedQuestions.has(q.question));
  const available = aiAvail.length > 0 ? aiAvail : statAvail;

  let pool;
  if (available.length === 0) {
    // Exhausted everything — only reset the static bank's used flags
    for (const q of QUESTION_BANK) room.usedQuestions.delete(q.question);
    pool = QUESTION_BANK;
  } else {
    pool = available;
  }

  const q = pool[Math.floor(Math.random() * pool.length)];
  room.usedQuestions.add(q.question);

  // Keep AI pool stocked: replenish when fewer than 15 unused remain
  if (aiAvail.length < 15) {
    prefetchQuestions(room, 40).catch(() => {});
  }

  return q;
}

function roomSnapshot(room, forPlayerId) {
  const showAnswer = REVEAL_PHASES.has(room.phase);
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
    phaseDuration: room.phaseDuration ?? null,
    myAnswer: room.answers[forPlayerId] ?? null,
    submitted: room.players.find((p) => p.id === forPlayerId)?.submitted ?? false,
    // Mode fields
    gameMode: room.gameMode || "standard",
    lives: room.lives || {},
    eliminated: room.eliminated || [],
    activePlayerCount: (room.players || []).filter(p => !(room.eliminated || []).includes(p.id) && !p.disconnected).length,
    // Bomb mode (turn-based puffer party)
    bombHolder: room.bombHolder ?? null,
    isBombHolder: forPlayerId === room.bombHolder,
    bombSurvived: room.bombSurvived ?? {},
    bombTyping: room.bombTyping ?? [],
    bombDrafts: room.bombDrafts ?? {},
    lastTurnResult: room.lastTurnResult ?? null,
    // Reaction mode
    zappedPlayers: showAnswer ? (room.zappedPlayers || []) : [],
    // Public lobby
    isPublic: room.isPublic || false,
    region: room.region ?? null,
    // Chain mode
    chainHolder: room.chainHolder ?? null,
    chainPreviousAnswer: room.chainPreviousAnswer ?? null,
    chainPreviousUnit: room.chainPreviousUnit ?? null,
    chainRevealPrevAnswer: room.chainRevealPrevAnswer ?? null,
    chainRevealPrevUnit: room.chainRevealPrevUnit ?? null,
    chainHLChoices: showAnswer ? (room.chainHLChoices || {}) : { [forPlayerId]: room.chainHLChoices?.[forPlayerId] ?? null },
    isChainHolder: forPlayerId === room.chainHolder,
    myChainHL: room.chainHLChoices?.[forPlayerId] ?? null,
    // Settings & regen
    settings: room.settings || {},
    regenProgress: room.regenProgress || {},
    regenSegments: room.regenSegments || {},
    regenPlayers: room.regenPlayers || [],
    // Session record (multi-game win/loss tracking)
    sessionRecord: room.sessionRecord || {},
    // Spectators
    spectators: (room.spectators || []).map(s => ({ id: s.id, name: s.name, emoji: s.emoji })),
    isSpectator: !(room.players || []).find(p => p.id === forPlayerId),
  };
}

module.exports = function registerSocketHandlers(io) {

  function broadcastRoomUpdate(room) {
    for (const player of room.players) {
      if (!player.disconnected) io.to(player.id).emit("room_update", roomSnapshot(room, player.id));
    }
    for (const spec of (room.spectators || [])) {
      io.to(spec.id).emit("room_update", roomSnapshot(room, spec.id));
    }
  }

  // ── Lives helpers ──────────────────────────────────────────────────────

  function initLives(room) {
    const startLives = room.settings?.startLives ?? 3;
    room.lives = {};
    room.eliminated = [];
    room.regenProgress = {};
    room.regenSegments = {};
    room.regenPlayers = [];
    for (const p of room.players) {
      room.lives[p.id] = startLives;
      room.regenProgress[p.id] = 0;
      room.regenSegments[p.id] = [];
    }
  }

  function activePlayers(room) {
    return room.players.filter(p => !(room.eliminated || []).includes(p.id) && !p.disconnected);
  }

  // Transfer all id-keyed room state from oldId to newId (reconnection)
  function transferPlayerId(room, oldId, newId) {
    const maps = ["lives","regenProgress","regenSegments","answers","roundScores","bombSurvived","chainHLChoices","sessionRecord"];
    for (const key of maps) {
      if (room[key] && oldId in room[key]) { room[key][newId] = room[key][oldId]; delete room[key][oldId]; }
    }
    for (const arr of ["eliminated","bombTyping","regenPlayers","zappedPlayers"]) {
      if (room[arr]) { const i = room[arr].indexOf(oldId); if (i !== -1) room[arr][i] = newId; }
    }
    if (room.bombHolder === oldId) room.bombHolder = newId;
    if (room.chainHolder === oldId) room.chainHolder = newId;
  }

  function loseLife(room, playerId) {
    if (room.lives[playerId] === undefined) return false;
    room.lives[playerId] = Math.max(0, room.lives[playerId] - 1);
    if (room.lives[playerId] === 0) {
      if (!room.eliminated.includes(playerId)) room.eliminated.push(playerId);
      return true; // eliminated
    }
    return false;
  }

  // Add points to a player's score and check for life regen
  function addPoints(room, playerId, pts) {
    if (!pts || pts <= 0) return;
    const player = room.players.find(p => p.id === playerId);
    if (!player) return;
    player.score += pts;

    const threshold = room.settings?.regenThreshold ?? 500;
    if (threshold <= 0 || !room.lives || room.lives[playerId] === undefined) return;

    room.regenProgress[playerId] = (room.regenProgress[playerId] || 0) + pts;
    if (!room.regenSegments) room.regenSegments = {};
    if (!room.regenSegments[playerId]) room.regenSegments[playerId] = [];
    room.regenSegments[playerId].push(pts);
    const maxLives = room.settings?.startLives ?? 3;

    if (room.lives[playerId] > 0 && room.lives[playerId] < maxLives && room.regenProgress[playerId] >= threshold) {
      room.lives[playerId] += 1;
      room.regenProgress[playerId] = 0;
      room.regenSegments[playerId] = [];
      if (!room.regenPlayers) room.regenPlayers = [];
      if (!room.regenPlayers.includes(playerId)) room.regenPlayers.push(playerId);
    }
  }

  function endGame(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    room.phase = PHASES.GAME_OVER;
    room.phaseDeadline = null;
    room.phaseDuration = null;

    // ── Update session record ──────────────────────────────────────────────
    if (!room.sessionRecord) room.sessionRecord = {};
    const activeFinal = room.players.filter(p => !(room.eliminated || []).includes(p.id) && !p.disconnected);
    const isLifeMode = !!(room.gameMode && room.gameMode !== "standard");

    let winnerIds = new Set();
    let isDraw = false;

    if (isLifeMode) {
      if (activeFinal.length === 0) {
        isDraw = true;
      } else if (activeFinal.length === 1) {
        winnerIds.add(activeFinal[0].id);
      } else {
        // Multiple survivors (rounds exhausted): highest scorer wins; tie → draw
        const topSurvivorScore = Math.max(...activeFinal.map(p => p.score || 0));
        const tied = activeFinal.filter(p => (p.score || 0) >= topSurvivorScore);
        if (topSurvivorScore === 0 || tied.length > 1) isDraw = true;
        else winnerIds.add(tied[0].id);
      }
    } else {
      const topScore = Math.max(0, ...room.players.filter(p => !p.disconnected).map(p => p.score || 0));
      if (topScore === 0) {
        isDraw = true;
      } else {
        room.players.filter(p => !p.disconnected && (p.score || 0) >= topScore).forEach(p => winnerIds.add(p.id));
      }
    }

    for (const p of room.players) {
      if (!room.sessionRecord[p.id]) room.sessionRecord[p.id] = { name: p.name, wins: 0, losses: 0, draws: 0, games: 0 };
      room.sessionRecord[p.id].name = p.name;
      room.sessionRecord[p.id].games += 1;
      if (isDraw) room.sessionRecord[p.id].draws = (room.sessionRecord[p.id].draws || 0) + 1;
      else if (winnerIds.has(p.id)) room.sessionRecord[p.id].wins += 1;
      else room.sessionRecord[p.id].losses += 1;
    }
    broadcastRoomUpdate(room);
  }

  // ── Standard mode ─────────────────────────────────────────────────────

  async function startNextRound(room) {
    room.roundNumber += 1;
    room.phase = PHASES.GENERATING;
    room.answers = {};
    room.roundScores = {};
    room.currentQuestion = null;
    room.correctAnswer = null;
    room.phaseDuration = null;
    room.phaseDeadline = null;
    room.regenPlayers = [];
    for (const p of room.players) p.submitted = false;
    broadcastRoomUpdate(room);

    const q = pickQuestion(room);

    if (!getRoom(room.code)) return;

    room.currentQuestion = { question: q.question, unit: q.unit, hint: q.hint };
    room.correctAnswer = q.answer;
    room.phase = PHASES.QUESTION;
    const qMs = (room.settings?.questionTime ?? 15) * 1000;
    room.phaseDuration = qMs;
    room.phaseDeadline = Date.now() + qMs;
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.QUESTION) revealAnswers(room);
    }, qMs);
  }

  function revealAnswers(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    for (const p of room.players) {
      if (!(p.id in room.answers)) room.answers[p.id] = null;
    }
    room.roundScores = {};
    for (const p of room.players) {
      const guess = room.answers[p.id];
      const pts = guess !== null ? calculateScore(guess, room.correctAnswer) : 0;
      room.roundScores[p.id] = pts;
      addPoints(room, p.id, pts);
    }
    room.phase = PHASES.REVEAL;
    room.phaseDuration = REVEAL_DURATION_MS;
    room.phaseDeadline = Date.now() + REVEAL_DURATION_MS;
    broadcastRoomUpdate(room);
    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.REVEAL) advanceAfterReveal(room);
    }, REVEAL_DURATION_MS);
  }

  function advanceAfterReveal(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    if (room.roundNumber >= room.totalRounds) {
      endGame(room);
    } else {
      startNextRound(room);
    }
  }

  // ── Bomb mode (turn-based clockwise puffer party) ──────────────────────
  // Players take turns clockwise, each with their OWN question and their
  // own timer. Retries allowed within the timer (< 20 pts = rejected).
  // Survive = hit ≥ 20 pts before time runs out.
  // Fail    = timer expires → lose a life.
  // After each turn a 2.5s BOMB_REVEAL shows the result, then next player.
  // Last player standing wins.

  function nextBombHolder(room) {
    const active = activePlayers(room);
    if (!active.length) return null;
    if (!room.bombHolder) return active[0].id;
    const idx = active.findIndex(p => p.id === room.bombHolder);
    return active[(idx === -1 ? 0 : idx + 1) % active.length].id;
  }

  function startBombRound(room) {
    room.roundNumber += 1;
    room.answers = {};
    room.roundScores = {};
    room.bombSurvived = {};
    room.bombTyping = [];
    room.bombDrafts = {};
    room.regenPlayers = [];

    const active = activePlayers(room);
    if (active.length <= 1) {
      endGame(room);
      return;
    }

    room.bombHolder = nextBombHolder(room);

    const q = pickQuestion(room);
    room.currentQuestion = { question: q.question, unit: q.unit };
    room.correctAnswer = q.answer;
    room.phase = PHASES.BOMB_QUESTION;
    const bombMs = (room.settings?.bombTime ?? 8) * 1000;
    room.phaseDuration = bombMs;
    room.phaseDeadline = Date.now() + bombMs;

    for (const p of room.players) {
      p.submitted = room.eliminated.includes(p.id) || p.id !== room.bombHolder;
    }
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.BOMB_QUESTION) revealBombTurn(room, false);
    }, bombMs);
  }

  // Called when the holder's turn ends (succeeded = hit threshold, false = timed out)
  function revealBombTurn(room, succeeded) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    room.bombTyping = [];
    room.bombDrafts = {};

    const holder = room.bombHolder;

    if (succeeded) {
      room.lastTurnResult = { playerId: holder, survived: true, pts: room.roundScores[holder] ?? 0 };
    } else {
      if (holder) loseLife(room, holder);
      room.lastTurnResult = { playerId: holder, survived: false, pts: 0 };
    }

    room.phase = PHASES.BOMB_REVEAL;
    room.phaseDuration = BOMB_REVEAL_MS;
    room.phaseDeadline = Date.now() + BOMB_REVEAL_MS;
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.BOMB_REVEAL) advanceBombAfterReveal(room);
    }, BOMB_REVEAL_MS);
  }

  function advanceBombAfterReveal(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    const active = activePlayers(room);
    if (active.length <= 1) {
      endGame(room);
    } else {
      startBombRound(room);
    }
  }

  // ── Reaction mode ──────────────────────────────────────────────────────

  function startReactionRound(room) {
    room.roundNumber += 1;
    room.answers = {};
    room.roundScores = {};
    room.zappedPlayers = [];
    room.regenPlayers = [];

    const active = activePlayers(room);
    if (active.length <= 1 || room.roundNumber > room.totalRounds) {
      endGame(room);
      return;
    }

    const q = pickQuestion(room);
    room.currentQuestion = { question: q.question, unit: q.unit, hint: q.hint };
    room.correctAnswer = q.answer;
    room.phase = PHASES.REACT_QUESTION;
    const reactMs = (room.settings?.reactionTime ?? 10) * 1000;
    room.phaseDuration = reactMs;
    room.phaseDeadline = Date.now() + reactMs;

    for (const p of room.players) {
      p.submitted = room.eliminated.includes(p.id);
    }
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.REACT_QUESTION) revealReactionAnswers(room);
    }, reactMs);
  }

  function revealReactionAnswers(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;

    const active = activePlayers(room);
    for (const p of active) {
      if (!(p.id in room.answers)) room.answers[p.id] = null;
    }

    room.roundScores = {};
    for (const p of active) {
      const guess = room.answers[p.id];
      const pts = guess !== null ? calculateScore(guess, room.correctAnswer) : 0;
      room.roundScores[p.id] = pts;
      addPoints(room, p.id, pts);
    }

    // Zap lowest scorer(s), skip if everyone tied
    const answered = active.filter(p => room.answers[p.id] !== null);
    if (answered.length > 1) {
      const lowestScore = Math.min(...answered.map(p => room.roundScores[p.id]));
      const lowestGroup = answered.filter(p => room.roundScores[p.id] === lowestScore);
      const allTied = lowestGroup.length === answered.length;
      if (!allTied) {
        room.zappedPlayers = lowestGroup.map(p => p.id);
        for (const id of room.zappedPlayers) loseLife(room, id);
      }
    }

    room.phase = PHASES.REACT_REVEAL;
    room.phaseDuration = REACT_REVEAL_MS;
    room.phaseDeadline = Date.now() + REACT_REVEAL_MS;
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.REACT_REVEAL) advanceReactionAfterReveal(room);
    }, REACT_REVEAL_MS);
  }

  function advanceReactionAfterReveal(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    const active = activePlayers(room);
    if (active.length <= 1 || room.roundNumber >= room.totalRounds) {
      endGame(room);
    } else {
      startReactionRound(room);
    }
  }

  // ── Chain mode ──────────────────────────────────────────────────────────

  function nextChainHolder(room) {
    const active = activePlayers(room);
    if (!active.length) return null;
    if (!room.chainHolder) return active[0].id;
    const idx = active.findIndex(p => p.id === room.chainHolder);
    return active[(idx + 1) % active.length].id;
  }

  function startChainRound(room) {
    room.roundNumber += 1;
    room.answers = {};
    room.roundScores = {};
    room.chainHLChoices = {};
    room.zappedPlayers = [];
    room.regenPlayers = [];

    const active = activePlayers(room);
    if (active.length <= 1 || room.roundNumber > room.totalRounds) {
      endGame(room);
      return;
    }

    room.chainHolder = nextChainHolder(room);

    const q = pickQuestion(room);
    room.currentQuestion = { question: q.question, unit: q.unit, hint: q.hint };
    room.correctAnswer = q.answer;
    room.phase = PHASES.CHAIN_QUESTION;
    const chainMs = (room.settings?.chainTime ?? 15) * 1000;
    room.phaseDuration = chainMs;
    room.phaseDeadline = Date.now() + chainMs;

    // On round 1, non-holders have nothing to predict — pre-mark them submitted
    const isRound1 = room.chainPreviousAnswer === null;
    for (const p of room.players) {
      if (room.eliminated.includes(p.id)) {
        p.submitted = true;
      } else if (isRound1 && p.id !== room.chainHolder) {
        p.submitted = true;
      } else {
        p.submitted = false;
      }
    }
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.CHAIN_QUESTION) revealChainAnswer(room);
    }, chainMs);
  }

  function revealChainAnswer(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;

    const active = activePlayers(room);
    const holder = room.chainHolder;

    if (holder && !(holder in room.answers)) room.answers[holder] = null;

    room.roundScores = {};
    if (holder) {
      const guess = room.answers[holder];
      const pts = guess !== null ? calculateScore(guess, room.correctAnswer) : 0;
      room.roundScores[holder] = pts;
      addPoints(room, holder, pts);
    }

    if (room.chainPreviousAnswer !== null) {
      const isHigher = room.correctAnswer > room.chainPreviousAnswer;
      const hlBonus = room.settings?.chainHLBonus ?? 30;

      for (const p of active) {
        const hl = room.chainHLChoices[p.id];
        if (!hl) continue;
        const correct = (hl === "H" && isHigher) || (hl === "L" && !isHigher);
        if (correct) {
          room.roundScores[p.id] = (room.roundScores[p.id] || 0) + hlBonus;
          addPoints(room, p.id, hlBonus);
        } else {
          room.zappedPlayers.push(p.id);
          loseLife(room, p.id);
        }
      }
    }

    room.chainRevealPrevAnswer = room.chainPreviousAnswer;
    room.chainRevealPrevUnit = room.chainPreviousUnit;
    room.chainPreviousAnswer = room.correctAnswer;
    room.chainPreviousUnit = room.currentQuestion?.unit ?? null;

    room.phase = PHASES.CHAIN_REVEAL;
    room.phaseDuration = CHAIN_REVEAL_MS;
    room.phaseDeadline = Date.now() + CHAIN_REVEAL_MS;
    broadcastRoomUpdate(room);

    room.phaseTimer = setTimeout(() => {
      if (getRoom(room.code)?.phase === PHASES.CHAIN_REVEAL) advanceChainAfterReveal(room);
    }, CHAIN_REVEAL_MS);
  }

  function advanceChainAfterReveal(room) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
    const active = activePlayers(room);
    if (active.length <= 1 || room.roundNumber >= room.totalRounds) {
      endGame(room);
    } else {
      startChainRound(room);
    }
  }

  // ── Socket handlers ────────────────────────────────────────────────────

  io.on("connection", (socket) => {
    function getMyRoom() {
      const code = socket.data?.roomCode;
      return code ? getRoom(code) : null;
    }

    function fail(msg) {
      socket.emit("error_message", msg);
    }

    function safeEmoji(e) {
      if (typeof e !== "string") return "🎯";
      const trimmed = e.trim().slice(0, 8);
      return trimmed || "🎯";
    }

    socket.on("create_room", ({ playerName, emoji } = {}) => {
      const name = typeof playerName === "string" ? playerName.trim().slice(0, 20) : "";
      if (!name) return fail("Enter a name to create a room.");
      if (isBadName(name)) return fail("That name isn't allowed — please pick another.");
      const room = createRoom(socket.id, name);
      room.players[0].emoji = safeEmoji(emoji);
      room.region = regionFromHeaders(socket.handshake.headers);
      socket.join(room.code);
      socket.data.roomCode = room.code;
      broadcastRoomUpdate(room);
    });

    socket.on("join_room", ({ roomCode, playerName, emoji } = {}) => {
      const code = typeof roomCode === "string" ? roomCode.trim().toUpperCase() : "";
      const name = typeof playerName === "string" ? playerName.trim().slice(0, 20) : "";
      if (!name) return fail("Enter a name.");
      const room = getRoom(code);
      if (!room) return fail("Room not found — check the code.");

      // ── Reconnection: same name, was in room, marked disconnected ──
      const wasPlayer = room.players.find(p => p.name.toLowerCase() === name.toLowerCase() && p.disconnected);
      if (wasPlayer) {
        clearTimeout(wasPlayer.disconnectTimer);
        const oldId = wasPlayer.id;
        wasPlayer.id = socket.id;
        wasPlayer.disconnected = false;
        delete wasPlayer.disconnectTimer;
        transferPlayerId(room, oldId, socket.id);
        socket.join(room.code);
        socket.data.roomCode = room.code;
        socket.data.isSpectator = false;
        broadcastRoomUpdate(room);
        return;
      }

      // ── Mid-game join: become spectator ──
      if (room.phase !== PHASES.LOBBY) {
        if ((room.spectators || []).find(s => s.name.toLowerCase() === name.toLowerCase())) {
          return fail("That name is already taken.");
        }
        if (!room.spectators) room.spectators = [];
        room.spectators.push({ id: socket.id, name, emoji: safeEmoji(emoji) });
        socket.join(room.code);
        socket.data.roomCode = room.code;
        socket.data.isSpectator = true;
        broadcastRoomUpdate(room);
        return;
      }

      // ── Normal lobby join ──
      if (room.players.length >= (room.settings?.maxPlayers ?? 20)) return fail("Room is full.");
      if (room.players.find((p) => p.name.toLowerCase() === name.toLowerCase())) {
        return fail("That name is already taken.");
      }
      if (isBadName(name)) return fail("That name isn't allowed — please pick another.");
      room.players.push({ id: socket.id, name, emoji: safeEmoji(emoji), score: 0, submitted: false });
      socket.join(room.code);
      socket.data.roomCode = room.code;
      socket.data.isSpectator = false;
      broadcastRoomUpdate(room);
    });

    socket.on("set_rounds", ({ totalRounds } = {}) => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      const n = Number(totalRounds);
      if (!Number.isInteger(n) || n < 3 || n > 15) return;
      room.totalRounds = n;
      broadcastRoomUpdate(room);
    });

    socket.on("set_game_mode", ({ mode } = {}) => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      if (!["standard", "bomb", "reaction", "chain"].includes(mode)) return;
      room.gameMode = mode;
      broadcastRoomUpdate(room);
    });

    socket.on("set_public", ({ isPublic } = {}) => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId) return;
      room.isPublic = Boolean(isPublic);
      broadcastRoomUpdate(room);
    });

    // Toggle spectator mode (lobby only — mid-game joiners are auto-spectators)
    socket.on("set_spectator", ({ spectator } = {}) => {
      const room = getMyRoom();
      if (!room || room.phase !== PHASES.LOBBY) return;
      if (!room.spectators) room.spectators = [];

      const asPlayer = room.players.find(p => p.id === socket.id);
      const asSpec   = room.spectators.find(s => s.id === socket.id);

      if (spectator && asPlayer) {
        // Player → spectator
        room.players = room.players.filter(p => p.id !== socket.id);
        room.spectators.push({ id: socket.id, name: asPlayer.name, emoji: asPlayer.emoji });
        socket.data.isSpectator = true;
        if (room.hostId === socket.id) room.hostId = room.players[0]?.id ?? null;
      } else if (!spectator && asSpec) {
        // Spectator → player
        if (room.players.length >= (room.settings?.maxPlayers ?? 20)) return;
        room.spectators = room.spectators.filter(s => s.id !== socket.id);
        room.players.push({ id: socket.id, name: asSpec.name, emoji: asSpec.emoji, score: 0, submitted: false });
        socket.data.isSpectator = false;
        if (!room.hostId) room.hostId = socket.id;
      }
      broadcastRoomUpdate(room);
    });

    socket.on("kick_player", ({ playerId } = {}) => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      if (!playerId || playerId === socket.id) return; // can't kick yourself
      const target = room.players.find(p => p.id === playerId);
      if (!target) return;
      room.players = room.players.filter(p => p.id !== playerId);
      io.to(playerId).emit("kicked"); // client handles by clearing room state
      broadcastRoomUpdate(room);
    });

    socket.on("rename", ({ name } = {}) => {
      const room = getMyRoom();
      if (!room) return;
      const newName = typeof name === "string" ? name.trim().slice(0, 20) : "";
      if (!newName) return fail("Name can't be empty.");
      if (isBadName(newName)) return fail("That name isn't allowed — please pick another.");
      // Check taken by another player (not self)
      const taken = room.players.find(p => p.id !== socket.id && p.name.toLowerCase() === newName.toLowerCase());
      if (taken) return fail("That name is already taken.");
      const player = room.players.find(p => p.id === socket.id);
      if (!player) return;
      player.name = newName;
      socket.emit("rename_ok", { name: newName }); // client updates credRef
      broadcastRoomUpdate(room);
    });

    socket.on("set_settings", ({ settings } = {}) => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      if (typeof settings !== "object" || settings === null) return;

      const s = room.settings;
      if (Number.isInteger(settings.startLives))       s.startLives      = Math.min(5, Math.max(1, settings.startLives));
      if (typeof settings.regenThreshold === "number") s.regenThreshold  = Math.min(1000, Math.max(0, Math.round(settings.regenThreshold)));
      if (typeof settings.questionTime === "number")   s.questionTime    = Math.min(20, Math.max(5, Math.round(settings.questionTime)));
      if (typeof settings.bombTime === "number")       s.bombTime        = Math.min(30, Math.max(5, Math.round(settings.bombTime)));
      if (typeof settings.reactionTime === "number")   s.reactionTime    = Math.min(15, Math.max(5, Math.round(settings.reactionTime)));
      if (typeof settings.chainTime === "number")      s.chainTime       = Math.min(30, Math.max(5, Math.round(settings.chainTime)));
      if (typeof settings.chainHLBonus === "number")   s.chainHLBonus    = Math.min(100, Math.max(10, Math.round(settings.chainHLBonus)));
      if (Number.isInteger(settings.maxPlayers))       s.maxPlayers      = Math.min(20, Math.max(2, settings.maxPlayers));

      broadcastRoomUpdate(room);
    });

    socket.on("start_game", () => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.LOBBY) return;
      if (room.players.length < 2) return fail("Need at least 2 players to start.");

      if (room.gameMode === "bomb" || room.gameMode === "reaction" || room.gameMode === "chain") {
        initLives(room);
      }

      // Fire-and-forget: pre-load AI questions into pool before game begins
      room.questionPool = [];
      room.usedQuestions = new Set();
      prefetchQuestions(room, 50).catch(() => {});

      if (room.gameMode === "bomb") {
        room.bombHolder = null;
        room.bombSurvived = {};
        room.bombTyping = [];
        room.lastTurnResult = null;
        startBombRound(room);
      } else if (room.gameMode === "reaction") {
        startReactionRound(room);
      } else if (room.gameMode === "chain") {
        room.chainHolder = null;
        room.chainPreviousAnswer = null;
        startChainRound(room);
      } else {
        startNextRound(room);
      }
    });

    socket.on("submit_answer", ({ answer, hl } = {}) => {
      const room = getMyRoom();
      if (!room) return;
      const player = findPlayer(room, socket.id);
      if (!player || player.submitted) return;

      if (room.phase === PHASES.QUESTION) {
        const num = Number(answer);
        if (!isFinite(num)) return;
        player.submitted = true;
        room.answers[socket.id] = num;
        broadcastRoomUpdate(room);
        if (room.players.every(p => p.submitted)) revealAnswers(room);

      } else if (room.phase === PHASES.BOMB_QUESTION) {
        // Turn-based: only the current holder can submit, retries allowed
        if (socket.id !== room.bombHolder) return;
        if (room.bombSurvived?.[socket.id]) return;
        const num = Number(answer);
        if (!isFinite(num)) return;

        room.bombTyping = (room.bombTyping || []).filter(id => id !== socket.id);
        const pts = calculateScore(num, room.correctAnswer);
        room.answers[socket.id] = num;
        room.roundScores[socket.id] = pts;

        socket.emit("bomb_attempt_result", { score: pts, survived: pts >= 20 });

        if (pts >= 20) {
          if (!room.bombSurvived) room.bombSurvived = {};
          room.bombSurvived[socket.id] = true;
          addPoints(room, socket.id, pts);
          player.submitted = true;
          revealBombTurn(room, true);
        } else {
          broadcastRoomUpdate(room);
        }

      } else if (room.phase === PHASES.REACT_QUESTION) {
        if (room.eliminated.includes(socket.id)) return;
        const num = Number(answer);
        if (!isFinite(num)) return;
        player.submitted = true;
        room.answers[socket.id] = num;
        broadcastRoomUpdate(room);
        const active = activePlayers(room);
        if (active.every(p => p.submitted)) revealReactionAnswers(room);

      } else if (room.phase === PHASES.CHAIN_QUESTION) {
        if (room.eliminated.includes(socket.id)) return;

        if (socket.id === room.chainHolder) {
          const num = Number(answer);
          if (!isFinite(num)) return;
          room.answers[socket.id] = num;
          if (hl === "H" || hl === "L") room.chainHLChoices[socket.id] = hl;
        } else {
          if (hl !== "H" && hl !== "L") return;
          room.chainHLChoices[socket.id] = hl;
        }

        player.submitted = true;
        broadcastRoomUpdate(room);
        const active = activePlayers(room);
        if (active.every(p => p.submitted)) revealChainAnswer(room);
      }
    });

    socket.on("next_round", () => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId) return;
      if (room.phase === PHASES.REVEAL)       advanceAfterReveal(room);
      else if (room.phase === PHASES.BOMB_REVEAL)  advanceBombAfterReveal(room);
      else if (room.phase === PHASES.REACT_REVEAL) advanceReactionAfterReveal(room);
      else if (room.phase === PHASES.CHAIN_REVEAL) advanceChainAfterReveal(room);
    });

    socket.on("play_again", () => {
      const room = getMyRoom();
      if (!room || socket.id !== room.hostId || room.phase !== PHASES.GAME_OVER) return;
      clearTimeout(room.phaseTimer);
      // Reset game state; keep settings, gameMode, totalRounds, isPublic
      room.phase = PHASES.LOBBY;
      room.roundNumber = 0;
      room.answers = {};
      room.roundScores = {};
      room.currentQuestion = null;
      room.correctAnswer = null;
      room.phaseDuration = null;
      room.phaseDeadline = null;
      room.lives = {};
      room.eliminated = [];
      room.regenProgress = {};
      room.regenSegments = {};
      room.regenPlayers = [];
      room.bombHolder = null;
      room.bombSurvived = {};
      room.bombTyping = [];
      room.bombDrafts = {};
      room.usedQuestions = new Set();
      room.questionPool = [];
      room.lastTurnResult = null;
      room.zappedPlayers = [];
      room.chainHolder = null;
      room.chainPreviousAnswer = null;
      room.chainPreviousUnit = null;
      room.chainRevealPrevAnswer = null;
      room.chainRevealPrevUnit = null;
      room.chainHLChoices = {};
      // Spectators stay as spectators; they can join explicitly via set_spectator
      for (const p of room.players) {
        p.score = 0;
        p.submitted = false;
        p.disconnected = false;
      }
      broadcastRoomUpdate(room);
    });

    socket.on("bomb_typing", ({ draft } = {}) => {
      const room = getMyRoom();
      if (!room || room.phase !== PHASES.BOMB_QUESTION) return;
      if (room.eliminated.includes(socket.id) || room.bombSurvived?.[socket.id]) return;
      if (!room.bombTyping) room.bombTyping = [];
      if (!room.bombTyping.includes(socket.id)) room.bombTyping.push(socket.id);
      if (!room.bombDrafts) room.bombDrafts = {};
      room.bombDrafts[socket.id] = typeof draft === "string" ? draft.slice(0, 30) : "";
      broadcastRoomUpdate(room);
    });

    socket.on("leave_room", () => {
      const room = getMyRoom();
      if (!room) return;
      const specIdx = (room.spectators || []).findIndex(s => s.id === socket.id);
      if (specIdx !== -1) {
        room.spectators.splice(specIdx, 1);
        broadcastRoomUpdate(room);
        return;
      }
      room.players = room.players.filter(p => p.id !== socket.id);
      if (room.players.length === 0) { io.to(room.code).emit("room_closed"); clearTimeout(room.phaseTimer); deleteRoom(room.code); return; }
      if (room.hostId === socket.id) room.hostId = room.players[0].id;
      socket.leave(room.code);
      delete socket.data.roomCode;
      broadcastRoomUpdate(room);
    });

    socket.on("disconnect", () => {
      const room = getMyRoom();
      if (!room) return;

      // ── Spectator disconnect: remove immediately ──
      const specIdx = (room.spectators || []).findIndex(s => s.id === socket.id);
      if (specIdx !== -1) {
        room.spectators.splice(specIdx, 1);
        broadcastRoomUpdate(room);
        return;
      }

      const player = room.players.find(p => p.id === socket.id);
      if (!player) return;

      // ── Lobby disconnect: short grace period to allow page-refresh reconnect ──
      if (room.phase === PHASES.LOBBY) {
        player.disconnected = true;
        if (room.hostId === socket.id) {
          const next = room.players.find(p => p.id !== socket.id && !p.disconnected);
          if (next) room.hostId = next.id;
        }
        broadcastRoomUpdate(room);
        player.disconnectTimer = setTimeout(() => {
          const r = getRoom(room.code);
          if (!r) return;
          const p2 = r.players.find(pl => pl.id === socket.id && pl.disconnected);
          if (!p2) return; // already reconnected
          r.players = r.players.filter(pl => pl.id !== socket.id);
          if (r.players.length === 0) { io.to(r.code).emit("room_closed"); clearTimeout(r.phaseTimer); deleteRoom(r.code); return; }
          if (r.hostId === socket.id) r.hostId = r.players.find(pl => !pl.disconnected)?.id ?? r.players[0]?.id;
          broadcastRoomUpdate(r);
        }, 3000);
        return;
      }

      // ── In-game disconnect: soft disconnect with 60s grace period ──
      player.disconnected = true;

      // Reassign host immediately if needed
      if (room.hostId === socket.id) {
        const next = room.players.find(p => p.id !== socket.id && !p.disconnected);
        if (next) room.hostId = next.id;
      }

      // Advance phase-specific logic (treat as forfeit for their turn)
      if (room.bombTyping) room.bombTyping = room.bombTyping.filter(id => id !== socket.id);
      if (room.phase === PHASES.BOMB_QUESTION && room.bombHolder === socket.id) {
        // revealBombTurn(false) already calls loseLife internally — don't double-lose
        revealBombTurn(room, false);
      } else if (room.phase === PHASES.CHAIN_QUESTION && room.chainHolder === socket.id) {
        revealChainAnswer(room);
      }

      broadcastRoomUpdate(room);

      // If disconnect was the last unsubmitted player, advance immediately
      if (room.phase === PHASES.QUESTION || room.phase === PHASES.REACT_QUESTION || room.phase === PHASES.CHAIN_QUESTION) {
        const stillActive = activePlayers(room);
        if (stillActive.length <= 1 && room.phase !== PHASES.GAME_OVER) {
          endGame(room);
        } else if (stillActive.length > 0 && stillActive.every(p => p.submitted)) {
          if (room.phase === PHASES.QUESTION)          revealAnswers(room);
          else if (room.phase === PHASES.REACT_QUESTION) revealReactionAnswers(room);
          else if (room.phase === PHASES.CHAIN_QUESTION)  revealChainAnswer(room);
        }
      }

      // Schedule actual removal after 60s grace period
      player.disconnectTimer = setTimeout(() => {
        const r = getRoom(room.code);
        if (!r) return;
        const p = r.players.find(pl => pl.id === socket.id && pl.disconnected);
        if (!p) return; // already reconnected
        r.players = r.players.filter(pl => pl.id !== socket.id);
        if (r.players.length === 0) { io.to(r.code).emit("room_closed"); clearTimeout(r.phaseTimer); deleteRoom(r.code); return; }
        // Reassign host if needed (edge case: host was sole non-disconnected player)
        if (r.hostId === socket.id) {
          const next = r.players.find(pl => !pl.disconnected);
          if (next) r.hostId = next.id;
        }
        // Eliminate if in a life-based mode
        if (r.lives?.[socket.id] !== undefined && !r.eliminated?.includes(socket.id)) {
          r.eliminated = [...(r.eliminated || []), socket.id];
        }
        broadcastRoomUpdate(r);
        const stillActive = activePlayers(r);
        if (stillActive.length <= 1 && r.phase !== PHASES.LOBBY && r.phase !== PHASES.GAME_OVER) {
          endGame(r);
        } else if (stillActive.length > 0 && stillActive.every(p2 => p2.submitted)) {
          if (r.phase === PHASES.QUESTION)          revealAnswers(r);
          else if (r.phase === PHASES.REACT_QUESTION) revealReactionAnswers(r);
          else if (r.phase === PHASES.CHAIN_QUESTION)  revealChainAnswer(r);
        }
      }, 60000);
    });
  });
};
