import React from 'react';
import { Disc3, Play } from 'lucide-react';
import { scThumb } from '../api';
import type { AppRoute, SCPlaylist } from '../types';
import { FadeText } from './ui/FadeText';

interface PlaylistCardProps {
  playlist: SCPlaylist;
  onNavigate: (route: AppRoute) => void;
}

const GRADIENT_POOL = [
  'from-orange-500/70 via-rose-500/60 to-purple-700/70',
  'from-cyan-500/70 via-blue-600/60 to-indigo-700/70',
  'from-fuchsia-500/70 via-purple-600/60 to-slate-800/70',
  'from-emerald-500/70 via-teal-600/60 to-cyan-800/70',
  'from-amber-500/70 via-orange-600/60 to-rose-700/70',
];

function hashIndex(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % GRADIENT_POOL.length;
}

export const PlaylistCard: React.FC<PlaylistCardProps> = React.memo(({ playlist, onNavigate }) => {
  const grad = GRADIENT_POOL[hashIndex(playlist.id || playlist.title)];

  return (
    <button
      type="button"
      onClick={() =>
        onNavigate({
          view: 'playlist',
          id: playlist.isSystem ? playlist.urn || playlist.id : playlist.id,
          isSystem: playlist.isSystem,
          initialPlaylist: playlist,
        })
      }
      className="perf-card group glass-card rounded-3xl p-3.5 text-left flex flex-col gap-3 w-full hover:-translate-y-1 cursor-pointer"
    >
      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-white/5 border border-white/10">
        {playlist.artwork ? (
          <img
            src={scThumb(playlist.artwork, 'card')}
            alt={playlist.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${grad} p-4 flex flex-col justify-between`}>
            <Disc3 className="w-7 h-7 text-white/80" />
            <span className="font-display text-sm font-semibold text-white/95 line-clamp-2 leading-snug">
              {playlist.title}
            </span>
          </div>
        )}

        {/* Frosted corner play pill */}
        <div className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-black/55 group-hover:backdrop-blur-md border border-white/25 flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 shadow-lg">
          <Play className="w-4 h-4 text-white fill-white ml-0.5" />
        </div>

        {/* Badge */}
        {(playlist.isAlbum || playlist.isSystem) && (
          <div className="absolute left-2.5 top-2.5 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-mono-tech uppercase tracking-wider text-white/90">
            {playlist.isSystem ? 'Чарт' : 'Альбом'}
          </div>
        )}
      </div>

      <div className="min-w-0 w-full px-0.5">
        <FadeText className="font-display text-[13px] font-semibold text-white/95 group-hover:text-white">
          {playlist.title}
        </FadeText>
        <FadeText className="text-xs text-white/50 mt-1">
          {playlist.user?.username || (playlist.isSystem ? 'SoundCloud Trending' : 'Плейлист')}
          {playlist.trackCount > 0 ? ` · ${playlist.trackCount} тр.` : ''}
        </FadeText>
      </div>
    </button>
  );
});
