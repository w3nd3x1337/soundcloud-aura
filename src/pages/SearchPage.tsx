import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Cloud,
  Coffee,
  Disc3,
  Flame,
  Headphones,
  Link2,
  Moon,
  Music2,
  Radio,
  Users,
  Waves,
  Zap,
} from 'lucide-react';
import { api, formatCount, scThumb } from '../api';
import { PlaylistCard } from '../components/PlaylistCard';
import { TrackRow } from '../components/TrackRow';
import { VirtualList } from '../components/VirtualList';
import { FadeText } from '../components/ui/FadeText';
import type { AppRoute, SearchResult } from '../types';

interface SearchPageProps {
  query: string;
  initialTab?: 'all' | 'tracks' | 'playlists' | 'albums' | 'users';
  onNavigate: (route: AppRoute) => void;
}

const EXPLORE_CARDS = [
  {
    title: 'Brazilian Phonk',
    subtitle: 'Агрессивный бас и дрифт',
    tag: 'phonk',
    image: '/genres/phonk.jpg',
    tint: 'from-rose-950/75 via-fuchsia-950/35 to-black/75',
    icon: Flame,
  },
  {
    title: 'Melodic Techno',
    subtitle: 'Ночной неон и ритм',
    tag: 'melodic techno',
    image: '/genres/techno.jpg',
    tint: 'from-cyan-950/70 via-slate-950/35 to-black/75',
    icon: Radio,
  },
  {
    title: 'Cloud Rap',
    subtitle: 'Атмосферный андерграунд',
    tag: 'cloud rap',
    image: '/genres/cloudrap.jpg',
    tint: 'from-purple-950/70 via-indigo-950/35 to-black/75',
    icon: Cloud,
  },
  {
    title: 'Liquid DnB',
    subtitle: 'Быстрые брейки и лёгкость',
    tag: 'liquid drum and bass',
    image: '/genres/dnb.jpg',
    tint: 'from-teal-950/70 via-cyan-950/35 to-black/75',
    icon: Waves,
  },
  {
    title: 'Night Ambient',
    subtitle: 'Космос и глубокий чилл',
    tag: 'ambient atmospheric',
    image: '/genres/ambient.jpg',
    tint: 'from-slate-950/65 via-indigo-950/35 to-black/78',
    icon: Moon,
  },
  {
    title: 'Deep House',
    subtitle: 'Тёплый клубный грув',
    tag: 'deep house mix',
    image: '/genres/house.jpg',
    tint: 'from-amber-950/65 via-fuchsia-950/35 to-black/78',
    icon: Headphones,
  },
  {
    title: 'Hyperpop & Glitch',
    subtitle: 'Перегруз и кибер-вокал',
    tag: 'hyperpop',
    image: '/genres/hyperpop.jpg',
    tint: 'from-pink-950/65 via-violet-950/35 to-black/78',
    icon: Zap,
  },
  {
    title: 'Lo-Fi Study',
    subtitle: 'Дождь за окном и фокус',
    tag: 'lofi hip hop',
    image: '/genres/lofi.jpg',
    tint: 'from-cyan-950/65 via-slate-950/35 to-black/78',
    icon: Coffee,
  },
];

