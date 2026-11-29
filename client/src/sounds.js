let ctx = null;

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
  }
  return ctx;
}

export function isSoundOn() {
  try { return localStorage.getItem("numble_sound") !== "off"; } catch { return true; }
}

export function setSoundOn(val) {
  try { localStorage.setItem("numble_sound", val ? "on" : "off"); } catch {}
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
