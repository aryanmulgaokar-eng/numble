import { useState, useEffect, useRef, useCallback } from "react";
import ConfettiCanvas from "../components/ConfettiCanvas";
import ScoreRevealScreen from "../components/ScoreRevealScreen";
import {
  getStats, getHistory, getAverageScore,
  recordDailyResult, buildShareText, scoreToTallies,
  getLevel, getLevelProgress, getCreature,
} from "../gameData";
import { isSoundOn, setSoundOn } from "../sounds";
import {
  playTick, playSuccess, playMiss, playVictory, playAchievement, playUrgent, playPtsForScore,
} from "../sounds";
import { trackEvent } from "../analytics.js";
import ContactFooter from "../components/ContactFooter";

function calcScore(guess, answer) {
  if (guess === null || !isFinite(guess) || answer === 0) return 0;
  const pctOff = Math.abs(guess - answer) / Math.abs(answer);
  // Quadratic over 200% range: 10%=90pts, 50%=56pts, 100%=25pts, 200%+=0pts
  if (pctOff > 2) return 0;
  return Math.max(1, Math.round(100 * Math.pow(1 - pctOff / 2, 2)));
}

const QUESTION_TIME = 20;
const MAX_SCORE = 700;
const MERCH_URL = "https://tallyon.myshopify.com";

function todayStr() { return new Date().toISOString().slice(0, 10); }

function getDiveNumber() {
  const start = new Date("2025-01-01T00:00:00Z");
  return Math.max(1, Math.floor((Date.now() - start) / 86400000) + 1);
}

function getStoredResult() {
  try {
    const raw = localStorage.getItem(`tallyon_daily_${todayStr()}`);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function storeResult(result) {
  try { localStorage.setItem(`tallyon_daily_${todayStr()}`, JSON.stringify(result)); } catch {}
}

function getSavedName() {
  try { return localStorage.getItem("tallyon_name") ?? ""; } catch { return ""; }
}

function formatNum(n) {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat().format(n);
}

function timeUntilTomorrow() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(0, 0, 0, 0);
  const diff = tomorrow - now;
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}

function medalOf(i) { return ["🥇","🥈","🥉"][i] ?? ""; }

// ── Tier system ───────────────────────────────────────────────────────────────

const TIERS = [
  { max: 100, name: "Still on the Launchpad", desc: "Barely a spark.",            color: "#9090b0" },
  { max: 250, name: "Breaking Atmosphere",    desc: "Picking up speed.",           color: "#22d3a0" },
  { max: 400, name: "Low Earth Orbit",        desc: "Houston, we have lift.",      color: "#6c63ff" },
  { max: 549, name: "Deep Space Drift",       desc: "Far from home.",              color: "#8b5cf6" },
  { max: 699, name: "Event Horizon",          desc: "One in a Tallyon.",           color: "#fbbf24" },
  { max: 700, name: "PERFECT ORBIT",          desc: "Flawless. Beyond the stars.", color: "#ef4444" },
];

function getTier(score) {
  return TIERS.find(t => score <= t.max) ?? TIERS[TIERS.length - 1];
}

// ── Canvas result card ────────────────────────────────────────────────────────

function drawResultCard(canvas, date, totalScore, breakdown, streak) {
  const S = 540;
  canvas.width  = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  const bg = ctx.createRadialGradient(S/2, S/3, 10, S/2, S/2, S*0.75);
  bg.addColorStop(0, "#1a1a2e");
  bg.addColorStop(1, "#0f0f13");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x < S; x += 32) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,S); ctx.stroke(); }
  for (let y = 0; y < S; y += 32) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(S,y); ctx.stroke(); }

  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillStyle = "#f0f0f8";
  ctx.textAlign = "left";
  ctx.fillText("TALLYON 🚀", 36, 54);
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillStyle = "#9090b0";
  ctx.textAlign = "right";
  ctx.fillText(date, S-36, 54);
  ctx.textAlign = "left";

  ctx.strokeStyle = "#2e2e3e";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(36, 70); ctx.lineTo(S-36, 70); ctx.stroke();

  const cx = S/2, cy = 210, r = 90;
  const pct = totalScore / MAX_SCORE;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI*2);
  ctx.strokeStyle = "#2e2e3e";
  ctx.lineWidth = 12;
  ctx.stroke();

  if (pct > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI/2, -Math.PI/2 + pct*Math.PI*2);
    const grad = ctx.createLinearGradient(cx-r, cy, cx+r, cy);
    grad.addColorStop(0, "#6c63ff");
    grad.addColorStop(1, "#22d3a0");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  ctx.font = "bold 42px system-ui, sans-serif";
  ctx.fillStyle = "#f0f0f8";
  ctx.textAlign = "center";
  ctx.fillText(String(totalScore), cx, cy+14);
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillStyle = "#9090b0";
  ctx.fillText(`/ ${MAX_SCORE}`, cx, cy+36);

  const dots = breakdown.map(b => b.pts >= 70 ? "🟢" : b.pts >= 30 ? "🟡" : b.pts > 0 ? "🟠" : "🔴");
  ctx.font = "36px system-ui, sans-serif";
  const rowW = dots.length * 44;
  dots.forEach((e, i) => ctx.fillText(e, cx - rowW/2 + i*44 + 22, 345));

  if (streak >= 2) {
    ctx.font = "bold 17px system-ui, sans-serif";
    ctx.fillStyle = "#fbbf24";
    ctx.textAlign = "center";
    ctx.fillText(`🔥 ${streak}-day streak`, cx, 388);
  }

  ctx.strokeStyle = "#2e2e3e";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(36, 430); ctx.lineTo(S-36, 430); ctx.stroke();

  ctx.font = "14px system-ui, sans-serif";
  ctx.fillStyle = "#9090b0";
  ctx.textAlign = "center";
  ctx.fillText(window.location.hostname, cx, 465);
}

