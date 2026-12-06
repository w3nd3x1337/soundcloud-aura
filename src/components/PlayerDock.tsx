import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  GlobeLock,
  Heart,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Repeat2,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration, scThumb } from '../api';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { AppRoute } from '../types';
import { AuraSlider } from './ui/AuraSlider';
import { AuraVerticalSlider } from './ui/AuraVerticalSlider';
import { FadeText } from './ui/FadeText';

interface PlayerDockProps {
  onNavigate: (route: AppRoute) => void;
  onOpenFullscreen: () => void;
}

export const PlayerDock: React.FC<PlayerDockProps> = ({ onNavigate, onOpenFullscreen }) => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    duration,
    volume,
    isMuted,
    repeat,
    shuffle,
    library,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    cycleRepeat,
    toggleShuffle,
    isLiked,
    toggleLike,
    isReposted,
    toggleRepost,
    setDownloadModalTrack,
    lyricsOpen,
    toggleLyricsOpen,
    lyricsData,
    playbackError,
  } = usePlayer();
  const { currentTime } = usePlaybackTime();

  const rightZoneRef = useRef<HTMLDivElement | null>(null);
  const volBtnRef = useRef<HTMLButtonElement | null>(null);
  const volCloseTimerRef = useRef<number | null>(null);
  const [compactVolume, setCompactVolume] = useState(false);
  const [volPopOpen, setVolPopOpen] = useState(false);
  const [volPopCoords, setVolPopCoords] = useState<{ left: number; bottom: number } | null>(null);

  // Automatically switch to SoundCloud-style pop-up vertical volume slider whenever the right zone gets tight!
  useEffect(() => {
    const el = rightZoneRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      const hasFxNow =
        library.settings.eqEnabled ||
        Math.abs(library.settings.playbackRate - 1) > 0.02 ||
        library.settings.reverbAmount > 0;
      const minNeeded = hasFxNow ? 295 : 255;
      setCompactVolume(el.clientWidth < minNeeded);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [library.settings.eqEnabled, library.settings.playbackRate, library.settings.reverbAmount, currentTrack?.id]);

  useEffect(() => {
    if (!compactVolume) setVolPopOpen(false);
  }, [compactVolume]);

  useEffect(() => {
    return () => {
      if (volCloseTimerRef.current) window.clearTimeout(volCloseTimerRef.current);
    };
  }, []);

  if (!currentTrack) return null;

  const s = library.settings;
  const liked = isLiked(currentTrack.id);
  const reposted = isReposted(currentTrack.id);
  const hasFx = s.eqEnabled || Math.abs(s.playbackRate - 1) > 0.02 || s.reverbAmount > 0;
  const effectiveVol = isMuted ? 0 : volume;
  const effectiveVolPct = Math.round(effectiveVol * 100);

  const openVolPopup = () => {
    if (volCloseTimerRef.current) {
      window.clearTimeout(volCloseTimerRef.current);
      volCloseTimerRef.current = null;
    }
    const rect = volBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setVolPopCoords({
        left: rect.left + rect.width / 2,
        bottom: window.innerHeight - rect.top + 8,
      });
    }
    setVolPopOpen(true);
  };

  const scheduleCloseVolPopup = () => {
    if (volCloseTimerRef.current) window.clearTimeout(volCloseTimerRef.current);
    volCloseTimerRef.current = window.setTimeout(() => {
      setVolPopOpen(false);
    }, 180);
  };

  const renderVolumeIcon = () => {
    if (isMuted || volume === 0) return <VolumeX className="w-4 h-4 text-rose-400" />;
    if (volume < 0.45) return <Volume1 className="w-4 h-4" />;
    return <Volume2 className="w-4 h-4" />;
  };

  return (
    <div className="pt-2.5 shrink-0 select-none">
      {playbackError && (
        <div className="mb-1.5 px-3.5 py-1.5 ui-radius-md bg-rose-500/20 border border-rose-400/40 backdrop-blur-md flex items-center justify-between gap-2 text-xs text-rose-100 animate-fade-up">
          <div className="flex items-center gap-2 min-w-0">
            <GlobeLock className="w-4 h-4 text-rose-300 shrink-0" />
            <FadeText as="span" className="min-w-0 font-medium">
              {playbackError}
            </FadeText>
          </div>
          <button
            type="button"
            onClick={() => nextTrack()}
            className="px-2.5 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white shrink-0 cursor-pointer"
          >
            Следующий →
          </button>
        </div>
      )}
      <div className="glass-dock ui-radius-lg px-4 py-2.5 grid grid-cols-12 items-center gap-3">
        {/* Left Zone: Cover + Smooth Alpha-Faded Title/Artist + Quick Social & Download */}
        <div className="col-span-4 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'player' })}
            className="relative w-12 h-12 ui-radius-md overflow-hidden shrink-0 border border-white/20 bg-white/10 cursor-pointer group"
          >
            {currentTrack.artworkSmall || currentTrack.artwork ? (
              <img
                src={scThumb(currentTrack.artworkSmall || currentTrack.artwork, 'tiny')}
                alt={currentTrack.title}
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            ) : (
              <div className="w-full h-full accent-btn flex items-center justify-center">
                <Radio className="w-4 h-4" />
              </div>
            )}
          </button>

          <div className="min-w-0 flex-1 flex flex-col justify-center gap-[2px]">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'player' })}
              className="w-full text-left cursor-pointer group block p-0 leading-[1.22]"
            >
              <FadeText className="title-dynamic text-xs font-bold leading-[1.22] text-white group-hover:text-[var(--accent-primary)] transition-colors">
                {currentTrack.title}
              </FadeText>
            </button>
            <button
              type="button"
              onClick={() =>
                currentTrack.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })
              }
              className="w-full text-left cursor-pointer block p-0 leading-[1.22]"
            >
              <FadeText className="text-[11px] leading-[1.22] text-white/60 hover:text-white transition-colors">
                {currentTrack.artist}
              </FadeText>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleLike(currentTrack)}
              title="Лайк"
              className={`p-1.5 ui-radius-btn transition-colors cursor-pointer border ${
                liked ? 'nav-btn-active' : 'border-transparent text-white/55 hover:text-white hover:bg-white/10'
              }`}
            >
              <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => toggleRepost(currentTrack)}
              title="Репост"
              className={`p-1.5 ui-radius-btn transition-colors cursor-pointer border ${
                reposted ? 'nav-btn-active' : 'border-transparent text-white/55 hover:text-white hover:bg-white/10'
              }`}
            >
              <Repeat2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDownloadModalTrack(currentTrack)}
              title="Скачать трек (оригинал / с FX)"
              className="p-1.5 ui-radius-btn text-white/55 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center Zone: Balanced 2-Row Transport + Unified Glowing Progress Slider */}
        <div className="col-span-5 flex flex-col items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleShuffle}
              title="Перемешать"
              className={`p-1 rounded-lg cursor-pointer transition-colors ${
                shuffle ? 'text-[var(--accent-primary)]' : 'text-white/45 hover:text-white'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => prevTrack()}
              title="Предыдущий"
              className="p-1 rounded-lg text-white/75 hover:text-white cursor-pointer"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              title="Пауза / Плей (Space)"
              className="design-play-btn w-9 h-9 rounded-full accent-btn flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              {isLoading ? (
                <div className="w-3.5 h-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => nextTrack()}
              title="Следующий"
              className="p-1 rounded-lg text-white/75 hover:text-white cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={cycleRepeat}
              title="Повтор"
              className={`p-1 rounded-lg cursor-pointer transition-colors ${
                repeat !== 'off' ? 'text-[var(--accent-primary)]' : 'text-white/45 hover:text-white'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[10.5px] text-white/60 w-9 text-right shrink-0">
              {formatDuration(currentTime)}
            </span>
            <div className="flex-1 flex items-center">
              <AuraSlider
                min={0}
                max={Math.max(1000, duration)}
                step={250}
                value={Math.min(duration || 1000, currentTime)}
                onChange={(ms) => seekTo(ms)}
                ariaLabel="Перемотка"
              />
            </div>
            <span className="text-[10.5px] text-white/60 w-9 shrink-0">
              {formatDuration(duration)}
            </span>
          </div>
        </div>

        {/* Right Zone: FX Pill + Adaptive Volume (Inline OR SoundCloud Vertical Pop-up!) + Lyrics + Fullscreen */}
        <div
          ref={rightZoneRef}
          className="flex col-span-3 items-center justify-end gap-2 min-w-0"
        >
          {hasFx && (
            <button
              type="button"
              onClick={() => onNavigate({ view: 'settings', tab: 'audio' })}
              className="px-2 py-0.5 accent-btn text-[10px] font-bold shrink-0 cursor-pointer"
            >
              FX
            </button>
          )}

          {compactVolume ? (
            <button
              ref={volBtnRef}
              type="button"
              onClick={toggleMute}
              onMouseEnter={openVolPopup}
              onMouseLeave={scheduleCloseVolPopup}
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.05 : -0.05;
                setVolume(Math.min(1, Math.max(0, Number((effectiveVol + delta).toFixed(2)))));
              }}
              title={`Громкость: ${effectiveVolPct}% (наведите или крутите колёсико)`}
              className={`p-1.5 ui-radius-btn cursor-pointer shrink-0 border transition-colors ${
                volPopOpen
                  ? 'nav-btn-active'
                  : 'border-transparent text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              {renderVolumeIcon()}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                onWheel={(e) => {
                  e.preventDefault();
                  const delta = e.deltaY < 0 ? 0.05 : -0.05;
                  setVolume(Math.min(1, Math.max(0, Number((effectiveVol + delta).toFixed(2)))));
                }}
                title={`Громкость: ${effectiveVolPct}%`}
                className="text-white/70 hover:text-white cursor-pointer shrink-0"
              >
                {renderVolumeIcon()}
              </button>

              <div className="w-20 lg:w-24 flex items-center">
                <AuraSlider
                  min={0}
                  max={1}
                  step={0.01}
                  value={effectiveVol}
                  onChange={(v) => setVolume(v)}
                  ariaLabel="Громкость"
                />
              </div>

              <span className="text-[11px] font-bold text-[var(--accent-primary)] w-7 text-right shrink-0">
                {effectiveVolPct}
              </span>
            </>
          )}

          <button
            type="button"
            onClick={toggleLyricsOpen}
            title={lyricsData?.found ? 'Текст песни (найден!) — T' : 'Текст песни — T'}
            className={`relative p-1.5 ui-radius-btn cursor-pointer shrink-0 border ${
              lyricsOpen
                ? 'nav-btn-active'
                : 'border-transparent text-white/60 hover:text-white hover:bg-white/10'
            }`}
          >
            <Mic2 className="w-4 h-4" />
            {lyricsData?.found && !lyricsOpen && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenFullscreen}
            title="На весь экран (F)"
            className="p-1.5 ui-radius-btn text-white/60 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* SoundCloud-Style Floating Vertical Volume Popover (Portaled above dock -> zero overflow clipping!) */}
      {compactVolume &&
        volPopOpen &&
        volPopCoords &&
        createPortal(
          <div
            onMouseEnter={openVolPopup}
            onMouseLeave={scheduleCloseVolPopup}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.05 : -0.05;
              setVolume(Math.min(1, Math.max(0, Number((effectiveVol + delta).toFixed(2)))));
            }}
            style={{
              left: `${volPopCoords.left}px`,
              bottom: `${volPopCoords.bottom}px`,
            }}
            className="fixed -translate-x-1/2 z-[80] pb-2"
          >
            <div className="glass-dock ui-radius-md px-2.5 py-3 border border-white/20 shadow-[0_18px_46px_rgba(0,0,0,0.52)] flex flex-col items-center gap-2 animate-pop-in">
              <span className="text-[10.5px] font-bold text-[var(--accent-primary)] tabular-nums leading-none">
                {effectiveVolPct}%
              </span>
              <AuraVerticalSlider
                min={0}
                max={100}
                step={1}
                height={116}
                value={effectiveVolPct}
                onChange={(pct) => setVolume(pct / 100)}
                showCenterTick={false}
                tooltip={`Громкость: ${effectiveVolPct}%`}
                ariaLabel="Громкость"
              />
              <button
                type="button"
                onClick={toggleMute}
                className="p-1 rounded-lg text-white/75 hover:text-white hover:bg-white/12 cursor-pointer"
                title={isMuted ? 'Включить звук' : 'Выключить звук'}
              >
                {renderVolumeIcon()}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
