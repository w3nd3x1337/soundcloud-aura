import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Clock,
  Cloud,
  Disc3,
  Heart,
  ListMusic,
  Play,
  Plus,
  Repeat2,
  Shuffle,
  UserCheck,
} from 'lucide-react';
import { formatCount, scThumb } from '../api';
import { PlaylistCard } from '../components/PlaylistCard';
import { TrackRow } from '../components/TrackRow';
import { VirtualList } from '../components/VirtualList';
import { FadeText } from '../components/ui/FadeText';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute } from '../types';

interface LibraryPageProps {
  initialTab?: 'likes' | 'reposts' | 'playlists' | 'history' | 'artists' | 'sc-playlists';
  onNavigate: (route: AppRoute) => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  initialTab = 'likes',
  onNavigate,
}) => {
  const { library, scUser, scPlaylists, playTrack, createPlaylist } = usePlayer();
  const [tab, setTab] = useState<'likes' | 'reposts' | 'playlists' | 'history' | 'artists' | 'sc-playlists'>(
    initialTab
  );
  const repostedTracks = library.repostedTracks || [];
  const [newPlName, setNewPlName] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const pl = await createPlaylist(newPlName.trim());
    setNewPlName('');
    if (pl) onNavigate({ view: 'local-playlist', id: pl.id });
  };

  return (
    <div className="p-5 md:p-7 flex flex-col gap-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-tech uppercase tracking-[0.18em] text-white/55">
            {scUser ? `Аккаунт SoundCloud · ${scUser.username}` : 'Личная коллекция'}
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold uppercase text-white mt-1 text-shadow-soft">
            МЕДИАТЕКА
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-2xl glass-panel w-fit">
          {[
            { id: 'likes', label: `Лайки (${library.likedTracks.length})`, icon: <Heart className="w-3.5 h-3.5" /> },
            { id: 'reposts', label: `Репосты (${repostedTracks.length})`, icon: <Repeat2 className="w-3.5 h-3.5" /> },
            { id: 'playlists', label: `Плейлисты (${library.playlists.length})`, icon: <ListMusic className="w-3.5 h-3.5" /> },
            ...(scPlaylists.length > 0
              ? [{ id: 'sc-playlists', label: `SC Плейлисты (${scPlaylists.length})`, icon: <Cloud className="w-3.5 h-3.5" /> }]
              : []),
            { id: 'history', label: `История (${library.history.length})`, icon: <Clock className="w-3.5 h-3.5" /> },
            { id: 'artists', label: `Артисты (${library.followedArtists.length})`, icon: <UserCheck className="w-3.5 h-3.5" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                tab === item.id ? 'accent-btn' : 'text-white/65 hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'likes' && (
        <div className="glass-panel rounded-[26px] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-base font-bold text-white">Любимые треки</h2>
              {scUser && scUser.likesCount > library.likedTracks.length && library.likedTracks.length > 0 && (
                <span className="text-[11px] font-mono-tech text-white/50 px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10">
                  {library.likedTracks.length} из {scUser.likesCount} · {scUser.likesCount - library.likedTracks.length} удалены на SC
                </span>
              )}
            </div>
            {library.likedTracks.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => playTrack(library.likedTracks[0], library.likedTracks)}
                  className="px-4 py-1.5 rounded-full accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Слушать
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sh = [...library.likedTracks].sort(() => Math.random() - 0.5);
                    playTrack(sh[0], sh);
                  }}
                  className="px-3.5 py-1.5 rounded-full glass-pill text-xs text-white/90 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Микс
                </button>
              </div>
            )}
          </div>

          {library.likedTracks.length === 0 ? (
            <div className="py-12 text-center text-sm text-white/55">
              Нажмите на сердечко рядом с любым треком или войдите в аккаунт SoundCloud в Настройках.
            </div>
          ) : (
            <VirtualList
              items={library.likedTracks}
              estimateRowHeight={library.settings.compactMode ? 48 : 62}
              gap={4}
              className="flex flex-col gap-1"
              renderItem={(t, i) => (
                <TrackRow
                  key={t.id}
                  track={t}
                  index={i}
                  trackList={library.likedTracks}
                  onNavigate={onNavigate}
                />
              )}
            />
          )}
        </div>
      )}

      {tab === 'reposts' && (
        <div className="glass-panel rounded-[26px] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-display text-base font-bold text-white">
              Репосты ({repostedTracks.length})
            </h2>
            {repostedTracks.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => playTrack(repostedTracks[0], repostedTracks)}
                  className="px-4 py-1.5 rounded-full accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Слушать
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sh = [...repostedTracks].sort(() => Math.random() - 0.5);
                    playTrack(sh[0], sh);
                  }}
                  className="px-3.5 py-1.5 rounded-full glass-pill text-xs text-white/90 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Микс
                </button>
              </div>
            )}
          </div>

          {repostedTracks.length === 0 ? (
            <div className="py-12 text-center text-sm text-white/55">
              Репостов пока нет — войдите в аккаунт SoundCloud или нажмите кнопку репоста у любого трека.
            </div>
          ) : (
            <VirtualList
              items={repostedTracks}
              estimateRowHeight={library.settings.compactMode ? 48 : 62}
              gap={4}
              className="flex flex-col gap-1"
              renderItem={(t, i) => (
                <TrackRow
                  key={`rep-${t.id}-${i}`}
                  track={t}
                  index={i}
                  trackList={repostedTracks}
                  onNavigate={onNavigate}
                />
              )}
            />
          )}
        </div>
      )}

      {tab === 'playlists' && (
        <div className="flex flex-col gap-4">
          <form onSubmit={handleCreatePlaylist} className="glass-panel rounded-[22px] p-3.5 flex gap-2.5">
            <input
              type="text"
              value={newPlName}
              onChange={(e) => setNewPlName(e.target.value)}
              placeholder="Название нового плейлиста..."
              className="flex-1 px-4 py-2 rounded-xl bg-black/30 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-xl accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Создать
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {library.playlists.map((pl) => {
              const cover = pl.tracks[0]?.artwork || '';
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'local-playlist', id: pl.id })}
                  className="group glass-card rounded-3xl p-3.5 text-left flex flex-col gap-3 hover:-translate-y-1 cursor-pointer"
                >
                  <div className="aspect-square w-full rounded-2xl overflow-hidden bg-white/10 border border-white/15">
                    {cover ? (
                      <img
                        src={scThumb(cover, 'card')}
                        alt={pl.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full accent-btn opacity-80 flex items-center justify-center">
                        <Disc3 className="w-10 h-10" />
                      </div>
                    )}
                  </div>
                  <div className="px-0.5 min-w-0 w-full">
                    <FadeText className="font-display text-sm font-bold text-white">
                      {pl.name}
                    </FadeText>
                    <div className="text-xs font-mono-tech text-white/55 mt-0.5">
                      {pl.tracks.length} треков
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'sc-playlists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {scPlaylists.map((pl) => (
            <PlaylistCard key={pl.id} playlist={pl} onNavigate={onNavigate} />
          ))}
        </div>
      )}

      {tab === 'history' && (
        <div className="glass-panel rounded-[26px] p-5 flex flex-col gap-1.5">
          <h2 className="font-display text-base font-bold text-white mb-1">Недавно прослушанные</h2>
          {library.history.length === 0 ? (
            <div className="py-12 text-center text-sm text-white/50">История пока пуста.</div>
          ) : (
            <VirtualList
              items={library.history}
              estimateRowHeight={library.settings.compactMode ? 48 : 62}
              gap={6}
              className="flex flex-col gap-1.5"
              renderItem={(t, i) => (
                <TrackRow
                  key={`${t.id}-${i}`}
                  track={t}
                  index={i}
                  trackList={library.history}
                  onNavigate={onNavigate}
                />
              )}
            />
          )}
        </div>
      )}

      {tab === 'artists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
          {library.followedArtists.length === 0 ? (
            <div className="col-span-full glass-panel rounded-3xl py-12 text-center text-sm text-white/50">
              Подписок пока нет.
            </div>
          ) : (
            library.followedArtists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => onNavigate({ view: 'artist', id: artist.id, initialUser: artist })}
                className="glass-card rounded-3xl p-4 flex flex-col items-center text-center gap-3 hover:-translate-y-1 cursor-pointer"
              >
                <div className="w-24 h-24 rounded-full overflow-hidden border border-white/20 bg-white/10">
                  {artist.avatar ? (
                    <img
                      src={scThumb(artist.avatar, 'card')}
                      alt={artist.username}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full accent-btn" />
                  )}
                </div>
                <div className="w-full min-w-0">
                  <div className="font-display text-xs font-bold text-white flex items-center justify-center gap-1 min-w-0">
                    <FadeText as="span" className="min-w-0">{artist.username}</FadeText>
                    {artist.verified && <BadgeCheck className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />}
                  </div>
                  <div className="text-[11px] font-mono-tech text-white/50 mt-0.5">
                    {formatCount(artist.followersCount)} подп.
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