// ── Bell curve ────────────────────────────────────────────────────────────────

function BellCurve({ distribution, myScore }) {
  const [countdown, setCountdown] = useState(timeUntilTomorrow());
  useEffect(() => {
    const id = setInterval(() => setCountdown(timeUntilTomorrow()), 1000);
    return () => clearInterval(id);
  }, []);

  const BUCKETS = 10;
  const bucketSize = MAX_SCORE / BUCKETS;
  const counts = Array(BUCKETS).fill(0);
  if (distribution) for (const s of distribution) counts[Math.min(BUCKETS-1, Math.floor(s/bucketSize))]++;
  const maxCount = Math.max(...counts, 1);
  const myBucket = Math.min(BUCKETS-1, Math.floor(myScore/bucketSize));
  const total = distribution?.length ?? 0;
  const percentile = total >= 5 ? Math.round((distribution.filter(s => s < myScore).length / total) * 100) : null;
  const W = 280, H = 120, PAD = 8;
  const barW = (W - PAD*2) / BUCKETS - 2;

  return (
    <div className="bell-curve-wrap">
      {total > 0 ? (
        <>
          <svg width={W} height={H+24} viewBox={`0 0 ${W} ${H+24}`} className="bell-svg">
            {counts.map((c, i) => {
              const x = PAD + i*((W-PAD*2)/BUCKETS) + 1;
              const barH = (c/maxCount)*(H-16);
              const y = H - barH;
              const isMe = i === myBucket;
              return (
                <g key={i}>
                  <rect x={x} y={y} width={barW} height={barH} rx={3}
                    fill={isMe ? "var(--accent)" : "var(--border)"} opacity={isMe ? 1 : 0.7} />
                  {isMe && (
                    <text x={x+barW/2} y={y-6} textAnchor="middle" fontSize="10"
                      fill="var(--accent)" fontWeight="700">YOU</text>
                  )}
                  {c > 0 && <text x={x+barW/2} y={y-2} textAnchor="middle" fontSize="9"
                    fill={isMe ? "var(--accent)" : "var(--text2)"}>{c}</text>}
                </g>
              );
            })}
            {[0, 350, 700].map(val => {
              const x = PAD + (val/MAX_SCORE)*(W-PAD*2);
              return <text key={val} x={x} y={H+16} textAnchor="middle" fontSize="10" fill="var(--text2)">{val}</text>;
            })}
          </svg>
          {percentile !== null ? (
            <div className="bell-percentile">
              BETTER THAN <strong>{percentile}%</strong> OF TODAY'S {total} PLAYERS
            </div>
          ) : total > 0 ? (
            <div className="bell-percentile" style={{ opacity: 0.6 }}>
              {total} player{total !== 1 ? "s" : ""} so far — rankings unlock at 5
            </div>
          ) : null}
        </>
      ) : (
        <div className="bell-percentile">Be the first to play today!</div>
      )}
      <div className="next-dive-countdown">NEXT MISSION IN <strong>{countdown}</strong></div>
    </div>
  );
}

// ── Altitude meter (replaces Dive Log) ───────────────────────────────────────

const ALTITUDE_ZONES = [
  { label: "LAUNCHPAD 🌍",  pct: 0   },
  { label: "ORBIT 🛸",      pct: 0.35 },
  { label: "MOON 🌙",       pct: 0.57 },
  { label: "STARS ⭐",      pct: 0.78 },
  { label: "DEEP SPACE 🌌", pct: 1   },
];

