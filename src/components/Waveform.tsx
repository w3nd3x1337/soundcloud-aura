import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, formatDuration } from '../api';
import type { SCComment } from '../types';
import { FadeText } from './ui/FadeText';

interface WaveformProps {
  waveformUrl?: string;
  seed?: number;
  progress: number; // 0..1
  duration: number; // ms
  onSeek?: (ms: number) => void;
  height?: number;
  barsCount?: number;
  comments?: SCComment[];
  compact?: boolean;
  className?: string;
}

const peakMemoryCache = new Map<string, number[]>();

function generateFallbackPeaks(seed: number, count: number): number[] {
  const out: number[] = [];
  let x = (seed % 99991) + 17;
  for (let i = 0; i < count; i++) {
    x = (x * 1664525 + 1013904223) % 4294967296;
    const envelope = Math.sin((i / count) * Math.PI) * 0.55 + 0.45;
    const val = ((x / 4294967296) * 0.72 + 0.22) * envelope;
    out.push(Math.min(1, Math.max(0.12, val)));
  }
  return out;
}

function resamplePeaks(peaks: number[], count: number): number[] {
  if (peaks.length === count) return peaks;
  const out: number[] = [];
  const step = peaks.length / count;
  for (let i = 0; i < count; i++) {
    const idx = Math.min(peaks.length - 1, Math.floor(i * step));
    out.push(peaks[idx]);
  }
  return out;
}

