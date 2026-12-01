import { useEffect, useRef } from "react";

function rand(min, max) { return min + Math.random() * (max - min); }

export default function SpaceBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    let raf;
    let time = 0;
    let shootingStars = [];
    let nextShoot = rand(300, 500);
    let stars = [];
    let cachedW = 0, cachedH = 0;

    function buildStars(W, H) {
      stars = Array.from({ length: 240 }, () => ({
        x: rand(0, W),
        y: rand(0, H),
        size: Math.random() < 0.72 ? 1 : 2,
        baseAlpha: rand(0.3, 1.0),
        speed: rand(0.25, 1.1),
        phase: rand(0, Math.PI * 2),
        color: Math.random() < 0.08 ? [200, 180, 255] : // purple-ish stars
               Math.random() < 0.08 ? [180, 220, 255] : // blue-ish stars
               [255, 255, 255],
      }));
    }

    function resize() {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
      if (canvas.width !== cachedW || canvas.height !== cachedH) {
        cachedW = canvas.width;
        cachedH = canvas.height;
        buildStars(canvas.width, canvas.height);
      }
    }

    // ── Draw nebula blobs ─────────────────────────────────────────────────────
    function drawNebulas(W, H) {
      const defs = [
        { rx: 0.12, ry: 0.22, r: 0.38, c: [120, 35, 210] },   // purple top-left
        { rx: 0.80, ry: 0.60, r: 0.30, c: [25,  55, 190] },   // blue right
        { rx: 0.50, ry: 0.90, r: 0.22, c: [0,  110, 180] },   // teal bottom
        { rx: 0.65, ry: 0.15, r: 0.20, c: [180,  30, 100] },  // faint pink top
      ];
      for (const n of defs) {
        const x = n.rx * W, y = n.ry * H, r = n.r * Math.min(W, H);
        const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0,   `rgba(${n.c},0.11)`);
        grd.addColorStop(0.4, `rgba(${n.c},0.05)`);
        grd.addColorStop(1,   `rgba(${n.c},0)`);
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // ── Draw Earth in lower-left corner ───────────────────────────────────────
    function drawEarth(W, H) {
      const r = Math.min(W, H) * 0.09;
      const cx = -r * 0.1; // partially off-screen left
      const cy = H + r * 0.1; // partially off-screen bottom

      // Atmosphere glow
      const atmGrd = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.5);
      atmGrd.addColorStop(0, "rgba(60,160,255,0.0)");
      atmGrd.addColorStop(0.5, "rgba(60,160,255,0.08)");
      atmGrd.addColorStop(1,  "rgba(0,0,0,0)");
      ctx.fillStyle = atmGrd;
      ctx.fillRect(0, 0, W, H);

      // Earth body
      const earthGrd = ctx.createRadialGradient(cx - r*0.25, cy - r*0.3, r*0.05, cx, cy, r);
      earthGrd.addColorStop(0,   "#1a6ea8");
      earthGrd.addColorStop(0.3, "#1b8c5a");
      earthGrd.addColorStop(0.6, "#1555a0");
      earthGrd.addColorStop(1,   "#081528");
      ctx.fillStyle = earthGrd;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Cloud swirls (pixel style — small white rects scattered on sphere)
      const cloudSeeds = [[0.3, 0.6], [0.55, 0.3], [0.7, 0.65], [0.2, 0.4], [0.8, 0.45]];
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      for (const [ox, oy] of cloudSeeds) {
        const lx = cx + (ox * 2 - 1) * r * 0.8;
        const ly = cy - (oy * 2 - 1) * r * 0.8;
        const dist = Math.sqrt((lx - cx)**2 + (ly - cy)**2);
        if (dist < r * 0.9) ctx.fillRect(lx - 3, ly - 2, 10, 4);
      }
    }

    // ── Draw planet with rings (upper-right) ──────────────────────────────────
    function drawPlanet(W, H) {
      const r = Math.min(W, H) * 0.095;
      const cx = W - r * 0.55;
      const cy = r * 0.55;

      // Ring — back half (behind planet)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.scale(1, 0.26);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.7, Math.PI, Math.PI * 2);
      ctx.strokeStyle = "rgba(168,85,247,0.22)";
      ctx.lineWidth = r * 0.4 / 0.26;
      ctx.stroke();
      ctx.restore();

      // Planet body
      const bodyGrd = ctx.createRadialGradient(cx - r*0.3, cy - r*0.28, r*0.08, cx, cy, r);
      bodyGrd.addColorStop(0,   "#2e1058");
      bodyGrd.addColorStop(0.4, "#1a0840");
      bodyGrd.addColorStop(0.8, "#0e0528");
      bodyGrd.addColorStop(1,   "#060215");
      ctx.fillStyle = bodyGrd;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Pixel-style bands on the planet
      const bandColors = ["rgba(80,20,160,0.25)", "rgba(40,10,100,0.2)", "rgba(100,30,180,0.18)"];
      for (let i = 0; i < bandColors.length; i++) {
        const by = cy - r * 0.4 + i * r * 0.35;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = bandColors[i];
        ctx.fillRect(cx - r, by - 4, r * 2, 8);
        ctx.restore();
      }

      // Ring — front half (in front of planet)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.scale(1, 0.26);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.7, 0, Math.PI);
      ctx.strokeStyle = "rgba(168,85,247,0.45)";
      ctx.lineWidth = r * 0.4 / 0.26;
      ctx.stroke();
      // Thin bright inner ring edge
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, Math.PI);
      ctx.strokeStyle = "rgba(200,140,255,0.2)";
      ctx.lineWidth = r * 0.06 / 0.26;
      ctx.stroke();
      ctx.restore();

      // Atmosphere glow
      const glowGrd = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.2);
      glowGrd.addColorStop(0,   "rgba(168,85,247,0)");
      glowGrd.addColorStop(0.6, "rgba(168,85,247,0.08)");
      glowGrd.addColorStop(1,   "rgba(0,0,0,0)");
      ctx.fillStyle = glowGrd;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // ── Draw twinkling pixel stars ─────────────────────────────────────────────
    function drawStars() {
      for (const s of stars) {
        const flicker = Math.sin(time * s.speed + s.phase) * 0.5 + 0.5;
        const a = s.baseAlpha * (0.35 + 0.65 * flicker);
        ctx.fillStyle = `rgba(${s.color[0]},${s.color[1]},${s.color[2]},${a.toFixed(2)})`;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
    }

    // ── Draw shooting stars ────────────────────────────────────────────────────
    function drawShootingStars(W, H) {
      for (const ss of shootingStars) {
        const progress = ss.life / ss.maxLife;
        const alpha = Math.sin(progress * Math.PI) * 0.9;
        const tx = ss.vx * 10, ty = ss.vy * 10;

        const grd = ctx.createLinearGradient(ss.x, ss.y, ss.x - tx, ss.y - ty);
        grd.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(2)})`);
        grd.addColorStop(1, "transparent");
        ctx.strokeStyle = grd;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ss.x, ss.y);
        ctx.lineTo(ss.x - tx, ss.y - ty);
        ctx.stroke();

        // Pixel head
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(ss.x), Math.round(ss.y), 2, 2);

        ss.x += ss.vx;
        ss.y += ss.vy;
        ss.life++;
      }
      shootingStars = shootingStars.filter(ss => ss.life < ss.maxLife);
    }

    // ── Main render loop ───────────────────────────────────────────────────────
    function loop() {
      const W = canvas.width, H = canvas.height;

      ctx.fillStyle = "#04040f";
      ctx.fillRect(0, 0, W, H);

      drawNebulas(W, H);
      drawEarth(W, H);
      drawPlanet(W, H);
      drawStars();
      drawShootingStars(W, H);

      // Spawn shooting stars
      nextShoot--;
      if (nextShoot <= 0) {
        shootingStars.push({
          x: rand(W * 0.05, W * 0.6),
          y: rand(0, H * 0.45),
          vx: rand(5, 9),
          vy: rand(1.5, 3.5),
          life: 0,
          maxLife: rand(45, 75),
        });
        nextShoot = rand(280, 560);
      }

      time += 0.016;
      raf = requestAnimationFrame(loop);
    }

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        zIndex: -1,
        pointerEvents: "none",
      }}
    />
  );
}
