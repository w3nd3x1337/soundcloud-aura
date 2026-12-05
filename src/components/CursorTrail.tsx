import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../context/PlayerContext';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'bubble' | 'pixel' | 'ring';
}

interface RibbonPoint {
  x: number;
  y: number;
  life: number;
}

const MAX_PARTICLES = 72;
const MAX_RIBBON = 26;

/** Pre-renders a glowing 4-point star sprite once per accent color (eliminates costly per-frame ctx.shadowBlur). */
function createStarSprite(accent: string): HTMLCanvasElement {
  const size = 40;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return off;

  const halo = octx.createRadialGradient(half, half, 0, half, half, half);
  halo.addColorStop(0, accent);
  halo.addColorStop(0.42, accent);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  octx.globalAlpha = 0.55;
  octx.fillStyle = halo;
  octx.fillRect(0, 0, size, size);

  octx.globalAlpha = 1;
  octx.fillStyle = accent;
  octx.beginPath();
  const r = 11;
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.35;
    const a = (i * Math.PI) / 4;
    const px = half + Math.cos(a) * rad;
    const py = half + Math.sin(a) * rad;
    if (i === 0) octx.moveTo(px, py);
    else octx.lineTo(px, py);
  }
  octx.closePath();
  octx.fill();
  return off;
}

