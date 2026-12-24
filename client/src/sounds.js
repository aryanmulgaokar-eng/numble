let ctx = null;

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
  }
  return ctx;
}

export function isSoundOn() {
  try { return localStorage.getItem("tallyon_sound") !== "off"; } catch { return true; }
}

export function setSoundOn(val) {
  try { localStorage.setItem("tallyon_sound", val ? "on" : "off"); } catch {}
}

function tone(freq, type = "sine", dur = 0.15, vol = 0.28, delay = 0) {
  if (!isSoundOn()) return;
  const c = ac();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const g   = c.createGain();
  osc.connect(g);
  g.connect(c.destination);
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.start(now);
  osc.stop(now + dur);
}

// Soft tick when moving to next question
export function playTick() {
  tone(600, "sine", 0.07, 0.15);
}

// Ascending chord: good score or achievement
export function playSuccess() {
  tone(523, "sine", 0.12, 0.22, 0);
  tone(659, "sine", 0.12, 0.22, 0.09);
  tone(784, "sine", 0.18, 0.22, 0.18);
}

// Descending: low score
export function playMiss() {
  tone(330, "sawtooth", 0.1,  0.14, 0);
  tone(247, "sawtooth", 0.14, 0.14, 0.11);
}

// Sparkly arpeggio: achievement unlocked
export function playAchievement() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, "sine", 0.14, 0.28, i * 0.07));
}

// Full fanfare: great final score
export function playVictory() {
  [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, "sine", 0.17, 0.28, i * 0.09));
}

// Countdown urgency click
export function playUrgent() {
  tone(880, "sine", 0.04, 0.1);
}

// ── Multiplayer reveal sounds — tiered by score ──────────────────────────────

export function playPointsExact() {
  [659, 784, 1047, 1319].forEach((f, i) => tone(f, "sine", 0.22, 0.30, i * 0.07));
}
export function playPointsGreat() {
  tone(523, "sine", 0.14, 0.26, 0);
  tone(659, "sine", 0.14, 0.26, 0.08);
  tone(784, "sine", 0.18, 0.26, 0.17);
}
export function playPointsGood() {
  tone(440, "sine", 0.12, 0.22, 0);
  tone(554, "sine", 0.15, 0.22, 0.10);
}
export function playPointsOk() { tone(392, "sine", 0.12, 0.18); }
export function playPointsMiss() {
  tone(330, "sine", 0.10, 0.15, 0);
  tone(262, "sine", 0.12, 0.15, 0.10);
}
export function playPointsZero() {
  tone(300, "sawtooth", 0.10, 0.13, 0);
  tone(220, "sawtooth", 0.14, 0.13, 0.12);
}
export function playPointsZap() {
  tone(880, "sawtooth", 0.06, 0.20, 0);
  tone(220, "sawtooth", 0.10, 0.17, 0.06);
}

export function playPtsForScore(pts) {
  if (pts === 100)     playPointsExact();
  else if (pts >= 75)  playPointsGreat();
  else if (pts >= 50)  playPointsGood();
  else if (pts >= 25)  playPointsOk();
  else if (pts > 0)    playPointsMiss();
  else                 playPointsZero();
}