export const SearchPage: React.FC<SearchPageProps> = ({
  query,
  initialTab = 'all',
  onNavigate,
}) => {
  const [tab, setTab] = useState<'all' | 'tracks' | 'playlists' | 'albums' | 'users'>(initialTab);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, query]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .search(trimmed, tab, 24, 0)
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch(() => {
        if (!cancelled) setResult(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, tab]);

  const loadMore = async () => {
    if (!result || loadingMore) return;
    const currentOffset =
      tab === 'users'
        ? result.users.length
        : tab === 'playlists' || tab === 'albums'
          ? result.playlists.length
          : result.tracks.length;
    setLoadingMore(true);
    try {
      const more = await api.search(query, tab, 24, currentOffset);
      setResult((prev) =>
        prev
          ? {
              ...more,
              tracks: [...prev.tracks, ...more.tracks],
              playlists: [...prev.playlists, ...more.playlists],
              users: [...prev.users, ...more.users],
            }
          : more
      );
    } finally {
      setLoadingMore(false);
    }
  };

  if (!query.trim()) {
    return (
      <div className="flex flex-col gap-6 pb-8">
        <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Поиск по SoundCloud</h1>
            <p className="text-sm text-white/55 mt-1">
              Ищите любые треки, миксы, плейлисты и артистов — или вставьте прямую ссылку{' '}
              <span className="font-mono-tech text-white/80">soundcloud.com/...</span> в строку поиска сверху.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-2xl glass-pill text-xs text-white/75 flex items-center gap-2 shrink-0">
            <Link2 className="w-4 h-4 text-[var(--accent-primary)]" />
            Поддержка ссылок SoundCloud
          </div>
        </div>

        <div>
          <h2 className="font-display text-base font-semibold text-white/85 mb-3">
            Популярные направления
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {EXPLORE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => onNavigate({ view: 'search', query: card.tag, tab: 'tracks' })}
                  className="keep-light-text group relative h-36 ui-radius-lg p-4 text-left overflow-hidden border border-white/18 hover:border-[var(--accent-primary)]/70 hover:-translate-y-1 transition-all cursor-pointer shadow-[0_14px_34px_rgba(0,0,0,0.42)] bg-black/50"
                >
                  <img
                    src={card.image}
                    alt={card.title}
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-cover scale-100 group-hover:scale-110 transition-transform duration-500"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t ${card.tint} transition-opacity duration-300`} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 pointer-events-none" />

                  <div className="relative z-10 h-full flex flex-col justify-between">
                    <div className="w-9 h-9 ui-radius-btn bg-black/45 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:bg-[var(--accent-primary)] group-hover:text-[var(--accent-contrast)] group-hover:border-transparent transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <FadeText className="font-display text-sm sm:text-base font-bold text-white leading-tight text-shadow-soft">
                        {card.title}
                      </FadeText>
                      <FadeText className="text-[11px] text-white/75 mt-0.5 leading-tight">
                        {card.subtitle}
                      </FadeText>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono-tech uppercase tracking-[0.16em] text-white/45">
            Результаты поиска
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white mt-1">
            «{query}»
          </h1>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-2xl glass-panel w-fit">
          {[
            { id: 'all', label: 'Все' },
            { id: 'tracks', label: 'Треки' },
            { id: 'playlists', label: 'Плейлисты' },
            { id: 'albums', label: 'Альбомы' },
            { id: 'users', label: 'Артисты' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                tab === item.id
                  ? 'bg-white/15 text-white shadow'
                  : 'text-white/55 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="flex flex-col gap-2.5 animate-pulse">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-white/[0.05]" />
          ))}
        </div>
      )}

      {!loading && result && (
        <>
          {/* Artists */}
          {result.users.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-display text-base font-semibold text-white/90 flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--accent-primary)]" />
                Артисты
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
                {result.users.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onNavigate({ view: 'artist', id: u.id, initialUser: u })}
                    className="glass-card rounded-3xl p-4 flex flex-col items-center text-center gap-3 hover:-translate-y-1 cursor-pointer"
                  >
                    <div className="w-24 h-24 rounded-full overflow-hidden border border-white/20 bg-white/10 shadow-lg">
                      {u.avatar ? (
                        <img
                          src={scThumb(u.avatar, 'card')}
                          alt={u.username}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full accent-gradient-bg" />
                      )}
                    </div>
                    <div className="min-w-0 w-full">
                      <div className="font-display text-xs font-semibold text-white flex items-center justify-center gap-1 min-w-0">
                        <FadeText as="span" className="min-w-0">{u.username}</FadeText>
                        {u.verified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] font-mono-tech text-white/45 mt-0.5">
                        {formatCount(u.followersCount)} подп.
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Tracks */}
          {result.tracks.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-display text-base font-semibold text-white/90 flex items-center gap-2 mb-1">
                <Music2 className="w-4 h-4 text-[var(--accent-primary)]" />
                Треки
              </h2>
              <VirtualList
                items={result.tracks}
                estimateRowHeight={62}
                gap={8}
                className="flex flex-col gap-2"
                renderItem={(track, idx) => (
                  <TrackRow
                    key={`${track.id}-${idx}`}
                    track={track}
                    index={idx}
                    trackList={result.tracks}
                    onNavigate={onNavigate}
                  />
                )}
              />
            </section>
          )}

          {/* Playlists / Albums */}
          {result.playlists.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-display text-base font-semibold text-white/90 flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-[var(--accent-primary)]" />
                {tab === 'albums' ? 'Альбомы' : 'Плейлисты и альбомы'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                {result.playlists.map((pl) => (
                  <PlaylistCard key={pl.id} playlist={pl} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {result.tracks.length === 0 &&
            result.playlists.length === 0 &&
            result.users.length === 0 && (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-white/55">
                По запросу «{query}» ничего не найдено в SoundCloud.
              </div>
            )}

          {result.hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="px-6 py-2.5 rounded-2xl glass-pill text-xs font-medium text-white hover:bg-white/15 cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Загрузка...' : 'Показать ещё'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
