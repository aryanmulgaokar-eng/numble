import { useEffect, useRef, useState } from "react";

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

  const tierClass =
    zapped      ? "banner-zap"   :
    pts === 100 ? "banner-exact" :
    pts >= 75   ? "banner-great" :
    pts >= 50   ? "banner-good"  :
    pts > 0     ? "banner-ok"    : "banner-zero";

  return (
    <div className={`my-score-banner${visible ? " banner-visible" : ""} ${tierClass}`}>
      {zapped ? (
        <span className="banner-zap-label">⚡ Zapped! −1 life</span>
      ) : (
        <>
          <span className="banner-sub">You earned this round</span>
          <span className="banner-pts">+{displayed} pts</span>
        </>
      )}
    </div>
  );
}
