import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  ExternalLink,
  Heart,
  ListMusic,
  MapPin,
  Music2,
  Play,
  Repeat2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { api, formatCount } from '../api';
import { PlaylistCard } from '../components/PlaylistCard';
import { TrackRow } from '../components/TrackRow';
import { VirtualList } from '../components/VirtualList';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCPlaylist, SCTrack, SCUser } from '../types';

interface ArtistPageProps {
  userId: number;
  initialUser?: SCUser;
  onNavigate: (route: AppRoute) => void;
}

export const ArtistPage: React.FC<ArtistPageProps> = ({ userId, initialUser, onNavigate }) => {
  const { playTrack, isFollowed, toggleFollow, scUser } = usePlayer();
  const [user, setUser] = useState<SCUser | null>(initialUser || null);
  const [tracks, setTracks] = useState<SCTrack[]>([]);
  const [reposts, setReposts] = useState<SCTrack[]>([]);
  const [playlists, setPlaylists] = useState<SCPlaylist[]>([]);
  const [likes, setLikes] = useState<SCTrack[]>([]);
  const [tab, setTab] = useState<'likes' | 'tracks' | 'reposts' | 'playlists'>('tracks');
  const [loading, setLoading] = useState(true);

  const isOwnProfile = Boolean(scUser && scUser.id === userId);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .userProfile(userId)
      .then((res) => {
        if (!cancelled) {
          const nextTracks = res.tracks || [];
          const nextReposts = res.reposts || [];
          const nextLikes = res.likes || [];
          setUser(res.user);
          setTracks(nextTracks);
          setReposts(nextReposts);
          setPlaylists(res.playlists || []);
          setLikes(nextLikes);

          // If viewing own profile or a listener account with few/no uploaded tracks, open Likes by default!
          if ((scUser && scUser.id === userId && nextLikes.length > 0) || (nextTracks.length === 0 && nextLikes.length > 0)) {
            setTab('likes');
          } else if (nextTracks.length === 0 && nextReposts.length > 0) {
            setTab('reposts');
          } else {
            setTab('tracks');
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, scUser]);

  if (!user && loading) {
    return (
      <div className="animate-pulse flex flex-col gap-6 pb-8">
        <div className="h-[240px] ui-radius-lg bg-white/[0.06]" />
        <div className="h-44 ui-radius-lg bg-white/[0.04]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="glass-panel ui-radius-lg p-10 text-center text-white/60">
        Профиль не найден.
      </div>
    );
  }

  const followed = isFollowed(user.id);
  const backdropImg = user.banner || user.avatar;
  const primaryList =
    tab === 'likes'
      ? likes
      : tab === 'reposts'
        ? reposts
        : tracks.length > 0
          ? tracks
          : likes.length > 0
            ? likes
            : reposts;

  return (
    <div className="flex flex-col gap-6 pb-8">
      {/* Profile Hero Banner */}
      <section className="keep-light-text relative ui-radius-lg overflow-hidden glass-panel p-6 md:p-8 border border-white/15">
        {backdropImg && (
          <img
            src={backdropImg}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-40 scale-105 pointer-events-none"
            style={{ filter: user.banner ? 'blur(14px) saturate(145%)' : 'blur(48px) saturate(185%)' }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/30 pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <div className="w-36 h-36 md:w-44 md:h-44 rounded-full overflow-hidden shrink-0 border-2 border-white/25 shadow-[0_20px_50px_rgba(0,0,0,0.65)] bg-white/10">
            {user.avatar ? (
              <img src={user.avatar} alt={user.username} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full accent-btn" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-mono-tech uppercase tracking-[0.18em] text-white/65 mb-1.5">
              {isOwnProfile ? 'Мой профиль SoundCloud' : 'Профиль SoundCloud'}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white flex items-center gap-2.5 flex-wrap leading-tight">
              <span>{user.username}</span>
              {user.verified && <BadgeCheck className="w-6 h-6 text-[var(--accent-primary)]" />}
            </h1>

            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs font-mono-tech text-white/70">
              <span>{formatCount(user.followersCount)} подп.</span>
              <span>
                {likes.length || user.likesCount} лайков
                {user.likesCount > likes.length && likes.length > 0
                  ? ` (${user.likesCount - likes.length} удал. на SC)`
                  : ''}
              </span>
              <span>{reposts.length} репостов</span>
              <span>{tracks.length || user.trackCount} треков</span>
              {(user.city || user.country) && (
                <span className="inline-flex items-center gap-1 text-white/80">
                  <MapPin className="w-3.5 h-3.5" />
                  {[user.city, user.country].filter(Boolean).join(', ')}
                </span>
              )}
            </div>

            {user.description && (
              <p className="mt-3 text-xs text-white/70 max-w-2xl line-clamp-2">
                {user.description}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {primaryList.length > 0 && (
                <button
                  type="button"
                  onClick={() => playTrack(primaryList[0], primaryList)}
                  className="h-10 px-6 accent-btn text-xs font-bold inline-flex items-center gap-2 hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Слушать ({primaryList.length})
                </button>
              )}

              {!isOwnProfile && (
                <button
                  type="button"
                  onClick={() => toggleFollow(user)}
                  className={`h-10 px-5 ui-radius-btn text-xs font-medium inline-flex items-center gap-2 border cursor-pointer transition-all ${
                    followed ? 'nav-btn-active font-bold' : 'glass-pill text-white/85 hover:text-white'
                  }`}
                >
                  {followed ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {followed ? 'В подписках' : 'Подписаться'}
                </button>
              )}

              {user.permalinkUrl && (
                <a
                  href={user.permalinkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="h-10 px-4 glass-pill text-xs font-medium text-white/85 hover:text-white inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Открыть на SC
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Tabs: Likes, Reposts, Tracks, Playlists */}
      <div className="flex flex-wrap gap-1.5 p-1.5 ui-radius-md glass-panel w-fit">
        {(
          [
            { id: 'likes', label: `Лайки (${likes.length})`, icon: <Heart className="w-3.5 h-3.5" /> },
            { id: 'reposts', label: `Репосты (${reposts.length})`, icon: <Repeat2 className="w-3.5 h-3.5" /> },
            { id: 'tracks', label: `Треки (${tracks.length})`, icon: <Music2 className="w-3.5 h-3.5" /> },
            { id: 'playlists', label: `Плейлисты (${playlists.length})`, icon: <ListMusic className="w-3.5 h-3.5" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 ui-radius-btn text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
              tab === item.id
                ? 'accent-btn border-transparent font-bold'
                : 'border-transparent text-white/65 hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {loading ? (
        <div className="flex flex-col gap-2 animate-pulse">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-14 ui-radius-md bg-white/[0.05]" />
          ))}
        </div>
      ) : (
        <>
          {tab === 'likes' && (
            <div className="glass-panel ui-radius-lg p-4 flex flex-col gap-1.5">
              {likes.length === 0 ? (
                <div className="py-10 text-center text-sm text-white/50">
                  Список лайков пуст или скрыт.
                </div>
              ) : (
                <VirtualList
                  items={likes}
                  estimateRowHeight={62}
                  gap={6}
                  className="flex flex-col gap-1.5"
                  renderItem={(t, i) => (
                    <TrackRow
                      key={`like-${t.id}-${i}`}
                      track={t}
                      index={i}
                      trackList={likes}
                      onNavigate={onNavigate}
                    />
                  )}
                />
              )}
            </div>
          )}

          {tab === 'reposts' && (
            <div className="glass-panel ui-radius-lg p-4 flex flex-col gap-1.5">
              {reposts.length === 0 ? (
                <div className="py-10 text-center text-sm text-white/50">
                  Репостов пока нет.
                </div>
              ) : (
                <VirtualList
                  items={reposts}
                  estimateRowHeight={62}
                  gap={6}
                  className="flex flex-col gap-1.5"
                  renderItem={(t, i) => (
                    <TrackRow
                      key={`repost-${t.id}-${i}`}
                      track={t}
                      index={i}
                      trackList={reposts}
                      onNavigate={onNavigate}
                    />
                  )}
                />
              )}
            </div>
          )}

          {tab === 'tracks' && (
            <div className="glass-panel ui-radius-lg p-4 flex flex-col gap-1.5">
              {tracks.length === 0 ? (
                <div className="py-10 text-center text-sm text-white/50">
                  Загруженных треков нет.
                </div>
              ) : (
                <VirtualList
                  items={tracks}
                  estimateRowHeight={62}
                  gap={6}
                  className="flex flex-col gap-1.5"
                  renderItem={(t, i) => (
                    <TrackRow
                      key={`track-${t.id}-${i}`}
                      track={t}
                      index={i}
                      trackList={tracks}
                      onNavigate={onNavigate}
                    />
                  )}
                />
              )}
            </div>
          )}

          {tab === 'playlists' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {playlists.length === 0 ? (
                <div className="col-span-full glass-panel ui-radius-lg py-10 text-center text-sm text-white/50">
                  Плейлистов пока нет.
                </div>
              ) : (
                playlists.map((pl) => (
                  <PlaylistCard key={pl.id} playlist={pl} onNavigate={onNavigate} />
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
