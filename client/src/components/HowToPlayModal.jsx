import { useState } from "react";

const MODES = [
  {
    id: "standard",
    icon: "⭐",
    name: "Standard",
    rules: [
      { icon: "❓", text: <><strong>A question appears</strong> for everyone. You have a set time to guess a number.</> },
      { icon: "🎯", text: <><strong>Closest guess wins the round.</strong> Score = how accurate you were (0–100 pts per round).</> },
      { icon: "⏱", text: <>If you don't answer in time you score 0 for that round. <strong>All rounds count.</strong></> },
      { icon: "🏆", text: <>After all rounds the player with the <strong>highest total score wins.</strong></> },
    ],
  },
  {
    id: "bomb",
    icon: "💣",
    name: "Tallyon Bomb",
    rules: [
      { icon: "⭕", text: <>Players sit in a circle. The <strong>bomb passes clockwise</strong> each turn.</> },
      { icon: "⏳", text: <>The bomb holder has a short timer to answer. <strong>Score ≥ 20 pts</strong> to pass the bomb safely.</> },
      { icon: "💥", text: <>If time runs out or your score is too low, <strong>you lose a life</strong> — the star explodes!</> },
      { icon: "💚", text: <>Accumulate enough points across turns to <strong>regain a lost life.</strong></> },
      { icon: "👑", text: <><strong>Last player standing wins.</strong> No rounds — survival is everything.</> },
    ],
  },
  {
    id: "reaction",
    icon: "⚡",
    name: "Chain Reaction",
    rules: [
      { icon: "🏃", text: <><strong>Everyone answers at the same time</strong> each round within the timer.</> },
      { icon: "⚡", text: <>The <strong>lowest scorer each round gets zapped</strong> — ties zap all tied players.</> },
      { icon: "💚", text: <>Enough cumulative points <strong>regenerates a lost life</strong> (if regen is on).</> },
      { icon: "👑", text: <><strong>Last player standing wins.</strong> Survive every round to claim victory.</> },
    ],
  },
  {
    id: "chain",
    icon: "🔗",
    name: "Cosmic Chain",
    rules: [
      { icon: "🔗", text: <>Each turn one player is the <strong>chain holder</strong> — they answer a question.</> },
      { icon: "↕", text: <>Before seeing the answer, <strong>everyone predicts: Higher or Lower</strong> than the previous answer?</> },
      { icon: "🎯", text: <>Chain holder scores on accuracy. Everyone else scores on <strong>correct H/L prediction.</strong></> },
      { icon: "💥", text: <><strong>Wrong prediction costs a life.</strong> Survive long enough to outlast the competition.</> },
      { icon: "👑", text: <><strong>Last player standing wins</strong> (or highest score after all rounds).</> },
    ],
  },
];

export default function HowToPlayModal({ onClose }) {
  const [tab, setTab] = useState("standard");
  const mode = MODES.find(m => m.id === tab);

  return (
    <div className="htp-overlay" onClick={onClose}>
      <div className="htp-sheet" onClick={e => e.stopPropagation()}>
        <div className="htp-header">
          <span className="htp-title">📖 How to Play</span>
          <button type="button" className="htp-close" onClick={onClose}>✕</button>
        </div>

        <div className="htp-tabs">
          {MODES.map(m => (
            <button
              key={m.id}
              type="button"
              className={`htp-tab${tab === m.id ? " active" : ""}`}
              onClick={() => setTab(m.id)}
            >
              {m.icon} {m.name}
            </button>
          ))}
        </div>

        <div className="htp-section">
          <h3>{mode.icon} {mode.name}</h3>
          {mode.rules.map((r, i) => (
            <div key={i} className="htp-rule">
              <span className="htp-rule-icon">{r.icon}</span>
              <span className="htp-rule-text">{r.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
