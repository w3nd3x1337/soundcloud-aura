import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../context/PlayerContext';

export const VisualizerCanvas: React.FC<{ className?: string; bars?: number }> = React.memo(({
  className = '',
  bars = 48,
}) => {
  const { analyser, isPlaying, library } = usePlayer();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accentColorRef = useRef(library.settings.accentColor || '#22e568');
  accentColorRef.current = library.settings.accentColor || '#22e568';
  const styleMode = library.settings.visualizerStyle || 'bars';

  useEffect(() => {
    if (styleMode === 'off' || !library.settings.visualizerEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cachedGrad: CanvasGradient | null = null;
    let cachedGradKey = '';

    const rebuildGradient = (w: number, h: number, accent: string) => {
      const key = `${w}x${h}:${accent}`;
      if (cachedGrad && cachedGradKey === key) return cachedGrad;
      cachedGradKey = key;
      const grad = ctx.createLinearGradient(0, h, w, 0);
      grad.addColorStop(0, accent);
      grad.addColorStop(0.55, '#ffffff');
      grad.addColorStop(1, accent);
      cachedGrad = grad;
      return grad;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      cachedGrad = null;
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let idleTimerId = 0;
    let lastDrawTs = 0;
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(bars);
    const waveData = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(bars);
    let phase = 0;
    let hidden = document.hidden;

    const scheduleNext = () => {
      if (hidden) return;
      if (!isPlaying) {
        // Sleep ~66ms between idle wave frames instead of waking JS 60 times/sec!
        idleTimerId = window.setTimeout(() => {
          idleTimerId = 0;
          if (!hidden) rafId = requestAnimationFrame(render);
        }, 66);
      } else {
        rafId = requestAnimationFrame(render);
      }
    };

    const render = (now: number) => {
      rafId = 0;
      if (hidden) return;

      // Cap active visualizer at crisp 60fps so 144/180/240Hz monitors don't burn 3x-4x GPU/CPU
      if (isPlaying && lastDrawTs > 0 && now - lastDrawTs < 15.5) {
        rafId = requestAnimationFrame(render);
        return;
      }
      lastDrawTs = now;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const accent = accentColorRef.current || '#22e568';
      const grad = rebuildGradient(w, h, accent);

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(waveData);
      } else {
        phase += 0.035;
        for (let i = 0; i < freqData.length; i++) {
          freqData[i] = isPlaying
            ? Math.floor((Math.sin(phase + i * 0.45) * 0.5 + 0.5) * 90 + 25)
            : Math.floor((Math.sin(phase * 0.4 + i * 0.3) * 0.5 + 0.5) * 16 + 8);
          waveData[i] = 128 + Math.sin(phase + i * 0.25) * (isPlaying ? 34 : 8);
        }
      }

      if (styleMode === 'wave') {
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4 * dpr;
        ctx.beginPath();
        const len = Math.min(waveData.length, 96);
        for (let i = 0; i < len; i++) {
          const x = (i / (len - 1)) * w;
          const v = (waveData[i] - 128) / 128;
          const y = h * 0.5 + v * h * 0.45;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (styleMode === 'dots') {
        const gap = 4 * dpr;
        const step = Math.max(1, Math.floor((freqData.length * 0.72) / bars));
        const colW = (w - gap * (bars - 1)) / bars;
        ctx.fillStyle = grad;
        for (let i = 0; i < bars; i++) {
          const val = (freqData[Math.min(freqData.length - 1, i * step)] || 0) / 255;
          const x = i * (colW + gap) + colW / 2;
          const y = h - Math.max(4 * dpr, val * h * 0.85);
          ctx.globalAlpha = 0.4 + val * 0.6;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(2 * dpr, colW * 0.38), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (styleMode === 'mirror') {
        const half = Math.floor(bars / 2);
        const gap = 3 * dpr;
        const barW = Math.max(2 * dpr, (w - gap * (bars - 1)) / bars);
        const step = Math.max(1, Math.floor((freqData.length * 0.68) / half));
        ctx.fillStyle = grad;
        for (let i = 0; i < half; i++) {
          const val = (freqData[Math.min(freqData.length - 1, i * step)] || 0) / 255;
          const barH = Math.max(4 * dpr, val * h * 0.92);
          const y = (h - barH) / 2;
          ctx.globalAlpha = 0.35 + val * 0.65;
          // Left from center
          ctx.beginPath();
          ctx.roundRect((half - 1 - i) * (barW + gap), y, barW, barH, barW / 2);
          ctx.fill();
          // Right from center
          ctx.beginPath();
          ctx.roundRect((half + i) * (barW + gap), y, barW, barH, barW / 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        // Classic bars
        const gap = 4 * dpr;
        const barW = Math.max(2 * dpr, (w - gap * (bars - 1)) / bars);
        const step = Math.max(1, Math.floor((freqData.length * 0.72) / bars));
        ctx.fillStyle = grad;
        for (let i = 0; i < bars; i++) {
          const val = (freqData[Math.min(freqData.length - 1, i * step)] || 0) / 255;
          const barH = Math.max(4 * dpr, val * h * 0.92);
          const x = i * (barW + gap);
          const y = (h - barH) / 2;
          ctx.globalAlpha = 0.35 + val * 0.65;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, barW / 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      scheduleNext();
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden) {
        if (idleTimerId) {
          window.clearTimeout(idleTimerId);
          idleTimerId = 0;
        }
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId && !idleTimerId) {
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!hidden) rafId = requestAnimationFrame(render);
    return () => {
      if (idleTimerId) window.clearTimeout(idleTimerId);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [analyser, isPlaying, bars, library.settings.visualizerEnabled, styleMode]);

  if (styleMode === 'off' || !library.settings.visualizerEnabled) return null;
  return <canvas ref={canvasRef} className={`w-full h-full block ${className}`} />;
});