function AltitudeMeter({ breakdown }) {
  const W = 300, H = 180;
  const BAR_X = W - 48, BAR_W = 12;
  const TOP = 12, BOT = 20;
  const barH = H - TOP - BOT;

  const totalPts = breakdown.reduce((s, b) => s + b.pts, 0);
  const pct = Math.min(1, totalPts / MAX_SCORE);
  const rocketY = TOP + barH - pct * barH;

  const [launched, setLaunched] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLaunched(true), 150);
    return () => clearTimeout(t);
  }, []);

  // Random star positions (deterministic from breakdown hash)
  const stars = breakdown.flatMap((b, i) => [
    { x: 15 + (i * 41 + 7) % (BAR_X - 30), y: 10 + (b.pts * 7 + i * 31) % (H - 20), r: ((i + b.pts) % 2 === 0) ? 1.2 : 0.8 },
    { x: 20 + (i * 73 + 19) % (BAR_X - 30), y: 15 + (b.pts * 13 + i * 17) % (H - 30), r: 0.7 },
  ]);

  return (
    <div className="dive-log-wrap">
      <div className="dive-log-header">
        <span>ALTITUDE LOG</span>
        <span className="dive-log-sub">HIGHER = MORE ACCURATE</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id="spaceGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c084fc" />
            <stop offset="50%" stopColor="#6c63ff" />
            <stop offset="100%" stopColor="#22d3a0" />
          </linearGradient>
          <linearGradient id="bgSpaceGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#03030e" />
            <stop offset="85%" stopColor="#06091a" />
            <stop offset="100%" stopColor="#0a1a10" />
          </linearGradient>
        </defs>
        {/* Background */}
        <rect x="0" y="0" width={BAR_X - 8} height={H} rx="6" fill="url(#bgSpaceGrad)" />
        {/* Stars */}
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="white" opacity={0.5 + (i % 3) * 0.15} />
        ))}
        {/* Altitude bar track */}
        <rect x={BAR_X} y={TOP} width={BAR_W} height={barH} rx="4" fill="#1a1a2e" />
        {/* Altitude bar fill */}
        {pct > 0 && (
          <rect x={BAR_X} y={rocketY} width={BAR_W} height={pct * barH} rx="4" fill="url(#spaceGrad)" />
        )}
        {/* Zone lines */}
        {ALTITUDE_ZONES.map(z => {
          const y = TOP + barH - z.pct * barH;
          return (
            <line key={z.label} x1={BAR_X - 4} y1={y} x2={BAR_X + BAR_W + 4} y2={y}
              stroke="#2a2a4a" strokeWidth="1" />
          );
        })}
        {/* Zone labels */}
        {ALTITUDE_ZONES.map(z => {
          const y = TOP + barH - z.pct * barH;
          return (
            <text key={z.label} x={BAR_X - 8} y={y + 4} textAnchor="end"
              fontSize="8" fill="#4a4a7a">{z.label}</text>
          );
        })}
        {/* Rocket at score position — animates up from bottom on mount */}
        <g style={{
          transform: `translateY(${launched ? 0 : pct * barH}px)`,
          transition: launched ? "transform 1.5s cubic-bezier(0.3, 0, 0.1, 1)" : "none",
        }}>
          <text x={BAR_X + BAR_W / 2} y={rocketY - 2} textAnchor="middle" fontSize="18">🚀</text>
        </g>
        {/* Q answers as orbit dots */}
        {breakdown.map((b, i) => {
          const qX = 18 + i * 36;
          const qY = H - 8;
          const color = b.pts >= 70 ? "#22d3a0" : b.pts >= 30 ? "#fbbf24" : b.pts > 0 ? "#a855f7" : "#4a4a6a";
          const dotY = H - 8 - (b.pts / 100) * (H - 32);
          return (
            <g key={i}>
              <line x1={qX} y1={H - 8} x2={qX} y2={dotY + 5} stroke={color} strokeWidth="1" strokeDasharray="2,2" opacity="0.5" />
              <circle cx={qX} cy={dotY} r="5" fill={color} opacity="0.85" />
              <text x={qX} y={qY + 1} textAnchor="middle" fontSize="8" fill="#4a4a6a">{i + 1}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── TopNav ────────────────────────────────────────────────────────────────────

function SoundToggle() {
  const [on, setOn] = useState(isSoundOn);
  function toggle() { const next = !on; setSoundOn(next); setOn(next); }
  return (
    <button type="button" className="nav-icon-btn" onClick={toggle} title={on ? "Mute" : "Unmute"}>
      {on ? "🔊" : "🔇"}
    </button>
  );
}

function TopNav({ onMulti, onArchive, onPractice, onMenuOpen }) {
  return (
    <div className="daily-top-nav">
      <button type="button" className="hamburger-btn" onClick={onMenuOpen}>☰</button>
      <div className="daily-nav-logo">🚀 <span>TALLYON</span></div>
      <div className="daily-nav-actions">
        <SoundToggle />
        {onPractice && (
          <button type="button" className="daily-nav-pro" onClick={onPractice}>∞</button>
        )}
        <button type="button" className="daily-nav-multi" onClick={onMulti}>🎮</button>
      </div>
    </div>
  );
}

// ── Tally display ────────────────────────────────────────────────────────────

const TALLY_PHRASES = [
  "Zero tallies — the floor is lava 🔴",
  "1 tally — the numbers resist you",
  "2 tallies — warming up",
  "3 tallies — halfway there",
  "4 tallies — solid run",
  "5 tallies — sharp instincts",
  "6 tallies — elite territory 🔥",
  "7 tallies — PERFECT RUN 🎯",
];

function TallyMarks({ count }) {
  const H = 32, SW = 2.5, MX = 11, PAD = 4;
  // 7 total marks: group of 5 (marks 0-4) then group of 2 (marks 5-6)
  const g1x = PAD;
  const g2x = g1x + 4 * MX + PAD * 2 + 10;
  const marks = [
    // group 1 — 4 verticals
    { type: "v", x: g1x,            idx: 0 },
    { type: "v", x: g1x + MX,       idx: 1 },
    { type: "v", x: g1x + 2 * MX,   idx: 2 },
    { type: "v", x: g1x + 3 * MX,   idx: 3 },
    // group 1 — diagonal (counts as mark 4)
    { type: "d", x1: g1x - PAD, y1: H - SW, x2: g1x + 3 * MX + PAD, y2: SW, idx: 4 },
    // group 2 — 2 verticals
    { type: "v", x: g2x,       idx: 5 },
    { type: "v", x: g2x + MX,  idx: 6 },
  ];
  const totalW = g2x + MX + PAD;
  return (
    <svg viewBox={`0 0 ${totalW} ${H}`} width={totalW} height={H} style={{ overflow: "visible" }}>
      {marks.map((m, i) => {
        const earned = m.idx < count;
        const stroke = earned ? "var(--accent)" : "var(--border)";
        const opacity = earned ? 1 : 0.35;
        if (m.type === "v")
          return <line key={i} x1={m.x} y1={SW} x2={m.x} y2={H - SW}
            stroke={stroke} strokeWidth={SW} strokeLinecap="round" opacity={opacity} />;
        return <line key={i} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}
          stroke={stroke} strokeWidth={SW} strokeLinecap="round" opacity={opacity} />;
      })}
    </svg>
  );
}

function TallyDisplay({ count }) {
  return (
    <div className="tally-display">
      <div className="tally-header">TODAY'S TALLIES</div>
      <div className="tally-visual">
        <TallyMarks count={count} />
      </div>
      <div className="tally-count">{count} <span className="tally-denom">/ 7</span></div>
      <div className="tally-phrase">{TALLY_PHRASES[count]}</div>
    </div>
  );
}

// ── Results view ──────────────────────────────────────────────────────────────

function ResultsView({ results, distribution, stats, newAchievements, leaderboard, onMulti, onArchive, onPractice, onMenuOpen }) {
  const { totalScore, breakdown } = results;
  const tier = getTier(totalScore);
  const pct = Math.round((totalScore / MAX_SCORE) * 100);
  const history = getHistory();
  const lv = getLevel(stats?.totalScore ?? 0);
  const lvProg = getLevelProgress(stats?.totalScore ?? 0);
  const cardRef = useRef(null);
  const [shareState, setShareState] = useState("idle");
  const [cardReady, setCardReady] = useState(false);
  const [rating, setRating] = useState(0);
  const [suggestion, setSuggestion] = useState("");
  const [suggested, setSuggested] = useState(false);
  const diveNum = getDiveNumber();

  useEffect(() => {
    if (!cardRef.current) return;
    drawResultCard(cardRef.current, todayStr(), totalScore, breakdown, stats?.currentStreak ?? 0);
    setCardReady(true);
  }, [totalScore, breakdown, stats]);

  async function handleNativeShare() {
    const canvas = cardRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      const file = new File([blob], `tallyon-${todayStr()}.png`, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Tallyon", text: buildShareText(todayStr(), totalScore, breakdown) });
          setShareState("shared");
          setTimeout(() => setShareState("idle"), 2000);
          return;
        } catch {}
      }
      const link = document.createElement("a");
      link.download = `tallyon-${todayStr()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    });
  }

  function handleTwitter() {
    const text = buildShareText(todayStr(), totalScore, breakdown);
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  function handleCopy() {
    const text = buildShareText(todayStr(), totalScore, breakdown);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
    setShareState("copied");
    setTimeout(() => setShareState("idle"), 2000);
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch {}
    document.body.removeChild(ta);
  }

  return (
    <div className="screen daily-results-screen">
      <TopNav onMulti={onMulti} onArchive={onArchive} onPractice={onPractice} onMenuOpen={onMenuOpen} />

      {/* Streak + achievements */}
      {stats?.currentStreak >= 2 && (
        <div className="streak-banner">🔥 {stats.currentStreak}-day streak!</div>
      )}
      {newAchievements?.length > 0 && (
        <div className="achievements-earned">
          <div className="ach-header">Achievement{newAchievements.length > 1 ? "s" : ""} unlocked!</div>
          {newAchievements.map((a, i) => (
            <div key={a.id} className="achievement-card" style={{ animationDelay: `${i * 150}ms` }}>
              <span className="ach-icon">{a.icon}</span>
              <div>
                <div className="ach-label">{a.label}</div>
                <div className="ach-desc">{a.desc}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dive number + score */}
      <div className="results-dive-num">MISSION #{diveNum} COMPLETE</div>
      <div className="results-hero">
        <div className="results-big-score">{totalScore}</div>
        <div className="results-score-sub">{todayStr()} · {pct}%</div>
        <div className="results-score-ring">
          <svg viewBox="0 0 120 120" width="88" height="88">
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--border)" strokeWidth="10" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="url(#scoreGrad)" strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 52}`}
              strokeDashoffset={`${2 * Math.PI * 52 * (1 - pct / 100)}`}
              transform="rotate(-90 60 60)"
              style={{ transition: "stroke-dashoffset 1.2s ease" }}
            />
            <defs>
              <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6c63ff" />
                <stop offset="100%" stopColor="#22d3a0" />
              </linearGradient>
            </defs>
            <text x="60" y="58" textAnchor="middle" fontSize="13" fill="var(--text2)">/ {MAX_SCORE}</text>
          </svg>
        </div>
      </div>

      {/* Tally count */}
      <TallyDisplay count={scoreToTallies(totalScore)} />

      {/* Bell curve + countdown */}
      <BellCurve distribution={distribution} myScore={totalScore} />

      {/* ALTITUDE RATING — tier display */}
      <div className="bearing-wrap">
        <div className="bearing-label">ALTITUDE RATING</div>
        {TIERS.map((t, i) => {
          const prevMax = i === 0 ? -1 : TIERS[i - 1].max;
          const isActive = totalScore > prevMax && totalScore <= t.max;
          return (
            <div key={t.name} className={`bearing-row${isActive ? " active" : ""}`}
              style={isActive ? { color: t.color, borderColor: t.color } : {}}>
              <span className="bearing-range">{prevMax + 1}–{t.max === 700 ? "700" : t.max}</span>
              <span className="bearing-name">{t.name}</span>
              <span className="bearing-desc">{t.desc}</span>
            </div>
          );
        })}
      </div>

      {/* Logbook stats */}
      {stats && stats.gamesPlayed > 0 && (
        <div className="logbook-row">
          <span>MISSION LOG</span>
          <span>STREAK {stats.currentStreak}</span>
          <span>·</span>
          <span>PLAYED {stats.gamesPlayed}</span>
          <span>·</span>
          <span>AVG {getAverageScore()}</span>
          <span>·</span>
          <span>BEST {stats.bestScore}</span>
        </div>
      )}

      {/* Dive log */}
      <AltitudeMeter breakdown={breakdown} />

      {/* Level progress */}
      {stats && (
        <div className="level-row card">
          <div className="level-left">
            <span className="level-icon">{lv.icon}</span>
            <div>
              <div className="level-name" style={{ color: lv.color }}>{lv.name}</div>
              {lvProg.next && (
                <div className="level-next">{lvProg.next.min - (stats.totalScore ?? 0)} XP to {lvProg.next.name}</div>
              )}
            </div>
          </div>
          <div className="level-bar-wrap">
            <div className="level-bar-fill" style={{ width: `${lvProg.pct}%`, background: lv.color }} />
          </div>
        </div>
      )}

      {/* Share buttons */}
      <canvas ref={cardRef} style={{ display: "none" }} />
      <div className="krillion-share-row">
        <button type="button" className="btn-copy-result" onClick={handleCopy} disabled={!cardReady}>
          {shareState === "copied" ? "✓ COPIED!" : "COPY RESULT"}
        </button>
        <button type="button" className="btn-share-img" onClick={handleNativeShare} disabled={!cardReady}>
          {shareState === "shared" ? "✓ SHARED!" : "SHARE..."}
        </button>
      </div>
      <button type="button" className="btn-tweet-row" onClick={handleTwitter}>𝕏 TWEET YOUR RESULT</button>

      {/* Keep orbiting — free for everyone */}
      {onPractice && (
        <button type="button" className="btn-keep-diving" onClick={onPractice}>
          KEEP ORBITING ∞
        </button>
      )}

      {/* Archive + coming soon */}
      <div className="cta-secondary-row">
        {onArchive && (
          <button type="button" className="btn-cta-secondary" onClick={onArchive}>ARCHIVE ↺</button>
        )}
        <button type="button" className="btn-cta-secondary btn-cta-disabled" disabled>
          THEMED PACKS →
        </button>
      </div>

      {/* Multiplayer promo */}
      <div className="promo-card">
        <div className="promo-card-top">
          <div>
            <div className="promo-badge">BETA · LIVE NOW</div>
            <div className="promo-title">MULTIPLAYER</div>
            <p className="promo-desc">Race friends in real-time — same 7 questions, everyone answers at once</p>
            <div className="promo-meta">2–16 players · live multiplayer</div>
          </div>
          <div className="promo-emoji">🎮</div>
        </div>
        <button type="button" className="btn-promo" onClick={onMulti}>PLAY MULTIPLAYER →</button>
      </div>

      <ContactFooter />

      {/* Shop */}
      <a href={MERCH_URL} target="_blank" rel="noopener noreferrer" className="shop-card-wrap">
        <span className="shop-card-icon">🎽</span>
        <div>
          <div className="shop-card-title">SHOP TALLYON</div>
          <div className="shop-card-sub">Tees, sweats &amp; caps</div>
        </div>
        <span className="shop-card-arrow">↗</span>
      </a>

      {/* Global leaderboard */}
      {leaderboard?.length > 0 && (
        <div className="card">
          <h2 className="card-title">Today's top players</h2>
          <ul className="lb-list">
            {leaderboard.slice(0, 5).map((entry, i) => (
              <li key={i} className="lb-row">
                <span className="lb-medal">{medalOf(i) || `#${i + 1}`}</span>
                <span className="lb-name">{entry.name}</span>
                <span className="lb-score">{entry.score}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Breakdown */}
      <div className="breakdown-list">
        <div className="breakdown-header">Question breakdown</div>
        {breakdown.map((b, i) => (
          <div key={i}
            className={`breakdown-row ${b.guess === b.correct ? "exact" : b.pts >= 70 ? "close" : b.pts >= 30 ? "ok" : "miss"}`}
          >
            <div className="breakdown-num">Q{i + 1}</div>
            <div className="breakdown-body">
              <div className="breakdown-q">{b.question}</div>
              <div className="breakdown-answers">
                <span className="breakdown-correct">✓ {formatNum(b.correct)}{b.unit ? ` ${b.unit}` : ""}</span>
                <span className="breakdown-sep">·</span>
                <span className="breakdown-guess">
                  You: {b.guess !== null ? `${formatNum(b.guess)}${b.unit ? ` ${b.unit}` : ""}` : "No answer"}
                </span>
                {b.guess !== null && b.correct !== null && b.guess !== b.correct && isFinite(b.correct) && b.correct !== 0 && (
                  <span className={`breakdown-direction${b.guess > b.correct ? " high" : " low"}`}>
                    {b.guess > b.correct ? "↑ too high" : "↓ too low"}
                    {" · "}
                    {(() => {
                      const raw = Math.abs(b.guess - b.correct) / Math.abs(b.correct) * 100;
                      return raw < 0.5 ? "< 1% off" : `${Math.min(999, Math.round(raw))}% off`;
                    })()}
                  </span>
                )}
              </div>
            </div>
            <div className="breakdown-pts">+{b.pts}</div>
          </div>
        ))}
      </div>

      {/* Rating */}
      <div className="dive-rating-wrap">
        <div className="dive-rating-label">HOW WAS THAT MISSION? &nbsp;1 = MEH &nbsp;·&nbsp; 5 = GREAT</div>
        <div className="dive-rating-buttons">
          {[1,2,3,4,5].map(n => (
            <button key={n} type="button"
              className={`rating-btn${rating === n ? " selected" : ""}`}
              onClick={() => setRating(n)}>{n}
            </button>
          ))}
        </div>
      </div>

      {/* Question suggestion */}
      <div className="suggest-wrap">
        <div className="suggest-label">GOT AN IDEA FOR A QUESTION? TELL US WHAT TO ASK</div>
        <div className="suggest-row">
          <input
            className="suggest-input"
            value={suggestion}
            onChange={e => setSuggestion(e.target.value)}
            placeholder="e.g. How many moons does Saturn have?"
            maxLength={200}
            disabled={suggested}
          />
          <button type="button" className="suggest-btn"
            disabled={suggested || !suggestion.trim()}
            onClick={() => { if (suggestion.trim()) setSuggested(true); }}>
            {suggested ? "THANKS 🙏" : "SUBMIT"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main daily screen ─────────────────────────────────────────────────────────

export default function DailyScreen({ onMulti, onArchive, onPractice, onMenuOpen }) {
  const [phase, setPhase] = useState("loading");
  const [questions, setQuestions] = useState(null);
  const [correctAnswers, setCorrectAnswers] = useState(null);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState(Array(7).fill(null));
  const [qReveal, setQReveal] = useState(null); // { pts, correct, guess, unit } or null
  const [draft, setDraft] = useState("");
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [results, setResults] = useState(null);
  const [distribution, setDistribution] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [stats, setStats] = useState(null);
  const [newAchievements, setNewAchievements] = useState([]);
  const [confetti, setConfetti] = useState(false);
  const [playerName, setPlayerName] = useState(getSavedName);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);
  const inputRef = useRef(null);
  const answersRef = useRef(Array(7).fill(null));
  const draftRef = useRef("");

  useEffect(() => {
    const stored = getStoredResult();
    if (stored) {
      setResults(stored.results);
      setDistribution(stored.distribution ?? []);
      setLeaderboard(stored.leaderboard ?? []);
      setStats(getStats());
      setNewAchievements([]);
      setPhase("already_played");
    } else {
      // Check for an in-progress game to resume
      let saved;
      try { saved = JSON.parse(localStorage.getItem(`tallyon_daily_session_${todayStr()}`)); } catch {}
      if (saved?.questions && Array.isArray(saved.partialAnswers) && saved.qIdx < 7) {
        setQuestions(saved.questions);
        setCorrectAnswers(saved.answers);
        setQIdx(saved.qIdx);
        setAnswers([...saved.partialAnswers]);
        answersRef.current = [...saved.partialAnswers];
        setPhase("playing");
      } else {
        setPhase("intro");
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function startGame() {
    setPhase("loading");
    setError(null);
    try {
      const res = await fetch("/api/daily/questions");
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setQuestions(data.questions);
      setCorrectAnswers(data.answers);
      setQIdx(0);
      setAnswers(Array(7).fill(null));
      answersRef.current = Array(7).fill(null);
      setQReveal(null);
      setDraft("");
      setTimeLeft(QUESTION_TIME);
      setPhase("playing");
      trackEvent("tly_daily_started", { dive: getDiveNumber() });
      try {
        localStorage.setItem(`tallyon_daily_session_${todayStr()}`, JSON.stringify({
          questions: data.questions,
          answers: data.answers,
          partialAnswers: Array(7).fill(null),
          qIdx: 0,
        }));
      } catch {}
    } catch {
      setError("Could not load today's questions. Please try again.");
      setPhase("intro");
    }
  }

  useEffect(() => {
    if (phase !== "playing" || qReveal) return;
    setTimeLeft(QUESTION_TIME);
    setDraft("");
    draftRef.current = "";
    if (inputRef.current) setTimeout(() => inputRef.current?.focus(), 50);

    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 4 && t > 1) playUrgent();
        if (t <= 1) {
          clearInterval(timerRef.current);
          const d = draftRef.current.trim();
          const num = Number(d.replace(/,/g, ""));
          advanceQuestion(d !== "" && d !== "-" && isFinite(num) ? num : null);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [phase, qIdx, qReveal]); // eslint-disable-line react-hooks/exhaustive-deps

  const advanceQuestion = useCallback((guess) => {
    clearInterval(timerRef.current);
    answersRef.current[qIdx] = guess;
    setAnswers([...answersRef.current]);
    try {
      const sessionKey = `tallyon_daily_session_${todayStr()}`;
      const session = JSON.parse(localStorage.getItem(sessionKey) ?? "{}");
      session.partialAnswers = [...answersRef.current];
      session.qIdx = qIdx + 1; // next question to resume on
      localStorage.setItem(sessionKey, JSON.stringify(session));
    } catch {}
    // Show per-question reveal card
    const correct = correctAnswers?.[qIdx] ?? null;
    const pts = correct !== null ? calcScore(guess, correct) : 0;
    setTimeout(() => playPtsForScore(pts), 200);
    setQReveal({ pts, correct, guess, unit: questions?.[qIdx]?.unit ?? "" });
  }, [qIdx, correctAnswers, questions]); // eslint-disable-line react-hooks/exhaustive-deps

  function continueFromReveal() {
    setQReveal(null);
    if (qIdx < 6) {
      playTick();
      setQIdx((i) => i + 1);
    } else {
      submitAnswers([...answersRef.current]);
      setPhase("submitting");
    }
  }

  async function submitAnswers(finalAnswers) {
    try {
      const name = playerName.trim() || undefined;
      const res = await fetch("/api/daily/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: finalAnswers, name }),
      });
      const data = await res.json();
      storeResult({ results: data, distribution: data.distribution, leaderboard: data.leaderboard ?? [] });
      try { localStorage.removeItem(`tallyon_daily_session_${todayStr()}`); } catch {}
      const earned = recordDailyResult(todayStr(), data.totalScore, data.breakdown);
      const freshStats = getStats();

      setNewAchievements(earned);
      setStats(freshStats);
      setResults(data);
      setDistribution(data.distribution ?? []);
      setLeaderboard(data.leaderboard ?? []);

      if (data.totalScore >= 500) {
        playVictory();
        setConfetti(true);
        setTimeout(() => setConfetti(false), 4000);
      } else if (data.totalScore >= 300) {
        playSuccess();
      } else {
        playMiss();
      }
      if (earned.length > 0) setTimeout(() => playAchievement(), 600);
      trackEvent("tly_daily_completed", { score: data.totalScore, dive: getDiveNumber() });
      setPhase("results");
    } catch {
      setError("Failed to submit — your score may not have been saved.");
      setPhase("results");
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const num = Number(draft.replace(/,/g, ""));
    if (!isFinite(num) || draft.trim() === "" || draft.trim() === "-") return;
    advanceQuestion(num);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (phase === "loading" || phase === "submitting") {
    return (
      <div className="screen center-screen">
        <div className="generating-spinner" />
        <p className="generating-label">{phase === "submitting" ? "Submitting…" : "Loading questions…"}</p>
      </div>
    );
  }

  if (phase === "intro") {
    const introStats = getStats();
    const creature = getCreature(introStats.currentStreak ?? 0);
    return (
      <div className="daily-intro-screen">
        {/* Deep space section — top */}
        <div className="intro-cosmos">
          <div className="intro-nav">
            <button type="button" className="hamburger-btn" onClick={onMenuOpen}>☰</button>
            <div className="intro-nav-controls">
              <SoundToggle />
            </div>
          </div>
          <div className="intro-title-block">
            <div className="intro-logo-row">🚀</div>
            <h1 className="intro-title">TALLYON</h1>
            <div className="intro-tagline">THE DAILY LAUNCH</div>
            <p className="intro-rules-text">7 prompts · 20 seconds each · closer answers launch higher</p>
          </div>
          <details className="how-to-play-details">
            <summary>▶ HOW TO PLAY</summary>
            <p>A number question appears. You have 20 seconds to guess. The closer you are, the higher you launch — up to 100 points per question. After all 7, see how far into space you made it.</p>
          </details>
        </div>

        {/* Atmosphere — the glow between space and Earth */}
        <div className="intro-atmosphere" />

        {/* Launch platform — bottom, Earth-side */}
        <div className="intro-launchpad">
          {/* Multiplayer promo */}
          <div className="intro-multi-card" onClick={onMulti}>
            <div className="intro-multi-info">
              <div className="intro-multi-badge">BETA · LIVE NOW</div>
              <div className="intro-multi-title">🎮 MULTIPLAYER</div>
              <div className="intro-multi-sub">Race friends in real-time</div>
            </div>
            <div className="intro-multi-cta">PLAY →</div>
          </div>

          {/* Name input */}
          <div className="intro-name-row">
            <input
              className="intro-name-input"
              value={playerName}
              onChange={(e) => { setPlayerName(e.target.value); try { localStorage.setItem("tallyon_name", e.target.value); } catch {} }}
              maxLength={20}
              placeholder="Your name (leaderboard)"
            />
          </div>

          {error && <div className="error-banner">{error}</div>}

          {/* Main CTA */}
          <button type="button" className="btn-begin-descent" onClick={startGame}>
            ▲ &nbsp;INITIATE LAUNCH&nbsp; ▲
          </button>

          {/* Bottom strip */}
          <div className="intro-bottom-strip">
            <div className="intro-dive-info">
              MISSION #{getDiveNumber()} · {creature.emoji} {introStats.currentStreak > 0 ? `STREAK ${introStats.currentStreak}` : "START STREAK"}
            </div>
            <div className="intro-bottom-tabs">
              {onArchive ? (
                <button type="button" className="intro-tab-btn" onClick={onArchive}>ARCHIVE 📡</button>
              ) : (
                <span className="intro-tab-disabled">ARCHIVE 📡</span>
              )}
              {onPractice && (
                <button type="button" className="intro-tab-btn" onClick={onPractice}>PRACTICE ∞</button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "already_played" || phase === "results") {
    return (
      <>
        <ConfettiCanvas active={confetti} />
        <ResultsView
          results={results}
          distribution={distribution}
          stats={stats}
          newAchievements={newAchievements}
          leaderboard={leaderboard}
          onMulti={onMulti}
          onArchive={onArchive}
          onPractice={onPractice}
          onMenuOpen={onMenuOpen}
        />
      </>
    );
  }

  // Per-question full-screen reveal
  if (qReveal) {
    return (
      <ScoreRevealScreen
        pts={qReveal.pts}
        onContinue={continueFromReveal}
        isLast={qIdx === 6}
      />
    );
  }

  // Playing
  const q = questions?.[qIdx];
  const pct = timeLeft / QUESTION_TIME;
  const urgent = timeLeft <= 7;

  const runningScore = answers.slice(0, qIdx).reduce((sum, guess, i) => {
    return sum + (correctAnswers ? calcScore(guess, correctAnswers[i]) : 0);
  }, 0);

  return (
    <>
      <ConfettiCanvas active={confetti} />
      <div className="screen question-screen">
        <div className="daily-progress">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className={`progress-dot${i < qIdx ? " done" : i === qIdx ? " active" : ""}`} />
          ))}
        </div>

        <div className="q-header">
          <span className="round-badge">Question {qIdx + 1} of 7</span>
          {qIdx > 0 && <span className="running-score-badge">{runningScore} pts</span>}
          <span className={`timer-badge${urgent ? " urgent" : ""}`}>{timeLeft}s</span>
        </div>

        <div className="timer-bar-track">
          <div className={`timer-bar-fill${urgent ? " urgent" : ""}`}
            style={{ width: `${pct * 100}%`, transition: "width 1s linear" }} />
        </div>

        <div className="question-card">
          <p className="question-text">{q?.question}</p>
          {q?.unit && <p className="unit-hint">Answer in: <strong>{q.unit}</strong></p>}
        </div>

        <form onSubmit={handleSubmit} className="answer-form">
          <label className="field-label answer-field">
            Your answer {q?.unit ? `(${q.unit})` : ""}
            <input
              ref={inputRef}
              type="number"
              inputMode="decimal"
              value={draft}
              onChange={(e) => { setDraft(e.target.value); draftRef.current = e.target.value; }}
              placeholder="Enter a number…"
              step="any"
            />
          </label>
          <button type="submit" className="btn-primary btn-large"
            disabled={draft.trim() === "" || draft.trim() === "-" || !isFinite(Number(draft))}>
            Lock in answer →
          </button>
        </form>

        <button type="button" className="skip-btn" onClick={() => advanceQuestion(null)}>
          Skip (0 pts)
        </button>
      </div>
    </>
  );
}
