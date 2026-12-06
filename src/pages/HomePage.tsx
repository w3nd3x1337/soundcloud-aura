import React, { useEffect, useState } from 'react';
import { Flame, Pause, Play, Radio, RefreshCw, Sparkles, Users } from 'lucide-react';
import { api, formatCount, scThumb } from '../api';
import { PlaylistCard } from '../components/PlaylistCard';
import { TrackRow } from '../components/TrackRow';
import { FadeText } from '../components/ui/FadeText';
import { Waveform } from '../components/Waveform';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { AppRoute, DiscoverData, SCPlaylist, SCTrack } from '../types';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

const QUICK_GENRES = [
  { label: 'Phonk', query: 'phonk' },
  { label: 'Trap', query: 'trap' },
  { label: 'Russian Rap', query: 'russian rap' },
  { label: 'Hip-Hop', query: 'hip hop' },
  { label: 'Electronic', query: 'electronic' },
  { label: 'House', query: 'deep house' },
  { label: 'Hyperpop', query: 'hyperpop' },
  { label: 'Ambient', query: 'ambient chill' },
  { label: 'DnB', query: 'drum and bass' },
  { label: 'Lo-Fi', query: 'lofi beats' },
  { label: 'Techno', query: 'melodic techno' },
  { label: 'Synthwave', query: 'synthwave' },
];

interface HeroWaveformProps {
  heroTrack: SCTrack;
  isHeroCurrent: boolean;
  duration: number;
  featuredTracks: SCTrack[];
  seekTo: (ms: number) => void;
  playTrack: (track: SCTrack, list?: SCTrack[]) => void;
}

