import React, { useEffect, useState } from 'react';
import { Disc3, ExternalLink, Play, Shuffle, Trash2 } from 'lucide-react';
import { api, formatDuration } from '../api';
import { TrackRow } from '../components/TrackRow';
import { VirtualList } from '../components/VirtualList';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCPlaylist, SCTrack } from '../types';

interface PlaylistPageProps {
  id: string;
  isSystem?: boolean;
  isLocal?: boolean;
  initialPlaylist?: SCPlaylist;
  onNavigate: (route: AppRoute) => void;
}

export const PlaylistPage: React.FC<PlaylistPageProps> = ({
  id,
  isSystem = false,
  isLocal = false,
  initialPlaylist,
  onNavigate,
}) => {
  const { library, playTrack, deletePlaylist, removeTrackFromPlaylist } = usePlayer();
  const [remotePlaylist, setRemotePlaylist] = useState<SCPlaylist | null>(initialPlaylist || null);
  const [loading, setLoading] = useState(!isLocal);

  useEffect(() => {
    if (isLocal) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .playlistDetails(id, isSystem)
      .then((res) => {
        if (!cancelled) setRemotePlaylist(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, isSystem, isLocal]);

  const localPlaylist = isLocal ? library.playlists.find((p) => p.id === id) || null : null;

  const title = isLocal ? localPlaylist?.name || 'Плейлист' : remotePlaylist?.title || 'Загрузка...';
  const description = isLocal ? localPlaylist?.description || '' : remotePlaylist?.description || '';
  const tracks: SCTrack[] = isLocal ? localPlaylist?.tracks || [] : remotePlaylist?.tracks || [];
  const artwork = isLocal
    ? tracks[0]?.artwork || ''
    : remotePlaylist?.artwork || tracks[0]?.artwork || '';
  const totalMs = tracks.reduce((acc, t) => acc + (t.duration || 0), 0);

  const playShuffled = () => {
    if (tracks.length === 0) return;
    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
  };

  if (isLocal && !localPlaylist) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center text-white/60">
        Плейлист не найден.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      {/* Blurred Cover Header */}
      <section className="relative rounded-[34px] overflow-hidden glass-panel p-6 md:p-8 border border-white/15">
        {artwork && (
          <img
            src={artwork}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-35 scale-110 pointer-events-none"
            style={{ filter: 'blur(46px) saturate(180%)' }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/35 pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <div className="w-44 h-44 rounded-[26px] overflow-hidden shrink-0 border border-white/25 shadow-[0_20px_50px_rgba(0,0,0,0.6)] bg-white/10">
            {artwork ? (
              <img src={artwork} alt={title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full accent-gradient-bg flex items-center justify-center">
                <Disc3 className="w-14 h-14 text-white/85" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-mono-tech uppercase tracking-[0.18em] text-white/60 mb-2">
              {isLocal
                ? 'Мой плейлист'
                : remotePlaylist?.isSystem
                  ? 'Чарт SoundCloud'
                  : remotePlaylist?.isAlbum
                    ? 'Альбом SoundCloud'
                    : 'Плейлист SoundCloud'}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-bold text-white leading-tight">
              {title}
            </h1>

            {description && (
              <p className="text-xs text-white/65 mt-2 max-w-2xl line-clamp-2">{description}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-mono-tech text-white/55">
              {!isLocal && remotePlaylist?.user && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({
                      view: 'artist',
                      id: remotePlaylist.user!.id,
                      initialUser: remotePlaylist.user!,
                    })
                  }
                  className="font-sans font-medium text-white/85 hover:text-white cursor-pointer"
                >
                  {remotePlaylist.user.username}
                </button>
              )}
              <span>{tracks.length} треков</span>
              {totalMs > 0 && <span>{formatDuration(totalMs)}</span>}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={() => tracks[0] && playTrack(tracks[0], tracks)}
                className="h-11 px-6 rounded-2xl accent-gradient-bg text-sm font-semibold text-white inline-flex items-center gap-2 shadow-[0_0_28px_var(--accent-glow)] hover:scale-[1.02] disabled:opacity-40 transition-transform cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Слушать всё
              </button>

              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={playShuffled}
                className="h-11 px-4 rounded-2xl glass-pill text-xs font-medium text-white/85 hover:text-white inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                Вперемешку
              </button>

              {!isLocal && remotePlaylist?.permalinkUrl && (
                <a
                  href={remotePlaylist.permalinkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="h-11 px-4 rounded-2xl glass-pill text-xs font-medium text-white/75 hover:text-white inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  SoundCloud
                </a>
              )}

              {isLocal && localPlaylist && (
                <button
                  type="button"
                  onClick={async () => {
                    await deletePlaylist(localPlaylist.id);
                    onNavigate({ view: 'library', tab: 'playlists' });
                  }}
                  className="h-11 px-4 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-xs font-medium text-rose-200 hover:bg-rose-500/25 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Удалить
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Track List */}
      <section className="glass-panel rounded-3xl p-4 flex flex-col gap-1.5">
        {loading ? (
          <div className="flex flex-col gap-2 animate-pulse p-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-14 rounded-2xl bg-white/[0.05]" />
            ))}
          </div>
        ) : tracks.length === 0 ? (
          <div className="py-12 text-center text-sm text-white/45">
            {isLocal
              ? 'Плейлист пока пуст. Нажмите «+» на любом треке, чтобы добавить его сюда.'
              : 'В этом плейлисте нет доступных треков.'}
          </div>
        ) : (
          <VirtualList
            items={tracks}
            estimateRowHeight={62}
            gap={4}
            className="flex flex-col gap-1"
            renderItem={(track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                trackList={tracks}
                onNavigate={onNavigate}
                onRemoveFromLocalPlaylist={
                  isLocal && localPlaylist
                    ? () => removeTrackFromPlaylist(localPlaylist.id, track)
                    : undefined
                }
              />
            )}
          />
        )}
      </section>
    </div>
  );
};
