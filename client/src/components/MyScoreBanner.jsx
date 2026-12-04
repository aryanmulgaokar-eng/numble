import { useEffect, useRef, useState } from "react";
import { getTier } from "../scoreTiers";

export default function MyScoreBanner({ pts, zapped = false }) {
  const [displayed, setDisplayed] = useState(0);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    // start count-up after the pop animation finishes
    const t = setTimeout(() => {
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
    }, 350);
    return () => clearTimeout(t);
  }, [pts]);

  const tier = getTier(pts, zapped);

  return (
    <div className="my-score-banner" style={{ borderColor: `${tier.color}60`, background: `${tier.color}12` }}>
      <span className="banner-emoji">{tier.emoji}</span>
      <span className="banner-phrase" style={{ color: tier.color }}>{tier.phrase}</span>
      <span className="banner-pts" style={{ color: tier.color }}>+{displayed} pts</span>
    </div>
  );
}
