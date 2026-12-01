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
    let nextShoot = rand(200, 400);
    let stars = [];
    let bgCanvas = null;   // pre-rendered static layer

    // ── Static background layer (nebulas + planet + earth + moon + galaxy + etc) ──
    function buildBgCanvas(W, H) {
      bgCanvas = document.createElement("canvas");
      bgCanvas.width = W;
      bgCanvas.height = H;
      const b = bgCanvas.getContext("2d");

      // Base space
      b.fillStyle = "#04040f";
      b.fillRect(0, 0, W, H);

      // ── NEBULA CLOUDS (vibrant, filling the margins) ──────────────────────
      const nebulas = [
        // Large purple cloud — left side center
        { x: 0.1,  y: 0.42, r: 0.42, c: [130, 30, 220], a: 0.42 },
        // Deep blue — right side middle
        { x: 0.88, y: 0.50, r: 0.38, c: [20,  50, 200], a: 0.38 },
        // Teal/cyan — lower center-right
        { x: 0.75, y: 0.78, r: 0.28, c: [0,  140, 180], a: 0.32 },
        // Pink/magenta — upper right of content (visible)
        { x: 0.6,  y: 0.18, r: 0.30, c: [200, 20, 130], a: 0.22 },
        // Amber/orange — lower left margin
        { x: 0.08, y: 0.80, r: 0.28, c: [200, 100, 20], a: 0.18 },
        // Violet — upper left corner
        { x: 0.05, y: 0.12, r: 0.32, c: [100, 20, 200], a: 0.35 },
        // Blue glow — lower right
        { x: 0.92, y: 0.85, r: 0.22, c: [30,  80, 220], a: 0.30 },
        // Soft pink — mid screen, wide and faint
        { x: 0.48, y: 0.55, r: 0.55, c: [160, 30, 160], a: 0.08 },
      ];

      for (const n of nebulas) {
        const x = n.x * W, y = n.y * H, r = n.r * Math.min(W, H);
        const grd = b.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0,    `rgba(${n.c},${n.a})`);
        grd.addColorStop(0.35, `rgba(${n.c},${(n.a * 0.5).toFixed(2)})`);
        grd.addColorStop(0.65, `rgba(${n.c},${(n.a * 0.15).toFixed(2)})`);
        grd.addColorStop(1,    `rgba(${n.c},0)`);
        b.fillStyle = grd;
        b.fillRect(0, 0, W, H);
      }

      // ── EARTH — lower-left, partially visible ─────────────────────────────
      const er = Math.min(W, H) * 0.1;
      const ecx = er * 0.5, ecy = H - er * 0.5;
      const atmGrd = b.createRadialGradient(ecx, ecy, er*0.9, ecx, ecy, er*1.7);
      atmGrd.addColorStop(0,   "rgba(60,160,255,0)");
      atmGrd.addColorStop(0.4, "rgba(60,160,255,0.12)");
      atmGrd.addColorStop(1,   "rgba(0,0,0,0)");
      b.fillStyle = atmGrd;
      b.fillRect(0, 0, W, H);
      const earthGrd = b.createRadialGradient(ecx - er*0.25, ecy - er*0.3, er*0.05, ecx, ecy, er);
      earthGrd.addColorStop(0,   "#1a6ea8");
      earthGrd.addColorStop(0.3, "#1b8c5a");
      earthGrd.addColorStop(0.65,"#1555a0");
      earthGrd.addColorStop(1,   "#081528");
      b.fillStyle = earthGrd;
      b.beginPath(); b.arc(ecx, ecy, er, 0, Math.PI * 2); b.fill();
      // Cloud patches
      b.fillStyle = "rgba(255,255,255,0.14)";
      [[0.3,0.6],[0.55,0.3],[0.7,0.65]].forEach(([ox,oy]) => {
        const lx = ecx + (ox*2-1)*er*0.75, ly = ecy - (oy*2-1)*er*0.75;
        if ((lx-ecx)**2 + (ly-ecy)**2 < (er*0.88)**2) b.fillRect(lx-3, ly-2, 10, 4);
      });

      // ── SATURN-LIKE PLANET — upper-right ─────────────────────────────────
      const pr = Math.min(W, H) * 0.1;
      const pcx = W - pr * 0.6, pcy = pr * 0.6;
      // Back ring
      b.save(); b.translate(pcx, pcy); b.rotate(-0.28); b.scale(1, 0.24);
      b.beginPath(); b.arc(0, 0, pr*1.65, Math.PI, Math.PI*2);
      b.strokeStyle = "rgba(168,85,247,0.25)"; b.lineWidth = pr*0.38/0.24; b.stroke();
      b.restore();
      // Planet body
      const pGrd = b.createRadialGradient(pcx-pr*0.3, pcy-pr*0.28, pr*0.08, pcx, pcy, pr);
      pGrd.addColorStop(0,   "#2e1058"); pGrd.addColorStop(0.4, "#1a0840");
      pGrd.addColorStop(0.8, "#0e0528"); pGrd.addColorStop(1,   "#060215");
      b.fillStyle = pGrd; b.beginPath(); b.arc(pcx, pcy, pr, 0, Math.PI*2); b.fill();
      // Bands
      [["rgba(80,20,160,0.3)",-0.38],["rgba(40,10,100,0.22)",0],["rgba(100,30,180,0.22)",0.38]].forEach(([col,oy]) => {
        b.save(); b.beginPath(); b.arc(pcx, pcy, pr*0.95, 0, Math.PI*2); b.clip();
        b.fillStyle = col; b.fillRect(pcx-pr, pcy+oy*pr-5, pr*2, 10); b.restore();
      });
      // Front ring
      b.save(); b.translate(pcx, pcy); b.rotate(-0.28); b.scale(1, 0.24);
      b.beginPath(); b.arc(0, 0, pr*1.65, 0, Math.PI);
      b.strokeStyle = "rgba(168,85,247,0.5)"; b.lineWidth = pr*0.38/0.24; b.stroke();
      b.beginPath(); b.arc(0, 0, pr*1.5, 0, Math.PI);
      b.strokeStyle = "rgba(210,160,255,0.22)"; b.lineWidth = pr*0.07/0.24; b.stroke();
      b.restore();
      // Glow
      const pgGrd = b.createRadialGradient(pcx, pcy, pr*0.85, pcx, pcy, pr*1.3);
      pgGrd.addColorStop(0, "rgba(168,85,247,0)");
      pgGrd.addColorStop(0.6,"rgba(168,85,247,0.1)");
      pgGrd.addColorStop(1,  "rgba(0,0,0,0)");
      b.fillStyle = pgGrd; b.beginPath(); b.arc(pcx, pcy, pr*1.3, 0, Math.PI*2); b.fill();

      // ── MOON — left margin, mid-height ───────────────────────────────────
      const mr = Math.min(W, H) * 0.052;
      const mcx = W * 0.075, mcy = H * 0.46;
      // Glow
      const mgGrd = b.createRadialGradient(mcx, mcy, mr*0.9, mcx, mcy, mr*1.5);
      mgGrd.addColorStop(0,   "rgba(200,200,220,0)");
      mgGrd.addColorStop(0.5, "rgba(200,200,220,0.07)");
      mgGrd.addColorStop(1,   "rgba(0,0,0,0)");
      b.fillStyle = mgGrd; b.beginPath(); b.arc(mcx, mcy, mr*1.5, 0, Math.PI*2); b.fill();
      // Moon body
      const moonGrd = b.createRadialGradient(mcx-mr*0.28, mcy-mr*0.28, mr*0.05, mcx, mcy, mr);
      moonGrd.addColorStop(0,   "#c5c5d0"); moonGrd.addColorStop(0.5, "#8a8a9a");
      moonGrd.addColorStop(1,   "#3a3a4c");
      b.fillStyle = moonGrd; b.beginPath(); b.arc(mcx, mcy, mr, 0, Math.PI*2); b.fill();
      // Craters (pixel-style)
      [[0.28,0.28,0.2],[-.38,0.1,0.14],[0.1,-.38,0.11],[-0.18,0.5,0.1]].forEach(([ox,oy,cr]) => {
        const lx = mcx + ox*mr, ly = mcy + oy*mr;
        b.fillStyle = "rgba(0,0,0,0.32)";
        b.beginPath(); b.arc(lx, ly, cr*mr, 0, Math.PI*2); b.fill();
        b.fillStyle = "rgba(255,255,255,0.1)";
        b.beginPath(); b.arc(lx-cr*mr*0.3, ly-cr*mr*0.3, cr*mr*0.85, 0, Math.PI*2); b.fill();
      });

      // ── GALAXY CLUSTER — right margin, lower ─────────────────────────────
      const gcx = W * 0.90, gcy = H * 0.66;
      for (let i = 0; i < 80; i++) {
        const angle = (i / 80) * Math.PI * 5;
        const dist = (i / 80) * 36;
        const gx = gcx + Math.cos(angle) * dist;
        const gy = gcy + Math.sin(angle) * dist * 0.38;
        const alpha = (1 - i/80) * 0.55 + 0.05;
        const pSize = i < 12 ? 2 : 1;
        b.fillStyle = `rgba(210,190,255,${alpha.toFixed(2)})`;
        b.fillRect(Math.round(gx), Math.round(gy), pSize, pSize);
      }
      // Galaxy glow
      const ggGrd = b.createRadialGradient(gcx, gcy, 0, gcx, gcy, 50);
      ggGrd.addColorStop(0,   "rgba(180,160,255,0.2)");
      ggGrd.addColorStop(0.5, "rgba(180,160,255,0.06)");
      ggGrd.addColorStop(1,   "rgba(0,0,0,0)");
      b.fillStyle = ggGrd; b.fillRect(gcx-55, gcy-55, 110, 110);

      // ── PIXEL ASTEROIDS ───────────────────────────────────────────────────
      const asteroids = [
        { x: W*0.07, y: H*0.26, s: 3 },
        { x: W*0.93, y: H*0.40, s: 2 },
        { x: W*0.06, y: H*0.72, s: 4 },
        { x: W*0.90, y: H*0.82, s: 2 },
        { x: W*0.12, y: H*0.90, s: 3 },
      ];
      const ashape = [[0,1],[1,1],[2,1],[3,1],[0,2],[1,2],[2,2],[3,2],[1,3],[2,3]];
      for (const a of asteroids) {
        for (const [dx, dy] of ashape) {
          const alpha = 0.18 + ((dx+dy)%3)*0.07;
          b.fillStyle = `rgba(145,135,160,${alpha.toFixed(2)})`;
          b.fillRect(a.x + dx*a.s - a.s, a.y + dy*a.s - a.s, a.s, a.s);
        }
      }

      // ── PIXEL SPACE STATION — left margin ────────────────────────────────
      const ssx = W * 0.10, ssy = H * 0.68, sp = 3;
      // Left solar panel
      for (let iy=0;iy<3;iy++) for (let ix=0;ix<4;ix++)
        { b.fillStyle="rgba(80,140,200,0.45)"; b.fillRect(ssx+ix*sp, ssy+iy*sp, sp-1, sp-1); }
      // Connecting arm
      for (let ix=4;ix<6;ix++)
        { b.fillStyle="rgba(180,180,200,0.4)"; b.fillRect(ssx+ix*sp, ssy+sp, sp-1, sp-1); }
      // Body
      for (let iy=0;iy<3;iy++) for (let ix=6;ix<9;ix++)
        { b.fillStyle="rgba(200,200,220,0.5)"; b.fillRect(ssx+ix*sp, ssy+iy*sp, sp-1, sp-1); }
      // Right arm
      for (let ix=9;ix<11;ix++)
        { b.fillStyle="rgba(180,180,200,0.4)"; b.fillRect(ssx+ix*sp, ssy+sp, sp-1, sp-1); }
      // Right solar panel
      for (let iy=0;iy<3;iy++) for (let ix=11;ix<15;ix++)
        { b.fillStyle="rgba(80,140,200,0.45)"; b.fillRect(ssx+ix*sp, ssy+iy*sp, sp-1, sp-1); }
      // Antenna
      b.fillStyle="rgba(200,220,255,0.35)"; b.fillRect(ssx+7*sp, ssy-sp, sp-1, sp-1);
      b.fillRect(ssx+7*sp, ssy-sp*2, sp-1, sp-1);

      // ── CONSTELLATION LINES (very faint) ──────────────────────────────────
      // A tiny rocket shape in the right margin
      const conStars = [
        [0.86,0.28],[0.88,0.24],[0.90,0.20],[0.88,0.16],  // body + nose
        [0.86,0.28],[0.84,0.33],[0.86,0.28],[0.90,0.33],  // fins
      ].map(([rx,ry]) => [rx*W, ry*H]);
      b.strokeStyle = "rgba(168,85,247,0.12)"; b.lineWidth = 0.8;
      b.beginPath();
      conStars.forEach(([cx2,cy2],i) => i===0 ? b.moveTo(cx2,cy2) : b.lineTo(cx2,cy2));
      b.stroke();
      conStars.forEach(([cx2,cy2]) => {
        b.fillStyle="rgba(255,255,255,0.65)"; b.fillRect(Math.round(cx2), Math.round(cy2), 2, 2);
      });
    }

    // ── Animated stars ─────────────────────────────────────────────────────
    function buildStars(W, H) {
      stars = Array.from({ length: 320 }, () => ({
        x: rand(0, W),
        y: rand(0, H),
        size: Math.random() < 0.72 ? 1 : 2,
        baseAlpha: rand(0.28, 0.95),
        speed: rand(0.22, 1.2),
        phase: rand(0, Math.PI * 2),
        color: Math.random() < 0.08 ? [210,190,255]
             : Math.random() < 0.07 ? [180,220,255]
             : [255,255,255],
      }));
    }

    function drawStars() {
      for (const s of stars) {
        const flicker = Math.sin(time * s.speed + s.phase) * 0.5 + 0.5;
        const a = s.baseAlpha * (0.3 + 0.7 * flicker);
        ctx.fillStyle = `rgba(${s.color[0]},${s.color[1]},${s.color[2]},${a.toFixed(2)})`;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
    }

    // ── Shooting stars ──────────────────────────────────────────────────────
    function drawShootingStars() {
      for (const ss of shootingStars) {
        const progress = ss.life / ss.maxLife;
        const alpha = Math.sin(progress * Math.PI) * 0.9;
        const tx = ss.vx * 10, ty = ss.vy * 10;
        const grd = ctx.createLinearGradient(ss.x, ss.y, ss.x-tx, ss.y-ty);
        grd.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(2)})`);
        grd.addColorStop(1, "transparent");
        ctx.strokeStyle = grd; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(ss.x, ss.y); ctx.lineTo(ss.x-tx, ss.y-ty); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(ss.x), Math.round(ss.y), 2, 2);
        ss.x += ss.vx; ss.y += ss.vy; ss.life++;
      }
      shootingStars = shootingStars.filter(ss => ss.life < ss.maxLife);
    }

    // ── Periodic comet ──────────────────────────────────────────────────────
    function drawComet(W, H) {
      const cycleLen = 500;
      const phase = time % cycleLen;
      if (phase > 160) return;
      const p = phase / 160;
      const cx2 = -80 + p * (W + 160);
      const cy2 = H * 0.3 - Math.sin(p * Math.PI) * H * 0.1;
      const tailLen = 70;
      const alpha = Math.sin(p * Math.PI) * 0.85;
      const grd = ctx.createLinearGradient(cx2, cy2, cx2-tailLen, cy2+20);
      grd.addColorStop(0,   `rgba(190,235,255,${alpha.toFixed(2)})`);
      grd.addColorStop(0.4, `rgba(140,200,255,${(alpha*0.5).toFixed(2)})`);
      grd.addColorStop(1,    "transparent");
      ctx.strokeStyle = grd; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2-tailLen, cy2+20); ctx.stroke();
      // secondary thinner tail
      ctx.strokeStyle = `rgba(230,250,255,${(alpha*0.4).toFixed(2)})`; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2-tailLen*0.8, cy2+28); ctx.stroke();
      // Head
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(cx2), Math.round(cy2), 3, 3);
      ctx.fillStyle = `rgba(190,235,255,${(alpha*0.5).toFixed(2)})`;
      ctx.fillRect(Math.round(cx2)-1, Math.round(cy2)-1, 5, 5);
    }

    // ── Resize + init ───────────────────────────────────────────────────────
    function resize() {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
      buildBgCanvas(canvas.width, canvas.height);
      buildStars(canvas.width, canvas.height);
    }

    // ── Main loop ───────────────────────────────────────────────────────────
    function loop() {
      const W = canvas.width, H = canvas.height;

      // Blit pre-rendered static background
      if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0);
      else { ctx.fillStyle = "#04040f"; ctx.fillRect(0,0,W,H); }

      drawStars();
      drawShootingStars();
      drawComet(W, H);

      nextShoot--;
      if (nextShoot <= 0) {
        shootingStars.push({
          x: rand(W*0.05, W*0.6), y: rand(0, H*0.4),
          vx: rand(5,9), vy: rand(1.5,3.5),
          life: 0, maxLife: rand(45, 72),
        });
        nextShoot = rand(260, 520);
      }

      time += 0.016;
      raf = requestAnimationFrame(loop);
    }

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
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
