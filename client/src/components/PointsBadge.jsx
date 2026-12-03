import { useEffect, useRef, useState } from "react";

export default function PointsBadge({ pts, revealed, delay = 0 }) {
  const [displayed, setDisplayed] = useState(0);
  const [started, setStarted] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (!revealed || ran.current) return;
    ran.current = true;
    const t = setTimeout(() => {
      setStarted(true);
      if (pts === 0) { setDisplayed(0); return; }
      const begin = Date.now();
      const dur = Math.min(650, 200 + pts * 4);
      function frame() {
        const p = Math.min(1, (Date.now() - begin) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplayed(Math.round(pts * eased));
        if (p < 1) requestAnimationFrame(frame);
        else setDisplayed(pts);
      }
      requestAnimationFrame(frame);
    }, delay);
    return () => clearTimeout(t);
  }, [revealed, pts, delay]);

  const cls = ["result-pts"];
  if (started) cls.push("pts-revealed");
  if (pts === 100)     cls.push("pts-exact");
  else if (pts >= 75)  cls.push("pts-great");
  else if (pts >= 50)  cls.push("pts-good");

  return <span className={cls.join(" ")}>+{displayed} pts</span>;
}
