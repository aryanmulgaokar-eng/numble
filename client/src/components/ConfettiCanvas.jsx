import { useEffect, useRef } from "react";

const COLORS = [
  "#6c63ff","#22d3a0","#f87171","#fbbf24","#f97316",
  "#a78bfa","#34d399","#60a5fa","#f472b6","#facc15",
];

export default function ConfettiCanvas({ active, duration = 3200 }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!active) return;
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext("2d");

    const pieces = Array.from({ length: 120 }, (_, i) => ({
      x:    Math.random() * canvas.width,
      y:    -20 - Math.random() * canvas.height * 0.4,
      vx:   (Math.random() - 0.5) * 7,
      vy:   Math.random() * 4 + 2,
      size: Math.random() * 9 + 4,
      color: COLORS[i % COLORS.length],
      rot:  Math.random() * Math.PI * 2,
      rotV: (Math.random() - 0.5) * 0.18,
      shape: Math.random() > 0.5 ? "rect" : "circle",
    }));

    const start = Date.now();
    let raf;

    function frame() {
      const elapsed = Date.now() - start;
      if (elapsed > duration) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const fade = elapsed > duration - 900 ? (1 - (elapsed - (duration - 900)) / 900) : 1;
      ctx.globalAlpha = Math.max(0, fade);

      for (const p of pieces) {
        p.x  += p.vx;
        p.y  += p.vy;
        p.vy += 0.07;
        p.rot += p.rotV;
        if (p.y > canvas.height + 12) {
          p.y = -12;
          p.x = Math.random() * canvas.width;
          p.vy = Math.random() * 3 + 2;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [active, duration]);

  if (!active) return null;
  return (
    <canvas
      ref={ref}
      style={{
        position: "fixed", inset: 0,
        pointerEvents: "none",
        zIndex: 9999,
      }}
    />
  );
}