export const Waveform: React.FC<WaveformProps> = React.memo(({
  waveformUrl,
  seed = 42,
  progress,
  duration,
  onSeek,
  height = 56,
  barsCount = 110,
  comments = [],
  compact = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rawPeaks, setRawPeaks] = useState<number[] | null>(() =>
    waveformUrl && peakMemoryCache.has(waveformUrl) ? peakMemoryCache.get(waveformUrl)! : null
  );
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [activeComment, setActiveComment] = useState<SCComment | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!waveformUrl) {
      setRawPeaks(null);
      return;
    }
    if (peakMemoryCache.has(waveformUrl)) {
      setRawPeaks(peakMemoryCache.get(waveformUrl)!);
      return;
    }
    api
      .waveform(waveformUrl)
      .then((res) => {
        if (!cancelled && res.peaks && res.peaks.length > 0) {
          peakMemoryCache.set(waveformUrl, res.peaks);
          setRawPeaks(res.peaks);
        }
      })
      .catch(() => {
        if (!cancelled) setRawPeaks(null);
      });
    return () => {
      cancelled = true;
    };
  }, [waveformUrl]);

  const bars = useMemo(() => {
    if (rawPeaks && rawPeaks.length > 0) {
      return resamplePeaks(rawPeaks, barsCount);
    }
    return generateFallbackPeaks(seed, barsCount);
  }, [rawPeaks, barsCount, seed]);

  const timedComments = useMemo(() => {
    if (compact || !duration || comments.length === 0) return [];
    return comments
      .filter((c) => typeof c.timestamp === 'number' && c.timestamp >= 0 && c.timestamp <= duration)
      .slice(0, 22);
  }, [comments, duration, compact]);

  // Show live timed comment as playhead passes near it
  const liveComment = useMemo(() => {
    if (activeComment) return activeComment;
    if (compact || timedComments.length === 0 || !duration || progress <= 0) return null;
    const nowMs = progress * duration;
    return (
      timedComments.find((c) => c.timestamp !== null && Math.abs(c.timestamp - nowMs) < 3500) || null
    );
  }, [activeComment, timedComments, duration, progress, compact]);

  const getRatioFromEvent = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  };

  const handleClick = (e: React.MouseEvent) => {
    if (!onSeek || !duration) return;
    e.stopPropagation();
    const ratio = getRatioFromEvent(e);
    onSeek(ratio * duration);
  };

  const safeProgress = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));

  return (
    <div className={`relative select-none ${className}`}>
      <div
        ref={containerRef}
        onMouseMove={(e) => setHoverRatio(getRatioFromEvent(e))}
        onMouseLeave={() => setHoverRatio(null)}
        onClick={handleClick}
        className={`relative w-full flex items-end gap-[2px] ${onSeek ? 'cursor-pointer' : ''}`}
        style={{ height }}
      >
        {bars.map((peak, i) => {
          const barPos = (i + 0.5) / bars.length;
          const isPlayed = barPos <= safeProgress;
          const isHovered = hoverRatio !== null && barPos <= hoverRatio;
          const mainHeight = Math.max(compact ? 4 : 6, Math.round(peak * (height * (compact ? 0.88 : 0.72))));
          const mirrorHeight = compact ? 0 : Math.max(2, Math.round(mainHeight * 0.28));

          let bg = 'rgba(255, 255, 255, 0.28)';
          if (isPlayed) {
            bg = 'linear-gradient(180deg, #ffffff 0%, var(--accent-primary) 55%, var(--accent-primary) 100%)';
          } else if (isHovered) {
            bg = 'rgba(255, 255, 255, 0.56)';
          }

          return (
            <div
              key={i}
              className="flex-1 flex flex-col items-center justify-end h-full"
              style={{ minWidth: 1.5 }}
            >
              <div
                className="w-full rounded-full transition-opacity duration-100"
                style={{
                  height: mainHeight,
                  background: bg,
                  boxShadow: isPlayed && !compact ? '0 0 8px var(--accent-glow)' : 'none',
                }}
              />
              {!compact && (
                <div
                  className="w-full rounded-full mt-[2px]"
                  style={{
                    height: mirrorHeight,
                    background: isPlayed ? 'var(--accent-primary)' : 'rgba(255,255,255,0.12)',
                    opacity: isPlayed ? 0.34 : 0.22,
                  }}
                />
              )}
            </div>
          );
        })}

        {/* Hover hairline + timestamp glass badge */}
        {hoverRatio !== null && onSeek && duration > 0 && (
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] bg-white/80 shadow-[0_0_10px_rgba(255,255,255,0.8)]"
            style={{ left: `${hoverRatio * 100}%` }}
          >
            <div
              className={`keep-light-text absolute ${
                compact ? 'top-0.5' : '-top-7'
              } -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md border border-white/20 text-[10px] font-mono-tech text-white whitespace-nowrap`}
            >
              {formatDuration(hoverRatio * duration)}
            </div>
          </div>
        )}
      </div>

      {/* Timed SoundCloud comments pinned along waveform */}
      {!compact && timedComments.length > 0 && (
        <div className="relative h-6 mt-1">
          {timedComments.map((c) => {
            const leftPct = Math.min(97, Math.max(2, ((c.timestamp || 0) / duration) * 100));
            const isSelected = liveComment?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onMouseEnter={() => setActiveComment(c)}
                onMouseLeave={() => setActiveComment(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSeek && c.timestamp !== null) onSeek(c.timestamp);
                }}
                style={{ left: `${leftPct}%` }}
                className={`absolute top-0.5 -translate-x-1/2 rounded-full overflow-hidden border transition-transform duration-150 ${
                  isSelected
                    ? 'w-6 h-6 border-white scale-110 z-20 glow-active'
                    : 'w-4 h-4 border-white/30 opacity-80 hover:opacity-100 hover:scale-125 z-10'
                }`}
                title={`${c.user.username}: ${c.body}`}
              >
                {c.user.avatar ? (
                  <img src={c.user.avatar} alt={c.user.username} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-white/25" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Floating glass comment bubble */}
      {!compact && liveComment && (
        <div className="mt-1 inline-flex items-center gap-2.5 max-w-full px-3 py-1.5 rounded-full glass-pill text-xs">
          {liveComment.user.avatar && (
            <img
              src={liveComment.user.avatar}
              alt=""
              className="w-4 h-4 rounded-full object-cover shrink-0"
            />
          )}
          <span className="font-medium text-white/95 shrink-0">{liveComment.user.username}</span>
          {liveComment.timestamp !== null && (
            <span className="font-mono-tech text-[10px] text-white/50 shrink-0">
              {formatDuration(liveComment.timestamp)}
            </span>
          )}
          <FadeText as="span" className="text-white/75 min-w-0 flex-1">{liveComment.body}</FadeText>
        </div>
      )}
    </div>
  );
});
