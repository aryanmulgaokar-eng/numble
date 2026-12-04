import { useEffect, useRef, useState } from "react";

const TIERS = [
  { min: 100, emoji: "🎯", phrase: "NUMBLE!",    cls: "banner-exact" },
  { min: 90,  emoji: "🔥", phrase: "ON FIRE!",   cls: "banner-great" },
  { min: 75,  emoji: "⚡", phrase: "SHARP!",     cls: "banner-great" },
  { min: 50,  emoji: "🧠", phrase: "NOT BAD!",   cls: "banner-good"  },
  { min: 25,  emoji: "📉", phrase: "WAY OFF!",   cls: "banner-ok"    },
  { min: 1,   emoji: "😬", phrase: "ROUGH!",     cls: "banner-ok"    },
  { min: 0,   emoji: "💀", phrase: "TOTAL MISS", cls: "banner-zero"  },
];

function getTier(pts, zapped) {
  if (zapped) return { emoji: "💥", phrase: "ZAPPED! −1 LIFE", cls: "banner-zap" };
  return TIERS.find(t => pts >= t.min) || TIERS[TIERS.length - 1];
}

export default function MyScoreBanner({ pts, zapped = false }) {
  const [displayed, setDisplayed] = useState(0);
  const [visible, setVisible] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const t = setTimeout(() => {
      setVisible(true);
      if (pts <= 0) return;
      const begin = Date.now();
      const dur = Math.min(900, 300 + pts * 5);
      function frame() {
        const p = Math.min(1, (Date.now() - begin) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplayed(Math.round(pts * eased));
        if (p < 1) requestAnimationFrame(frame);
        else setDisplayed(pts);
      }
      requestAnimationFrame(frame);
    }, 120);
    return () => clearTimeout(t);
  }, [pts]);

  const tier = getTier(pts, zapped);

  return (
    <div className={`my-score-banner${visible ? " banner-visible" : ""} ${tier.cls}`}>
      <span className="banner-emoji">{tier.emoji}</span>
      <span className="banner-phrase">{tier.phrase}</span>
      <span className="banner-pts">+{displayed} pts</span>
    </div>
  );
}