const HeroWaveform: React.FC<HeroWaveformProps> = React.memo(
  ({ heroTrack, isHeroCurrent, duration, featuredTracks, seekTo, playTrack }) => {
    const { currentTime } = usePlaybackTime();
    const heroProgress = isHeroCurrent && duration > 0 ? currentTime / duration : 0;
    return (
      <Waveform
        waveformUrl={heroTrack.waveformUrl}
        seed={heroTrack.id}
        progress={heroProgress}
        duration={isHeroCurrent ? duration : heroTrack.duration}
        onSeek={(ms) => (isHeroCurrent ? seekTo(ms) : playTrack(heroTrack, featuredTracks))}
        height={32}
        barsCount={72}
        compact
      />
    );
  }
);

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const {
    currentTrack,
    isPlaying,
    duration,
    playTrack,
    togglePlay,
    seekTo,
    startMyWave,
    waveActive,
    waveLoading,
    scUser,
  } = usePlayer();

  const [data, setData] = useState<DiscoverData | null>(null);
  const [streamTracks, setStreamTracks] = useState<SCTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .discover()
      .then((res) => setData(res))
      .catch((err) => setError(err.message || 'Не удалось загрузить ленту SoundCloud'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!scUser) {
      setStreamTracks([]);
      return;
    }
    api
      .myStream()
      .then((res) => setStreamTracks(res.tracks || []))
      .catch(() => setStreamTracks([]));
  }, [scUser]);

  if (loading) {
    return (
      <div className="p-5 md:p-7 flex flex-col gap-6 pb-8 animate-pulse">
        <div className="h-[220px] rounded-[26px] bg-white/[0.08] border border-white/12" />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 rounded-2xl bg-white/[0.06]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <div className="glass-panel rounded-3xl p-10 text-center max-w-lg mx-auto mt-10">
          <Radio className="w-10 h-10 text-[var(--accent-primary)] mx-auto mb-3" />
          <h2 className="font-display text-lg font-bold text-white">
            Не удалось подключиться к SoundCloud
          </h2>
          <p className="text-xs text-white/60 mt-2">{error}</p>
          <button
            type="button"
            onClick={load}
            className="mt-5 px-5 py-2.5 rounded-full accent-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Повторить
          </button>
        </div>
      </div>
    );
  }

  const heroTrack = data.featuredTracks[0] || null;
  const isHeroCurrent = Boolean(heroTrack && currentTrack?.id === heroTrack.id);

  return (
    <div className="p-5 md:p-7 flex flex-col gap-7 pb-10">
      {/* Top Split: My Wave Card + Hero Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* My Wave Quick Card */}
        <div className="lg:col-span-5 relative rounded-[26px] overflow-hidden glass-panel p-6 border border-white/18 flex flex-col justify-between gap-4">
          <div
            className="glow-backdrop animate-wave-pulse absolute -right-10 -bottom-10 w-52 h-52 rounded-full pointer-events-none transition-opacity"
            style={{
              background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
              filter: 'blur(26px)',
              willChange: 'transform, opacity',
            }}
          />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/12 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent-primary)]">
              <Sparkles className="w-3 h-3" />
              Персональный поток
            </span>
            <h2 className="font-display text-2xl font-bold uppercase text-white mt-2 text-shadow-soft">
              МОЯ ВОЛНА
            </h2>
            <p className="text-xs text-white/70 mt-1.5 leading-relaxed">
              Бесконечный поиск похожих треков на основе твоих лайков SoundCloud.
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-2.5">
            <button
              type="button"
              disabled={waveLoading}
              onClick={() => (waveActive ? togglePlay() : startMyWave())}
              className="h-10 px-5 rounded-full accent-btn text-xs font-bold inline-flex items-center gap-2 hover:scale-[1.03] transition-transform cursor-pointer"
            >
              {waveActive && isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  Пауза
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {waveLoading ? 'Сбор...' : 'Включить волну'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'wave' })}
              className="h-10 px-4 rounded-full glass-pill text-xs text-white/90 hover:text-white cursor-pointer"
            >
              Настроить
            </button>
          </div>
        </div>

        {/* Featured SoundCloud Track */}
        {heroTrack && (
          <div className="lg:col-span-7 relative rounded-[26px] overflow-hidden glass-panel p-6 border border-white/18 flex flex-col sm:flex-row items-center gap-5">
            <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden shrink-0 border border-white/20 shadow-xl">
              {heroTrack.artwork ? (
                <img
                  src={scThumb(heroTrack.artwork, 'card')}
                  alt={heroTrack.title}
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full accent-btn" />
              )}
            </div>

            <div className="min-w-0 flex-1 w-full">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono-tech uppercase tracking-wider text-white/65 mb-1.5">
                <Flame className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                В тренде SoundCloud
              </div>
              <FadeText as="h1" className="font-display text-xl md:text-2xl font-bold uppercase text-white text-shadow-soft">
                {heroTrack.title}
              </FadeText>
              <div className="mt-1 flex items-center gap-2.5 text-xs text-white/75">
                <button
                  type="button"
                  onClick={() =>
                    heroTrack.artistId && onNavigate({ view: 'artist', id: heroTrack.artistId })
                  }
                  className="hover:text-white cursor-pointer"
                >
                  {heroTrack.artist}
                </button>
                {heroTrack.playbackCount > 0 && (
                  <span className="font-mono-tech text-white/50">
                    · {formatCount(heroTrack.playbackCount)}
                  </span>
                )}
              </div>

              <div className="mt-3">
                <HeroWaveform
                  heroTrack={heroTrack}
                  isHeroCurrent={isHeroCurrent}
                  duration={duration}
                  featuredTracks={data.featuredTracks}
                  seekTo={seekTo}
                  playTrack={playTrack}
                />
              </div>

              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    isHeroCurrent ? togglePlay() : playTrack(heroTrack, data.featuredTracks)
                  }
                  className="h-9 px-5 rounded-full accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isHeroCurrent && isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  {isHeroCurrent && isPlaying ? 'Пауза' : 'Слушать'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'player' })}
                  className="h-9 px-4 rounded-full glass-pill text-xs text-white/85 hover:text-white cursor-pointer"
                >
                  В плеер
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Genre Chips */}
      <section className="flex flex-wrap gap-2">
        {QUICK_GENRES.map((g) => (
          <button
            key={g.label}
            type="button"
            onClick={() => onNavigate({ view: 'search', query: g.query, tab: 'tracks' })}
            className="px-3.5 py-1.5 rounded-full glass-pill text-xs font-medium text-white/90 hover:text-white transition-all cursor-pointer"
          >
            {g.label}
          </button>
        ))}
      </section>

      {/* Real SoundCloud Following Stream (when signed in!) */}
      {scUser && streamTracks.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2 text-shadow-soft">
              <Users className="w-4 h-4 text-[var(--accent-primary)]" />
              Лента твоих подписок SoundCloud
            </h2>
            <button
              type="button"
              onClick={() => playTrack(streamTracks[0], streamTracks)}
              className="px-3.5 py-1.5 rounded-full glass-pill text-xs text-white/90 hover:text-white cursor-pointer"
            >
              Играть ленту
            </button>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-1.5">
            {streamTracks.slice(0, 10).map((track, idx) => (
              <TrackRow
                key={`stream-${track.id}`}
                track={track}
                index={idx}
                trackList={streamTracks}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </section>
      )}

      {/* Trending Tracks */}
      {data.featuredTracks.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white text-shadow-soft">
              В тренде SoundCloud
            </h2>
            <button
              type="button"
              onClick={() => playTrack(data.featuredTracks[0], data.featuredTracks)}
              className="px-3.5 py-1.5 rounded-full glass-pill text-xs text-white/90 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              Включить всё
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-1.5">
            {data.featuredTracks.slice(0, 12).map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                trackList={data.featuredTracks}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </section>
      )}

      {/* SoundCloud Discover Sections */}
      {data.sections.map((section) => {
        const playlists = section.items.filter((i): i is SCPlaylist => i.kind !== 'track');
        if (playlists.length === 0) return null;

        const sectionTitleRu =
          section.title === 'Trending by genre'
            ? 'Чарты по жанрам'
            : section.title === 'Curated by SoundCloud'
              ? 'Подборки SoundCloud'
              : section.title === 'Artists to watch out for'
                ? 'Новые имена'
                : section.title;

        return (
          <section key={section.id} className="flex flex-col gap-3.5">
            <h2 className="font-display text-lg font-bold text-white text-shadow-soft">
              {sectionTitleRu}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3.5">
              {playlists.slice(0, 12).map((pl) => (
                <PlaylistCard key={pl.id} playlist={pl} onNavigate={onNavigate} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};
