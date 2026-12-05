import React, { useEffect, useRef } from 'react';
import { apiUrl } from '../api';
import { usePlayer } from '../context/PlayerContext';

export const AmbientBackdrop: React.FC = React.memo(() => {
  const { currentTrack, analyser, isPlaying, library, wallpaperVersion } = usePlayer();
  const beatStageRef = useRef<HTMLDivElement | null>(null);
  const beatFlashRef = useRef<HTMLDivElement | null>(null);
  const particlesCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const accentColorRef = useRef(library.settings.accentColor || '#22e568');
  accentColorRef.current = library.settings.accentColor || '#22e568';

  const s = library.settings;
  const hasCustomFile = Boolean(s.wallpaperFile);
  const isVideoWallpaper = /\.(mp4|webm)$/i.test(s.wallpaperFile || '');
  const mode =
    s.backgroundMode === 'custom' && hasCustomFile
      ? 'custom'
      : s.backgroundMode === 'gradient'
        ? 'gradient'
        : 'artwork';

  const wallpaperUrl = hasCustomFile ? apiUrl(`/api/wallpaper?v=${wallpaperVersion}`) : '';
  const artwork = currentTrack?.artwork || '';

  const beatEnabled = s.beatReactiveEnabled !== false;
  const beatMode = s.beatReactiveMode || 'pulse';
  const beatIntensity = Math.min(1, Math.max(0.1, (s.beatReactiveIntensity ?? 55) / 100));
  const particlesMode = s.ambientParticles || 'none';

  // Pause video wallpaper while window is hidden/minimized to save GPU/video RAM (0 visual change when visible!)
  useEffect(() => {
    if (!isVideoWallpaper || mode !== 'custom') return;
    const syncVideo = () => {
      const vid = videoRef.current;
      if (!vid) return;
      if (document.hidden) {
        vid.pause();
      } else {
        vid.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', syncVideo);
    return () => document.removeEventListener('visibilitychange', syncVideo);
  }, [isVideoWallpaper, mode, wallpaperUrl]);

  // Audio-Reactive 60fps Beat Engine (works on Custom Photo/GIF/Video, Artwork, AND Gradient!)
  useEffect(() => {
    const stage = beatStageRef.current;
    const flash = beatFlashRef.current;
    if (!stage) return;

    if (!analyser || !isPlaying || !beatEnabled) {
      stage.style.transform = 'translate3d(0px, 0px, 0px) scale(1.04) rotate(0deg)';
      if (flash) flash.style.opacity = '0';
      return;
    }

    const bins = new Uint8Array(analyser.frequencyBinCount);
    let rafId = 0;
    let lastBeatTs = 0;
    let smoothBass = 0;
    let avgBass = 0.25;
    let shakeEnergy = 0;
    let flashEnergy = 0;
    let lastTransform = '';
    let lastOpacity = '';
    let hidden = document.hidden;

    const tick = (now: number) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      if (lastBeatTs > 0 && now - lastBeatTs < 15.5) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastBeatTs = now;
      analyser.getByteFrequencyData(bins);
      // Sub-bass & kick energy (first 10 bins)
      let bassSum = 0;
      for (let i = 0; i < 10; i++) bassSum += bins[i];
      const rawBass = bassSum / (10 * 255);

      // Fast attack, smooth exponential release
      smoothBass = rawBass > smoothBass
        ? smoothBass * 0.45 + rawBass * 0.55
        : smoothBass * 0.86 + rawBass * 0.14;

      // Transient kick hit detector
      avgBass = avgBass * 0.94 + rawBass * 0.06;
      const punch = Math.max(0, rawBass - avgBass * 1.08);
      if (punch > 0.04) {
        shakeEnergy = Math.min(1, shakeEnergy + punch * 3.8);
        flashEnergy = Math.min(1, flashEnergy + punch * 4.2);
      }
      shakeEnergy *= 0.82;
      flashEnergy *= 0.86;

      let scale = 1.04;
      let tx = 0;
      let ty = 0;
      let rot = 0;
      let flashAlpha = 0;

      if (beatMode === 'pulse') {
        scale = 1.04 + smoothBass * 0.095 * beatIntensity + punch * 0.05 * beatIntensity;
        flashAlpha = smoothBass * 0.22 * beatIntensity;
      } else if (beatMode === 'shake') {
        const amp = (14 * beatIntensity) * (shakeEnergy * 0.85 + smoothBass * 0.25);
        tx = (Math.random() * 2 - 1) * amp;
        ty = (Math.random() * 2 - 1) * amp;
        rot = (Math.random() * 2 - 1) * 1.45 * beatIntensity * shakeEnergy;
        scale = 1.06 + shakeEnergy * 0.045 * beatIntensity;
      } else if (beatMode === 'flash') {
        scale = 1.04 + smoothBass * 0.03 * beatIntensity;
        flashAlpha = Math.min(0.65, (flashEnergy * 0.55 + smoothBass * 0.25) * beatIntensity);
      } else if (beatMode === 'combo') {
        const amp = (11 * beatIntensity) * shakeEnergy;
        tx = (Math.random() * 2 - 1) * amp;
        ty = (Math.random() * 2 - 1) * amp;
        rot = (Math.random() * 2 - 1) * 1.15 * beatIntensity * shakeEnergy;
        scale = 1.05 + smoothBass * 0.085 * beatIntensity + shakeEnergy * 0.055 * beatIntensity;
        flashAlpha = Math.min(0.58, (flashEnergy * 0.45 + smoothBass * 0.2) * beatIntensity);
      }

      const nextTransform =
        tx === 0 && ty === 0 && rot === 0
          ? `translate3d(0px, 0px, 0px) scale(${scale.toFixed(4)})`
          : `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0px) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
      if (nextTransform !== lastTransform) {
        lastTransform = nextTransform;
        stage.style.transform = nextTransform;
      }
      if (flash) {
        const nextOpacity = flashAlpha < 0.002 ? '0' : flashAlpha.toFixed(3);
        if (nextOpacity !== lastOpacity) {
          lastOpacity = nextOpacity;
          flash.style.opacity = nextOpacity;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!hidden) rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [analyser, isPlaying, beatEnabled, beatMode, beatIntensity]);

  // Ambient Atmospheric Particles (dust, snow, stars, rain)
  useEffect(() => {
    const canvas = particlesCanvasRef.current;
    if (!canvas || particlesMode === 'none') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const count = particlesMode === 'rain' ? 75 : particlesMode === 'stars' ? 65 : 48;
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: particlesMode === 'rain' ? -1.4 : (Math.random() - 0.5) * 0.45,
      vy:
        particlesMode === 'rain'
          ? 9 + Math.random() * 6
          : particlesMode === 'snow'
            ? 0.65 + Math.random() * 1.15
            : particlesMode === 'dust'
              ? -(0.18 + Math.random() * 0.4)
              : 0,
      size:
        particlesMode === 'snow'
          ? 1.5 + Math.random() * 2.8
          : particlesMode === 'stars'
            ? 1 + Math.random() * 1.8
            : 1.2 + Math.random() * 2.2,
      alpha: 0.25 + Math.random() * 0.55,
      bucket: Math.floor(Math.random() * 3),
      phase: Math.random() * Math.PI * 2,
    }));

    let hidden = document.hidden;
    let lastTs = 0;
    const BUCKET_ALPHAS = [0.32, 0.55, 0.78];

    const render = (now: number) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      // Smooth 40fps cap with dt-normalized motion: identical visual smoothness on 60/144/240Hz monitors
      // while cutting GPU backdrop-filter re-blur work by up to 6x!
      if (lastTs > 0 && now - lastTs < 24) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const step = lastTs > 0 ? Math.min(3, Math.max(0.5, ((now - lastTs) / 1000) * 60)) : 1;
      lastTs = now;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const col = accentColorRef.current || '#22e568';

      if (particlesMode === 'rain') {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
      } else if (particlesMode === 'dust') {
        ctx.fillStyle = col;
      } else {
        ctx.fillStyle = '#ffffff';
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += 0.025 * step;
        if (particlesMode === 'snow') {
          p.x += (Math.sin(p.phase) * 0.5 + p.vx) * step;
          p.y += p.vy * step;
        } else if (particlesMode === 'stars') {
          p.alpha = 0.2 + ((Math.sin(p.phase * 1.6) + 1) / 2) * 0.72;
        } else {
          p.x += p.vx * step;
          p.y += p.vy * step;
        }

        if (p.y > h + 14) { p.y = -12; p.x = Math.random() * w; }
        if (p.y < -14) { p.y = h + 12; p.x = Math.random() * w; }
        if (p.x > w + 14) p.x = -12;
        if (p.x < -14) p.x = w + 12;
      }

      // Batch into 3 alpha passes (3 GPU draw calls instead of 75 per frame!)
      if (particlesMode === 'stars') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (let b = 0; b < 3; b++) {
          ctx.globalAlpha = BUCKET_ALPHAS[b];
          ctx.beginPath();
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (p.bucket !== b) continue;
            if (particlesMode === 'rain') {
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - 3, p.y + 15);
            } else {
              ctx.moveTo(p.x + p.size, p.y);
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            }
          }
          if (particlesMode === 'rain') ctx.stroke();
          else ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!hidden) rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [particlesMode]);

  const dimAlpha = Math.min(0.85, Math.max(0, (s.backgroundDim ?? 26) / 100));
  const bgBlur = Math.max(0, s.backgroundBlur ?? 4);
  const bgSat = Math.max(40, s.backgroundSaturate ?? 112);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none">
      <div className="absolute inset-0 bg-[#08090f]" />

      {/* Unified Beat-Reactive Stage (bleeds -inset-10 so shake/zoom never shows gaps!) */}
      <div
        ref={beatStageRef}
        className="absolute -inset-10 will-change-transform"
        style={{ transform: 'translate3d(0px, 0px, 0px) scale(1.04)' }}
      >
        {/* Mode 1: Real High-Quality Photo, GIF, or HD Looping MP4/WebM Wallpaper */}
        {mode === 'custom' && wallpaperUrl && (
          <div className="w-full h-full overflow-hidden">
            {isVideoWallpaper ? (
              <video
                ref={videoRef}
                key={wallpaperUrl}
                src={wallpaperUrl}
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover"
                style={{
                  filter: `${bgBlur > 0 ? `blur(${bgBlur}px) ` : ''}saturate(${bgSat}%)`,
                  transform: 'translateZ(0)',
                  backfaceVisibility: 'hidden',
                }}
              />
            ) : (
              <img
                key={wallpaperUrl}
                src={wallpaperUrl}
                alt=""
                decoding="async"
                className="w-full h-full object-cover"
                style={{
                  filter: `${bgBlur > 0 ? `blur(${bgBlur}px) ` : ''}saturate(${bgSat}%)`,
                  transform: 'translateZ(0)',
                  backfaceVisibility: 'hidden',
                }}
              />
            )}
          </div>
        )}

        {/* Mode 2: Dynamic Blurred Track Cover Art */}
        {mode === 'artwork' && (
          <div className="w-full h-full">
            {artwork ? (
              <img
                key={artwork}
                src={artwork}
                alt=""
                decoding="async"
                className="w-full h-full object-cover scale-125 transition-opacity duration-500"
                style={{
                  filter: `blur(${Math.max(18, bgBlur * 1.5 + 26)}px) saturate(${Math.max(150, bgSat)}%) brightness(0.72)`,
                  transform: 'translateZ(0)',
                  backfaceVisibility: 'hidden',
                }}
              />
            ) : (
              <div className="w-full h-full relative">
                <div
                  className="animate-orb-a absolute -top-[18%] -left-[12%] w-[58vw] h-[58vw] rounded-full"
                  style={{ background: 'radial-gradient(circle, var(--orb-1) 0%, transparent 68%)', filter: 'blur(72px)', willChange: 'transform', backfaceVisibility: 'hidden' }}
                />
                <div
                  className="animate-orb-b absolute -bottom-[20%] -right-[10%] w-[60vw] h-[60vw] rounded-full"
                  style={{ background: 'radial-gradient(circle, var(--orb-2) 0%, transparent 68%)', filter: 'blur(80px)', willChange: 'transform', backfaceVisibility: 'hidden' }}
                />
              </div>
            )}
          </div>
        )}

        {/* Mode 3: Ambient Mesh Gradient */}
        {mode === 'gradient' && (
          <div className="w-full h-full relative">
            <div
              className="animate-orb-a absolute -top-[16%] -left-[10%] w-[62vw] h-[62vw] rounded-full"
              style={{ background: 'radial-gradient(circle, var(--orb-1) 0%, transparent 68%)', filter: 'blur(80px)', willChange: 'transform', backfaceVisibility: 'hidden' }}
            />
            <div
              className="animate-orb-b absolute -bottom-[22%] -right-[10%] w-[64vw] h-[64vw] rounded-full"
              style={{ background: 'radial-gradient(circle, var(--orb-2) 0%, transparent 68%)', filter: 'blur(88px)', willChange: 'transform', backfaceVisibility: 'hidden' }}
            />
          </div>
        )}
      </div>

      {/* Beat-Reactive Edge Aura Flash */}
      <div
        ref={beatFlashRef}
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 0,
          willChange: 'opacity',
          background:
            'radial-gradient(circle at 50% 50%, transparent 38%, var(--accent-glow) 100%)',
        }}
      />

      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{ backgroundColor: `rgba(7, 8, 13, ${dimAlpha})` }}
      />

      {particlesMode !== 'none' && (
        <canvas ref={particlesCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      )}

      <div className="noise-overlay absolute inset-0" />
    </div>
  );
});