export const CursorTrail: React.FC = React.memo(() => {
  const { library } = usePlayer();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accentColorRef = useRef(library.settings.accentColor || '#22e568');
  accentColorRef.current = library.settings.accentColor || '#22e568';
  const mode = library.settings.cursorTrail || 'none';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode === 'none') return;
    // Standard synchronized 2D context (desynchronized: true breaks alpha swapchain on Windows WebView2!)
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastFrameTime = 0;
    let canvasDirty = false;
    let hidden = document.hidden;
    const particles: Particle[] = [];
    const ribbon: RibbonPoint[] = [];
    let lastX = -999;
    let lastY = -999;

    let starSprite: HTMLCanvasElement | null = null;
    let starSpriteAccent = '';

    const getStarSprite = (accent: string) => {
      if (!starSprite || starSpriteAccent !== accent) {
        starSprite = createStarSprite(accent);
        starSpriteAccent = accent;
      }
      return starSprite;
    };

    const wakeLoop = () => {
      if (!rafId && !hidden) {
        lastFrameTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const onMove = (e: PointerEvent) => {
      if (hidden) return;
      const x = e.clientX;
      const y = e.clientY;
      const dx = lastX === -999 ? 0 : x - lastX;
      const dy = lastY === -999 ? 0 : y - lastY;
      const dist = Math.hypot(dx, dy);
      lastX = x;
      lastY = y;

      if (mode === 'ribbon') {
        ribbon.push({ x, y, life: 1 });
        if (ribbon.length > MAX_RIBBON) ribbon.shift();
      } else if (mode === 'sparkles' && dist > 2) {
        const count = Math.min(3, Math.max(1, Math.floor(dist / 10)));
        for (let i = 0; i < count; i++) {
          if (particles.length >= MAX_PARTICLES) particles.shift();
          particles.push({
            x: x + (Math.random() - 0.5) * 8,
            y: y + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 1.8,
            vy: (Math.random() - 0.5) * 1.8 - 0.4,
            size: 2.2 + Math.random() * 3,
            alpha: 1,
            life: 0,
            maxLife: 24 + Math.random() * 14,
            kind: 'spark',
          });
        }
      } else if (mode === 'bubbles' && dist > 5) {
        if (particles.length >= MAX_PARTICLES) particles.shift();
        particles.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -(0.6 + Math.random() * 1.1),
          size: 4 + Math.random() * 6,
          alpha: 0.75,
          life: 0,
          maxLife: 34 + Math.random() * 18,
          kind: 'bubble',
        });
      } else if (mode === 'pixels' && dist > 3) {
        for (let i = 0; i < 2; i++) {
          if (particles.length >= MAX_PARTICLES) particles.shift();
          particles.push({
            x: Math.round(x / 6) * 6 + (Math.random() - 0.5) * 10,
            y: Math.round(y / 6) * 6 + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 1.4,
            vy: 0.5 + Math.random() * 1.2,
            size: 5 + Math.floor(Math.random() * 4),
            alpha: 0.95,
            life: 0,
            maxLife: 22 + Math.random() * 10,
            kind: 'pixel',
          });
        }
      } else if (mode === 'rings' && dist > 16) {
        if (particles.length >= MAX_PARTICLES) particles.shift();
        particles.push({
          x,
          y,
          vx: 0,
          vy: 0,
          size: 4,
          alpha: 0.7,
          life: 0,
          maxLife: 26,
          kind: 'ring',
        });
      }

      if (particles.length > 0 || ribbon.length > 0) {
        wakeLoop();
      }
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden && (particles.length > 0 || ribbon.length > 0)) {
        wakeLoop();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    const tick = (now: number) => {
      rafId = 0;
      if (hidden) return;

      if (particles.length === 0 && ribbon.length === 0) {
        if (canvasDirty) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          canvasDirty = false;
        }
        return;
      }

      // Smooth time-based step normalized to 60fps
      const dtSec = lastFrameTime > 0 ? Math.min(0.05, Math.max(0.004, (now - lastFrameTime) / 1000)) : 1 / 60;
      lastFrameTime = now;
      const step = dtSec * 60;

      canvasDirty = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const accent = accentColorRef.current || '#22e568';

      // Ribbon trail — dual-pass neon glow without costly per-segment shadowBlur!
      if (ribbon.length > 1) {
        ctx.strokeStyle = accent;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const len = ribbon.length;

        // Soft outer glow pass
        for (let i = 1; i < len; i++) {
          const p0 = ribbon[i - 1];
          const p1 = ribbon[i];
          const t = i / len;
          ctx.globalAlpha = t * p1.life * 0.24;
          ctx.lineWidth = Math.max(4, t * 14);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        // Crisp bright inner core pass
        for (let i = 1; i < len; i++) {
          const p0 = ribbon[i - 1];
          const p1 = ribbon[i];
          const t = i / len;
          ctx.globalAlpha = t * p1.life * 0.85;
          ctx.lineWidth = Math.max(1.2, t * 6.5);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        const decay = 0.055 * step;
        for (let i = ribbon.length - 1; i >= 0; i--) {
          ribbon[i].life -= decay;
          if (ribbon[i].life <= 0) ribbon.splice(i, 1);
        }
      } else if (ribbon.length === 1) {
        ribbon[0].life -= 0.055 * step;
        if (ribbon[0].life <= 0) ribbon.length = 0;
      }

      // Particles — pre-baked star sprite, zero shadowBlur, zero save/restore!
      if (particles.length > 0) {
        const sprite = mode === 'sparkles' ? getStarSprite(accent) : null;
        ctx.fillStyle = mode === 'bubbles' ? 'rgba(255,255,255,0.12)' : accent;
        ctx.strokeStyle = accent;

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += step;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const progress = p.life / p.maxLife;
          const fade = 1 - progress;
          p.x += p.vx * step;
          p.y += p.vy * step;

          ctx.globalAlpha = p.alpha * fade;
          if (p.kind === 'spark' && sprite) {
            const drawSize = p.size * (0.4 + fade * 0.8) * 3.4;
            const halfDraw = drawSize * 0.5;
            ctx.drawImage(sprite, p.x - halfDraw, p.y - halfDraw, drawSize, drawSize);
          } else if (p.kind === 'bubble') {
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.7 + progress * 0.6), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (p.kind === 'pixel') {
            ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size * fade, p.size * fade);
          } else if (p.kind === 'ring') {
            ctx.lineWidth = Math.max(1, 2.2 * fade);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size + progress * 28, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }

      if (particles.length > 0 || ribbon.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        // Clear final faded frame cleanly, then sleep at 0% CPU/GPU until next pointer move
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (particles.length === 0 && ribbon.length === 0 && canvasDirty) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            canvasDirty = false;
          } else if (particles.length > 0 || ribbon.length > 0) {
            wakeLoop();
          }
        });
      }
    };

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mode]);

  if (mode === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      style={{ transform: 'translateZ(0)' }}
      className="fixed inset-0 z-[90] w-full h-full pointer-events-none select-none"
    />
  );
});
