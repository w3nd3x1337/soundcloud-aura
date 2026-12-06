import React, { useEffect } from 'react';
import {
  Compass,
  Flame,
  Heart,
  Moon,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { scThumb } from '../api';
import { TrackRow } from '../components/TrackRow';
import { VirtualList } from '../components/VirtualList';
import { FadeText } from '../components/ui/FadeText';
import { VisualizerCanvas } from '../components/VisualizerCanvas';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute, WaveMood } from '../types';

interface WavePageProps {
  onNavigate: (route: AppRoute) => void;
}

const MOODS: { id: WaveMood; label: string; icon: React.ReactNode }[] = [
  { id: 'any', label: 'Любой вайб', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'energetic', label: 'Энергичная', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'chill', label: 'Ночная / Чилл', icon: <Moon className="w-3.5 h-3.5" /> },
  { id: 'underground', label: 'Андерграунд', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'popular', label: 'Хиты', icon: <Flame className="w-3.5 h-3.5" /> },
];

export const WavePage: React.FC<WavePageProps> = ({ onNavigate }) => {
  const {
    waveActive,
    waveMood,
    waveDiscoveryOnly,
    waveTracks,
    waveSeeds,
    waveBasedOnLikes,
    waveTotalLikesPool,
    waveLoading,
    setWaveMood,
    setWaveDiscoveryOnly,
    refreshMyWave,
    startMyWave,
    isPlaying,
    togglePlay,
    playTrack,
    scUser,
    loginWithSoundCloud,
    library,
  } = usePlayer();

  useEffect(() => {
    if (waveTracks.length === 0 && !waveLoading) {
      refreshMyWave({ autoPlay: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="p-5 md:p-7 flex flex-col gap-6 pb-10">
      {/* Giant Atmospheric "Моя волна" Hero */}
      <section className="relative rounded-[28px] overflow-hidden glass-panel p-7 md:p-9 border border-white/18 flex flex-col items-center text-center gap-5">
        {/* Soft animated reactive glow orb */}
        <div
          className="glow-backdrop animate-wave-pulse absolute w-72 h-72 rounded-full pointer-events-none transition-opacity"
          style={{
            background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
            filter: 'blur(38px)',
            willChange: 'transform, opacity',
          }}
        />

        <div className="relative z-10 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/18 text-[11px] font-mono-tech uppercase tracking-[0.16em] text-white/85">
          <Radio className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          Бесконечный поток SoundCloud
        </div>

        <h1 className="relative z-10 font-display text-3xl md:text-5xl font-bold uppercase text-white text-shadow-soft">
          МОЯ ВОЛНА
        </h1>

        <p className="relative z-10 max-w-xl text-sm text-white/75 text-shadow-soft">
          {waveBasedOnLikes
            ? `Подбирает похожие и новые треки на основе ваших ${waveTotalLikesPool} лайков${
                scUser ? ` из аккаунта ${scUser.username}` : ''
              }.`
            : 'Ставьте лайки трекам или войдите в аккаунт SoundCloud — волна автоматически подстроится под ваш вкус.'}
        </p>

        {/* Giant Play / Pause My Wave Button */}
        <div className="relative z-10 flex items-center gap-3 mt-1">
          <button
            type="button"
            disabled={waveLoading}
            onClick={() => (waveActive ? togglePlay() : startMyWave())}
            className="h-14 px-8 rounded-full accent-btn text-sm font-bold inline-flex items-center gap-2.5 hover:scale-105 active:scale-95 transition-transform cursor-pointer disabled:opacity-60"
          >
            {waveLoading ? (
              <div className="w-5 h-5 rounded-full border-2 border-current/30 border-t-current animate-spin" />
            ) : waveActive && isPlaying ? (
              <>
                <Pause className="w-5 h-5 fill-current" />
                Пауза волны
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                {waveActive ? 'Продолжить волну' : 'Запустить Мою волну'}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={waveLoading}
            onClick={() => refreshMyWave({ autoPlay: waveActive })}
            title="Пересобрать волну"
            className="w-12 h-12 rounded-full glass-pill flex items-center justify-center text-white/85 hover:text-white cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-4 h-4 ${waveLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Live Audio Spectrum Ribbon */}
        {waveActive && isPlaying && (
          <div className="relative z-10 w-full max-w-md h-10 opacity-85">
            <VisualizerCanvas bars={48} />
          </div>
        )}

        {/* Mood & Discovery Controls */}
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 pt-2">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setWaveMood(m.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                waveMood === m.id
                  ? 'accent-btn border-transparent'
                  : 'glass-pill text-white/85 hover:text-white'
              }`}
            >
              {m.icon}
              {m.label}
            </button>
          ))}
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setWaveDiscoveryOnly(true)}
            className={`px-3.5 py-1.5 rounded-full text-xs border transition-all cursor-pointer ${
              waveDiscoveryOnly
                ? 'bg-white/20 border-white/35 text-white'
                : 'bg-white/[0.06] border-white/12 text-white/60 hover:text-white'
            }`}
          >
            Только новые открытия
          </button>
          <button
            type="button"
            onClick={() => setWaveDiscoveryOnly(false)}
            className={`px-3.5 py-1.5 rounded-full text-xs border transition-all cursor-pointer ${
              !waveDiscoveryOnly
                ? 'bg-white/20 border-white/35 text-white'
                : 'bg-white/[0.06] border-white/12 text-white/60 hover:text-white'
            }`}
          >
            Микс с любимыми
          </button>
        </div>

        {/* Seed tracks used */}
        {waveSeeds.length > 0 && (
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 pt-2 max-w-3xl">
            <span className="text-[11px] text-white/55 inline-flex items-center gap-1 mr-1">
              <Heart className="w-3 h-3 text-[var(--accent-primary)] fill-current" />
              На основе:
            </span>
            {waveSeeds.map((seed) => (
              <button
                key={seed.id}
                type="button"
                onClick={() => onNavigate({ view: 'track', id: seed.id })}
                className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-black/30 border border-white/15 text-[11px] text-white/85 hover:border-white/30 cursor-pointer max-w-[180px]"
              >
                {seed.artwork && (
                  <img
                    src={scThumb(seed.artwork, 'tiny')}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="w-4 h-4 rounded-full object-cover shrink-0"
                  />
                )}
                <FadeText as="span" className="min-w-0 flex-1">{seed.title}</FadeText>
              </button>
            ))}
          </div>
        )}

        {!scUser && library.likedTracks.length < 3 && (
          <div className="relative z-10 mt-1 px-4 py-2.5 rounded-2xl bg-black/35 border border-white/15 flex flex-wrap items-center justify-center gap-3 text-xs text-white/75">
            <span>Войдите в аккаунт SoundCloud, чтобы подтянуть все ваши лайки в Мою волну</span>
            <button
              type="button"
              onClick={() =>
                window.electronAPI?.soundcloudLogin
                  ? loginWithSoundCloud()
                  : onNavigate({ view: 'settings' })
              }
              className="px-3.5 py-1 rounded-full accent-btn text-xs font-semibold cursor-pointer"
            >
              Войти в SC
            </button>
          </div>
        )}
      </section>

      {/* Generated Wave Tracklist */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-lg font-bold text-white text-shadow-soft">
            Треки в твоей волне ({waveTracks.length})
          </h2>
          {waveTracks.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(waveTracks[0], waveTracks)}
              className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Включить с первого
            </button>
          )}
        </div>

        {waveLoading && waveTracks.length === 0 ? (
          <div className="flex flex-col gap-2 animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 rounded-2xl bg-white/[0.08]" />
            ))}
          </div>
        ) : (
          <VirtualList
            items={waveTracks}
            estimateRowHeight={62}
            gap={4}
            className="flex flex-col gap-1"
            renderItem={(track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                trackList={waveTracks}
                onNavigate={onNavigate}
              />
            )}
          />
        )}
      </section>
    </div>
  );
};
