import { useEffect, useRef } from 'react';
import { audio } from '../audio/engine';

export type WeatherKind = 'storm' | 'drizzle' | 'interior' | 'fog';

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  o: number;
}
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
}
interface Blob {
  x: number;
  y: number;
  r: number;
  vx: number;
  o: number;
}

/**
 * Canvas weather layer: rain with wind, drifting fog, hearth embers, fireflies and gentle,
 * photosensitivity-safe lightning (≤ 1 flash per 8 s, ≤ 35 % opacity). Pauses when hidden and
 * renders a single still frame under reduced motion.
 */
export function Weather({ kind, intensity, reducedMotion, lowPower }: { kind: WeatherKind; intensity: number; reducedMotion: boolean; lowPower: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;
    const dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.75);
    const scale = lowPower ? 0.45 : 1;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const rainCount = Math.round(
      (kind === 'storm' ? 260 + intensity * 340 : kind === 'drizzle' ? 110 : kind === 'fog' ? 30 : 0) * scale * Math.min(1.6, (w * h) / (1440 * 380)),
    );
    const wind = kind === 'storm' ? 0.28 + intensity * 0.35 : 0.12;
    const drops: Drop[] = Array.from({ length: rainCount }, () => ({
      x: Math.random() * w * 1.3 - w * 0.15,
      y: Math.random() * h,
      len: 10 + Math.random() * 18,
      speed: 9 + Math.random() * 9,
      o: 0.08 + Math.random() * 0.22,
    }));
    const blobs: Blob[] = Array.from({ length: Math.round((kind === 'interior' ? 0 : kind === 'fog' ? 9 : 6) * (lowPower ? 0.5 : 1)) }, () => ({
      x: Math.random() * w,
      y: h * (0.45 + Math.random() * 0.5),
      r: 160 + Math.random() * 260,
      vx: (Math.random() * 0.25 + 0.08) * (Math.random() < 0.5 ? -1 : 1),
      o: kind === 'fog' ? 0.12 + Math.random() * 0.08 : 0.05 + Math.random() * 0.05,
    }));
    const motes: Mote[] = [];
    const spawnMote = () => {
      if (kind === 'interior') {
        motes.push({ x: w * (0.46 + Math.random() * 0.08), y: h * 0.82, vx: (Math.random() - 0.5) * 0.4, vy: -0.6 - Math.random() * 0.9, life: 0, max: 90 + Math.random() * 120, r: 0.8 + Math.random() * 1.6 });
      } else if (kind === 'drizzle') {
        motes.push({ x: Math.random() * w, y: h * (0.55 + Math.random() * 0.35), vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.2, life: 0, max: 200 + Math.random() * 200, r: 1 + Math.random() * 1.3 });
      }
    };

    let nextFlash = performance.now() + 9000 + Math.random() * 8000;
    const lightningOn = (kind === 'storm' || kind === 'interior') && !reducedMotion;
    const flash = () => {
      const el = flashRef.current;
      if (!el) return;
      const strength = 0.14 + Math.random() * 0.2 * (0.5 + intensity);
      el.animate(
        [
          { opacity: 0 },
          { opacity: strength, offset: 0.08 },
          { opacity: strength * 0.25, offset: 0.2 },
          { opacity: strength * 0.75, offset: 0.3 },
          { opacity: 0 },
        ],
        { duration: 900, easing: 'ease-out' },
      );
      document.querySelectorAll<SVGRectElement>('.lightning-window').forEach((r) =>
        r.animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.1 }, { opacity: 0.1, offset: 0.3 }, { opacity: 0.4, offset: 0.4 }, { opacity: 0 }], { duration: 900 }),
      );
      setTimeout(() => audio.thunder(0.35 + intensity * 0.5), 600 + Math.random() * 1400);
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      // fog
      for (const b of blobs) {
        if (!reducedMotion) {
          b.x += b.vx;
          if (b.x - b.r > w) b.x = -b.r;
          if (b.x + b.r < 0) b.x = w + b.r;
        }
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, `rgba(205,215,220,${b.o})`);
        g.addColorStop(1, 'rgba(205,215,220,0)');
        ctx.fillStyle = g;
        ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      // rain
      if (drops.length) {
        ctx.lineCap = 'round';
        ctx.lineWidth = 1;
        for (const d of drops) {
          if (!reducedMotion) {
            d.y += d.speed;
            d.x += d.speed * wind;
            if (d.y > h + 20) {
              d.y = -20 - Math.random() * 60;
              d.x = Math.random() * w * 1.3 - w * 0.2;
            }
          }
          ctx.strokeStyle = `rgba(200,220,235,${d.o})`;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * wind, d.y - d.len);
          ctx.stroke();
        }
      }
      // embers / fireflies
      if (!reducedMotion && (kind === 'interior' || kind === 'drizzle') && motes.length < (lowPower ? 14 : 40) && Math.random() < 0.3) spawnMote();
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i]!;
        if (!reducedMotion) {
          m.life++;
          m.x += m.vx + Math.sin((t / 600) + i) * 0.15;
          m.y += m.vy;
        }
        const k = 1 - m.life / m.max;
        if (k <= 0) {
          motes.splice(i, 1);
          continue;
        }
        const pulse = kind === 'drizzle' ? 0.5 + 0.5 * Math.sin(t / 300 + i * 2) : 1;
        ctx.fillStyle = kind === 'interior' ? `rgba(255,${150 + Math.round(80 * k)},70,${0.85 * k})` : `rgba(210,255,150,${0.65 * k * pulse})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * (kind === 'drizzle' ? 1.2 : k + 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
      if (lightningOn && t > nextFlash) {
        flash();
        nextFlash = t + (16000 - intensity * 8000) * (0.7 + Math.random() * 0.8);
      }
    };

    const loop = (t: number) => {
      if (!running) return;
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    const onVis = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else if (running && !reducedMotion) {
        raf = requestAnimationFrame(loop);
      }
    };
    if (reducedMotion) draw(0);
    else raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [kind, intensity, reducedMotion, lowPower]);

  return (
    <>
      <canvas ref={canvasRef} className="weather" />
      <div ref={flashRef} className="lightning" />
    </>
  );
}
