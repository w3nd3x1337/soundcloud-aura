import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Film,
  Image as ImageIcon,
  Layers,
  Mic2,
  Minus,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react';
import { formatDuration } from '../api';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { LyricsVisualMode } from '../types';
import { FadeText } from './ui/FadeText';

interface TimedKaraokeLine {
  timeMs: number;
  endMs: number;
  vocalEndMs: number;
  text: string;
}

interface WordSpan {
  word: string;
  startMs: number;
  endMs: number;
}

function buildWordSpans(text: string, startMs: number, vocalEndMs: number): WordSpan[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const totalSpan = Math.max(350, vocalEndMs - startMs);

  // Weight each word by character length + natural breath pause on punctuation
  const weights = words.map((w) => {
    const cleanLen = Math.max(1, w.replace(/[.,!?;:—–-]/g, '').length);
    const punctBonus = /[.,!?;:]$/.test(w) ? 1.8 : 0;
    return Math.pow(cleanLen, 0.85) + 0.9 + punctBonus;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  let cursor = startMs;
  return words.map((word, idx) => {
    const dur = (weights[idx] / totalWeight) * totalSpan;
    const span: WordSpan = {
      word,
      startMs: cursor,
      endMs: cursor + dur,
    };
    cursor += dur;
    return span;
  });
}

const LyricsDrawerInner: React.FC = () => {
  const {
    currentTrack,
    duration,
    isPlaying,
    seekTo,
    lyricsOpen,
    setLyricsOpen,
    lyricsData,
    lyricsLoading,
    searchLyricsManually,
    library,
    updateSettings,
  } = usePlayer();
  const { currentTime } = usePlaybackTime();

  const [photoIdx, setPhotoIdx] = useState(0);
  const [videoIdx, setVideoIdx] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [syncOffsetMs, setSyncOffsetMs] = useState(0);
  const [smoothTimeMs, setSmoothTimeMs] = useState(currentTime);

  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const manualScrollUntilRef = useRef<number>(0);
  const anchorTimeRef = useRef(currentTime);
  const anchorPerfRef = useRef(performance.now());

  const visualMode: LyricsVisualMode = library.settings.lyricsVisualMode || 'artwork';
  const playbackRate = library.settings.playbackRate ?? 1.0;

  // Reset UI & sync offset on track change
  useEffect(() => {
    setPhotoIdx(0);
    setVideoIdx(0);
    setSearchOpen(false);
    setSyncOffsetMs(0);
    setManualQuery(currentTrack ? `${currentTrack.artist} ${currentTrack.title}` : '');
  }, [currentTrack?.id]);

  // Keep high-precision anchor synced with HTMLAudio currentTime ticks
  useEffect(() => {
    anchorTimeRef.current = currentTime;
    anchorPerfRef.current = performance.now();
    setSmoothTimeMs(currentTime);
  }, [currentTime, isPlaying, currentTrack?.id]);

  // 60fps smooth karaoke clock for buttery glowing-white word-by-word singing sweep!
  useEffect(() => {
    if (!lyricsOpen || !isPlaying) return;
    let rafId = 0;
    const tick = () => {
      const elapsed = (performance.now() - anchorPerfRef.current) * playbackRate;
      // Cap lookahead to 420ms so buffering pauses never run away
      const nextMs = anchorTimeRef.current + Math.min(420, Math.max(0, elapsed));
      setSmoothTimeMs(nextMs);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [lyricsOpen, isPlaying, playbackRate]);

  // Build timed lines: real LRC timestamps when available, OR auto-weighted karaoke timing for plain lyrics!
  const { timedLines, isEstimatedSync } = useMemo<{
    timedLines: TimedKaraokeLine[];
    isEstimatedSync: boolean;
  }>(() => {
    const rawSynced = lyricsData?.syncedLines || [];
    const trackDur = Math.max(30000, duration || currentTrack?.duration || 180000);

    if (rawSynced.length > 0) {
      const built: TimedKaraokeLine[] = rawSynced.map((line, i) => {
        const nextTime = i < rawSynced.length - 1 ? rawSynced[i + 1].timeMs : trackDur;
        const rawGap = Math.max(800, nextTime - line.timeMs);
        // Estimate active singing duration so long instrumental breaks don't stretch the last word forever
        const estVocalDur = Math.max(1700, Math.min(rawGap * 0.94, Math.max(2600, line.text.length * 105)));
        const vocalEndMs = line.timeMs + Math.min(rawGap, estVocalDur);
        return {
          timeMs: line.timeMs,
          endMs: nextTime,
          vocalEndMs,
          text: line.text,
        };
      });
      return { timedLines: built, isEstimatedSync: false };
    }

    const rawPlain = (lyricsData?.plainLines || []).filter((l) => l.trim().length > 0);
    if (rawPlain.length > 0) {
      const introMs = Math.min(12000, Math.round(trackDur * 0.06));
      const outroMs = Math.min(10000, Math.round(trackDur * 0.05));
      const usableMs = Math.max(15000, trackDur - introMs - outroMs);
      const weights = rawPlain.map((l) => Math.max(6, l.length) + 8);
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;

      let cursor = introMs;
      const built: TimedKaraokeLine[] = rawPlain.map((text, idx) => {
        const span = (weights[idx] / totalW) * usableMs;
        const start = Math.round(cursor);
        const end = Math.round(cursor + span);
        cursor += span;
        return {
          timeMs: start,
          endMs: end,
          vocalEndMs: Math.round(start + span * 0.92),
          text,
        };
      });
      return { timedLines: built, isEstimatedSync: true };
    }

    return { timedLines: [], isEstimatedSync: false };
  }, [lyricsData, duration, currentTrack?.duration]);

  const effectiveNowMs = smoothTimeMs + syncOffsetMs + 120;

  const activeLineIndex = useMemo(() => {
    if (timedLines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < timedLines.length; i++) {
      if (timedLines[i].timeMs <= effectiveNowMs) idx = i;
      else break;
    }
    return idx;
  }, [timedLines, effectiveNowMs]);

  // Smooth Spotify/Apple Music auto-scroll to active sung line
  useEffect(() => {
    if (!lyricsOpen || activeLineIndex < 0) return;
    if (Date.now() < manualScrollUntilRef.current) return;
    activeLineRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [activeLineIndex, lyricsOpen]);

  if (!lyricsOpen) return null;

  const photos = lyricsData?.artistPhotos || [];
  const videos = lyricsData?.videos || [];
  const currentPhoto =
    photos[photoIdx % Math.max(1, photos.length)] || currentTrack?.artistAvatar || currentTrack?.artwork || '';
  const currentVideo = videos[videoIdx % Math.max(1, videos.length)] || null;

  const setVisualMode = (m: LyricsVisualMode) => updateSettings({ lyricsVisualMode: m });
  const isMediaBackdrop = visualMode === 'artist' || visualMode === 'video';
  const coverSrc = currentTrack?.artwork || currentTrack?.artworkSmall || '';

  return (
    <aside className="animate-slide-right w-[340px] lg:w-[400px] xl:w-[430px] shrink-0 py-2 pl-2 pr-0 z-20 flex flex-col min-h-0">
      <div
        className={`relative glass-frame ui-radius-lg flex-1 min-h-0 flex flex-col overflow-hidden ${
          visualMode !== 'glass' ? 'keep-light-text' : ''
        }`}
      >
        {/* Background Layer: Pure Frosted Glass, Clear Track Artwork, Artist Photo, or Video Loop */}
        {visualMode !== 'glass' && (
          <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
            {visualMode === 'artwork' && coverSrc && (
              <img
                key={coverSrc}
                src={coverSrc}
                alt=""
                className="w-full h-full object-cover scale-105 opacity-68 transition-all duration-700"
                style={{ filter: 'blur(8px) saturate(132%)' }}
              />
            )}

            {visualMode === 'artist' && currentPhoto && (
              <img
                key={currentPhoto}
                src={currentPhoto}
                alt=""
                className="w-full h-full object-cover opacity-65 transition-all duration-700"
                style={{ filter: 'saturate(114%)' }}
              />
            )}

            {visualMode === 'video' && currentVideo ? (
              currentVideo.mp4 ? (
                <video
                  key={currentVideo.mp4}
                  src={currentVideo.mp4}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover opacity-65"
                  style={{ filter: 'saturate(115%)' }}
                />
              ) : (
                <img
                  key={currentVideo.gif}
                  src={currentVideo.gif}
                  alt=""
                  className="w-full h-full object-cover opacity-65"
                  style={{ filter: 'saturate(115%)' }}
                />
              )
            ) : (
              visualMode === 'video' &&
              coverSrc && (
                <img
                  src={coverSrc}
                  alt=""
                  className="w-full h-full object-cover scale-105 opacity-62"
                  style={{ filter: 'blur(10px) saturate(130%)' }}
                />
              )
            )}

            {/* Soft balanced glass scrim — artwork stays clearly visible while keeping text crisp */}
            <div
              className={`absolute inset-0 ${
                isMediaBackdrop
                  ? 'bg-gradient-to-b from-black/30 via-black/18 to-black/38'
                  : 'bg-gradient-to-b from-black/26 via-black/16 to-black/34'
              }`}
            />
          </div>
        )}

        {/* Top Header + Background Media Switcher */}
        <div className="relative z-10 p-4 pb-3 border-b border-white/12 flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 ui-radius-btn accent-btn flex items-center justify-center shrink-0">
                <Mic2 className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1 flex flex-col justify-center">
                <FadeText className="text-xs font-bold text-white leading-tight">
                  {lyricsData?.found && lyricsData.matchedTitle
                    ? lyricsData.matchedTitle
                    : currentTrack?.title || 'Текст песни'}
                </FadeText>
                <FadeText className="text-[10.5px] text-white/65 leading-tight">
                  {lyricsData?.matchedArtist || currentTrack?.artist || 'Караоке · Spotify стиль'}
                  {lyricsData?.synced ? ' · Spotify Sync' : isEstimatedSync ? ' · Авто-караоке' : ''}
                </FadeText>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                title="Найти текст вручную"
                className={`w-7 h-7 ui-radius-btn flex items-center justify-center cursor-pointer ${
                  searchOpen ? 'accent-btn' : 'bg-white/10 hover:bg-white/20 text-white/80'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLyricsOpen(false)}
                title="Закрыть панель текста"
                className="w-7 h-7 ui-radius-btn bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 4-Way Background Switcher: Стекло / Обложка / Артист / Видео */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.08] border border-white/14 flex-1">
              {(
                [
                  { id: 'glass', label: 'Стекло', icon: <Layers className="w-3 h-3" /> },
                  { id: 'artwork', label: 'Обложка', icon: <ImageIcon className="w-3 h-3" /> },
                  { id: 'artist', label: 'Артист', icon: <User className="w-3 h-3" /> },
                  { id: 'video', label: 'Видео', icon: <Film className="w-3 h-3" /> },
                ] as { id: LyricsVisualMode; label: string; icon: React.ReactNode }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVisualMode(m.id)}
                  className={`flex-1 py-1 px-1.5 rounded-lg text-[10px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                    visualMode === m.id ? 'accent-btn font-bold' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {m.icon}
                  {m.label}
                </button>
              ))}
            </div>

            {visualMode === 'artist' && photos.length > 1 && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                  className="w-6 h-6 rounded-lg bg-white/12 hover:bg-white/22 flex items-center justify-center text-white/85 cursor-pointer"
                  title="Предыдущее фото"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                  className="w-6 h-6 rounded-lg bg-white/12 hover:bg-white/22 flex items-center justify-center text-white/85 cursor-pointer"
                  title="Следующее фото"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {visualMode === 'video' && videos.length > 1 && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setVideoIdx((i) => (i - 1 + videos.length) % videos.length)}
                  className="w-6 h-6 rounded-lg bg-white/12 hover:bg-white/22 flex items-center justify-center text-white/85 cursor-pointer"
                  title="Предыдущее видео"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setVideoIdx((i) => (i + 1) % videos.length)}
                  className="w-6 h-6 rounded-lg bg-white/12 hover:bg-white/22 flex items-center justify-center text-white/85 cursor-pointer"
                  title="Следующее видео"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {visualMode === 'video' && !lyricsLoading && currentTrack && videos.length === 0 && (
            <div className="text-[10.5px] text-white/55 bg-white/[0.06] border border-white/10 rounded-lg px-2.5 py-1.5">
              Видеоклипов артиста «{lyricsData?.matchedArtist || currentTrack.artist}» не найдено — левые ролики отключены.
            </div>
          )}

          {searchOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchLyricsManually(manualQuery);
              }}
              className="flex gap-1.5 animate-fade-up"
            >
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Артист — название трека..."
                className="flex-1 px-3 py-1.5 rounded-xl bg-white/[0.08] border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <button type="submit" className="px-3 py-1.5 accent-btn text-[11px] font-bold cursor-pointer">
                Найти
              </button>
            </form>
          )}
        </div>

        {/* Scrollable Real-Time Glowing White Word-by-Word Karaoke Body */}
        <div
          onWheel={() => {
            manualScrollUntilRef.current = Date.now() + 4000;
          }}
          className="relative z-10 flex-1 min-h-0 overflow-y-auto px-5 py-6 flex flex-col gap-3.5"
        >
          {!currentTrack ? (
            <div className="m-auto text-center flex flex-col items-center gap-2.5 text-white/60">
              <Disc3 className="w-9 h-9 text-[var(--accent-primary)] opacity-75" />
              <div className="text-sm font-bold text-white">Включите любой трек</div>
              <div className="text-xs max-w-[240px]">
                Здесь автоматически появятся синхронизированный текст с пропеванием, фото артиста и видео-фон
              </div>
            </div>
          ) : lyricsLoading ? (
            <div className="flex flex-col gap-3.5 animate-pulse pt-4">
              {Array.from({ length: 9 }).map((_, i) => (
                <div
                  key={i}
                  className="h-5 rounded-lg bg-white/15"
                  style={{ width: `${55 + ((i * 19) % 40)}%` }}
                />
              ))}
            </div>
          ) : timedLines.length > 0 ? (
            <div className="flex flex-col gap-3.5 pb-20 pt-2">
              {/* Intro Countdown Dots before the first vocal line */}
              {activeLineIndex === -1 && timedLines[0]?.timeMs > 1200 && (
                <div className="flex items-center gap-2 py-2 px-1">
                  {[0, 1, 2].map((dot) => {
                    const ratio = Math.min(1, Math.max(0, effectiveNowMs / timedLines[0].timeMs));
                    const lit = ratio >= (dot + 0.25) / 3;
                    return (
                      <span
                        key={dot}
                        className="w-2.5 h-2.5 rounded-full transition-all duration-300"
                        style={{
                          background: lit ? '#ffffff' : 'rgba(255,255,255,0.28)',
                          boxShadow: lit ? '0 0 14px rgba(255,255,255,0.95)' : 'none',
                          transform: lit ? 'scale(1.2)' : 'scale(0.9)',
                        }}
                      />
                    );
                  })}
                </div>
              )}

              {timedLines.map((line, i) => {
                const isActive = i === activeLineIndex;
                const isPast = i < activeLineIndex;
                const wordSpans = isActive
                  ? buildWordSpans(line.text || '♪ ♪ ♪', line.timeMs, line.vocalEndMs)
                  : null;

                return (
                  <button
                    key={`${line.timeMs}-${i}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    onClick={() => {
                      manualScrollUntilRef.current = 0;
                      seekTo(Math.max(0, line.timeMs - syncOffsetMs));
                    }}
                    className="no-spring group text-left cursor-pointer flex items-baseline gap-2.5 leading-snug origin-left will-change-transform"
                    style={{
                      transform: isActive ? 'scale(1.055) translateY(-1px)' : 'scale(0.93) translateY(0px)',
                      opacity: isActive ? 1 : isPast ? 0.42 : 0.62,
                      transition:
                        'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* Start timestamp right in front of every line */}
                    <span
                      className={`shrink-0 w-8 text-[10px] font-mono-tech tabular-nums transition-colors duration-300 ${
                        isActive
                          ? 'text-[var(--accent-primary)] font-bold'
                          : 'text-white/40 group-hover:text-white/80'
                      }`}
                    >
                      {formatDuration(line.timeMs)}
                    </span>

                    {/* Unified font size across all lines -> zero reflow jump, 100% GPU-smooth scaling! */}
                    <div className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-[0.3em] gap-y-0.5 text-[17.5px] font-bold tracking-[-0.01em]">
                      {isActive && wordSpans ? (
                        wordSpans.map((ws, wi) => {
                          const p = Math.min(
                            1,
                            Math.max(0, (effectiveNowMs - ws.startMs) / Math.max(100, ws.endMs - ws.startMs))
                          );
                          // Continuous smooth sine wave for buttery 60fps lift & micro-scale (zero snap!)
                          const wave = Math.sin(p * Math.PI);
                          const liftY = -(wave * 2.2 + (p >= 1 ? 0.3 : 0));
                          const wordScale = 1 + wave * 0.032;
                          const pct = p * 100;
                          const glowAlpha = (wave * 0.36 + (p >= 1 ? 0.18 : 0)).toFixed(2);

                          return (
                            <span
                              key={wi}
                              className="inline-block will-change-transform"
                              style={{
                                transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${wordScale.toFixed(4)})`,
                                ...(p > 0 && p < 1
                                  ? {
                                      backgroundImage: `linear-gradient(90deg, #ffffff 0%, #ffffff ${pct.toFixed(
                                        1
                                      )}%, rgba(255,255,255,0.36) ${Math.min(100, pct + 18).toFixed(
                                        1
                                      )}%, rgba(255,255,255,0.36) 100%)`,
                                      WebkitBackgroundClip: 'text',
                                      backgroundClip: 'text',
                                      color: 'transparent',
                                      filter: `drop-shadow(0 0 6px rgba(255,255,255,${glowAlpha}))`,
                                    }
                                  : p >= 1
                                    ? {
                                        color: '#ffffff',
                                        textShadow: `0 0 7px rgba(255,255,255,${glowAlpha})`,
                                      }
                                    : {
                                        color: 'rgba(255,255,255,0.38)',
                                      }),
                              }}
                            >
                              {ws.word}
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-white/90 group-hover:text-white transition-colors duration-200">
                          {line.text || '♪ ♪ ♪'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="m-auto text-center flex flex-col items-center gap-3 px-4">
              <Mic2 className="w-8 h-8 text-white/45" />
              <div className="text-sm font-bold text-white">Текст не найден автоматически</div>
              <p className="text-xs text-white/60 leading-relaxed">
                У ремиксов и андерграунд-треков SoundCloud часто нестандартные названия. Нажми кнопку ниже и введи чистое название трека:
              </p>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="px-4 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                Найти текст вручную
              </button>
            </div>
          )}
        </div>

        {/* Footer Info + Quick Timing Sync Nudge (-0.5s / +0.5s) */}
        {currentTrack && lyricsData?.found && (
          <div className="relative z-10 px-3.5 py-2 border-t border-white/12 bg-white/[0.05] flex items-center justify-between gap-2 text-[10px] text-white/60 shrink-0">
            <FadeText as="span" className="min-w-0 flex-1">
              {lyricsData.matchedArtist} — {lyricsData.matchedTitle}
            </FadeText>

            <div className="flex items-center gap-1 shrink-0" title="Подстройка синхронизации текста">
              <button
                type="button"
                onClick={() => setSyncOffsetMs((v) => v - 500)}
                className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
                title="Текст на 0.5с позже"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setSyncOffsetMs(0)}
                className="px-1.5 h-5 rounded bg-white/[0.06] text-[9.5px] font-mono-tech text-white/75 cursor-pointer"
                title="Сбросить сдвиг"
              >
                {syncOffsetMs === 0 ? '0.0s' : `${syncOffsetMs > 0 ? '+' : ''}${(syncOffsetMs / 1000).toFixed(1)}s`}
              </button>
              <button
                type="button"
                onClick={() => setSyncOffsetMs((v) => v + 500)}
                className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
                title="Текст на 0.5с раньше"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            <span className="shrink-0 text-[var(--accent-primary)] font-bold">
              {isEstimatedSync ? 'AUTO SYNC' : 'KARAOKE'}
            </span>
          </div>
        )}
      </div>
    </aside>
  );
};

export const LyricsDrawer: React.FC = React.memo(() => {
  const { lyricsOpen } = usePlayer();
  if (!lyricsOpen) return null;
  return <LyricsDrawerInner />;
});
