import { useEffect, useRef, useState } from "react";
import { getTier } from "../scoreTiers";

export default function ScoreRevealScreen({ pts, zapped = false, onContinue, isLast = false }) {
  const [displayed, setDisplayed] = useState(0);
  const ran = useRef(false);
  const tier = getTier(pts, zapped);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    // count-up starts after the entrance animation (500ms)
    const t = setTimeout(() => {
      if (pts <= 0) return;
      const begin = Date.now();
      const dur = Math.min(1000, 400 + pts * 5);
      function frame() {
        const p = Math.min(1, (Date.now() - begin) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplayed(Math.round(pts * eased));
        if (p < 1) requestAnimationFrame(frame);
        else setDisplayed(pts);
      }
      requestAnimationFrame(frame);
    }, 500);
    return () => clearTimeout(t);
  }, [pts]);

  const bg = `radial-gradient(ellipse at 50% 35%, ${tier.color}28 0%, ${tier.color}08 55%, transparent 75%)`;

  return (
    <div className="score-reveal-fullscreen" style={{ background: bg }}>
      {/* Pulsing glow ring behind emoji */}
      <div className="sr-glow" style={{ background: `radial-gradient(circle, ${tier.color}30 0%, transparent 70%)` }} />

      <div
        className="sr-launch-rocket"
        style={{ "--launch-h": `${(pts / 100) * 70 + 20}px` }}
        aria-hidden="true"
      >🚀</div>

      <div className="sr-emoji">{tier.emoji}</div>
      <div className="sr-phrase" style={{ color: tier.color }}>{tier.phrase}</div>
      <div className="sr-pts" style={{ color: tier.color }}>
        +{displayed} <span className="sr-pts-label">pts</span>
      </div>

      <button
        type="button"
        className="btn-primary btn-large sr-continue"
        onClick={onContinue}
        style={{ borderColor: tier.color, color: tier.color }}
      >
        {isLast ? "See final results →" : "Next question →"}
      </button>
    </div>
  );
}
