import React from 'react';
import {
  Download,
  GlobeLock,
  Heart,
  ListPlus,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat2,
  Trash2,
} from 'lucide-react';
import { formatCount, formatDuration, scThumb } from '../api';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCTrack } from '../types';
import { FadeText } from './ui/FadeText';

interface TrackRowProps {
  track: SCTrack;
  index?: number;
  trackList?: SCTrack[];
  onNavigate: (route: AppRoute) => void;
  onRemoveFromLocalPlaylist?: () => void;
  compact?: boolean;
}

export const TrackRow: React.FC<TrackRowProps> = React.memo(({
  track,
  index,
  trackList,
  onNavigate,
  onRemoveFromLocalPlaylist,
  compact = false,
}) => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    library,
    playTrack,
    togglePlay,
    isLiked,
    toggleLike,
    isReposted,
    toggleRepost,
    addToQueue,
    setPlaylistModalTrack,
    setDownloadModalTrack,
    scUser,
  } = usePlayer();

  const isCurrent = currentTrack?.id === track.id;
  const liked = isLiked(track.id);
  const reposted = isReposted(track.id);
  const isCompact = compact || library.settings.compactMode;

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCurrent) togglePlay();
    else playTrack(track, trackList);
  };

  return (
    <div
      onClick={handlePlayClick}
      className={`perf-row group flex items-center gap-3 px-3 ${
        isCompact ? 'py-1.5' : 'py-2'
      } ui-radius-md cursor-pointer transition-colors duration-200 border ${
        isCurrent
          ? 'nav-btn-active'
          : 'bg-white/[0.04] border-transparent hover:bg-white/[0.10] hover:border-white/15'
      }`}
    >
      {typeof index === 'number' && (
        <div className="w-6 shrink-0 flex items-center justify-center text-xs text-white/50">
          {isCurrent && isPlaying ? (
            <div className="flex items-end gap-[2px] h-3.5">
              <span className="eq-bar-1 w-[2.5px] h-full rounded-full bg-[var(--accent-primary)] origin-bottom" />
              <span className="eq-bar-2 w-[2.5px] h-full rounded-full bg-white origin-bottom" />
              <span className="eq-bar-3 w-[2.5px] h-full rounded-full bg-[var(--accent-primary)] origin-bottom" />
            </div>
          ) : (
            <span className="group-hover:hidden">{String(index + 1).padStart(2, '0')}</span>
          )}
          {!(isCurrent && isPlaying) && (
            <Play className="hidden group-hover:block w-3.5 h-3.5 text-white fill-white" />
          )}
        </div>
      )}

      {/* Cover with concentric inner radius */}
      <div
        className={`relative ${
          isCompact ? 'w-9 h-9' : 'w-11 h-11'
        } ui-radius-btn overflow-hidden shrink-0 bg-white/10 border border-white/15`}
      >
        {track.artworkSmall || track.artwork ? (
          <img
            src={scThumb(track.artworkSmall || track.artwork, 'tiny')}
            alt={track.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full accent-btn opacity-80 flex items-center justify-center">
            <Radio className="w-4 h-4" />
          </div>
        )}
        <div
          className={`keep-light-text absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity duration-150 ${
            track.isBlocked || isCurrent
              ? 'opacity-100 backdrop-blur-[2px]'
              : 'opacity-0 group-hover:opacity-100 group-hover:backdrop-blur-[2px]'
          }`}
        >
          {track.isBlocked ? (
            <GlobeLock className="w-4 h-4 text-rose-300" />
          ) : isCurrent && isLoading ? (
            <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
          ) : isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 text-white fill-white" />
          ) : (
            <Play className="w-4 h-4 text-white fill-white ml-0.5" />
          )}
        </div>
      </div>

      {/* Title & Artist: tightly vertically centered AND expands ALL THE WAY RIGHT when action buttons are hidden! */}
      <div className="min-w-0 flex-1 flex flex-col justify-center gap-[2px]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNavigate({ view: 'track', id: track.id, initialTrack: track });
            }}
            className="min-w-0 flex-1 text-left cursor-pointer block p-0 leading-[1.22]"
          >
            <FadeText
              className={`font-semibold leading-[1.22] hover:underline underline-offset-2 ${
                isCompact ? 'text-[12.5px]' : 'text-[13.5px]'
              } ${isCurrent ? 'text-[var(--accent-primary)]' : 'text-white/95'}`}
            >
              {track.title}
            </FadeText>
          </button>
          {track.isBlocked && (
            <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/22 border border-rose-400/45 text-[9.5px] font-bold text-rose-200 leading-none">
              <GlobeLock className="w-2.5 h-2.5" />
              Недоступно в регионе
            </span>
          )}
          {track.isPreview && !track.isBlocked && (
            <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-black/35 border border-white/15 text-[9px] uppercase text-white/70 leading-none">
              GO+ 30s
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-white/60 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (track.artistId) onNavigate({ view: 'artist', id: track.artistId });
            }}
            className="min-w-0 flex-1 text-left hover:text-white transition-colors cursor-pointer block p-0 leading-[1.22]"
          >
            <FadeText className="leading-[1.22]">{track.artist}</FadeText>
          </button>
          {track.genre && !isCompact && (
            <FadeText
              as="span"
              className="hidden sm:block shrink-0 max-w-[110px] px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[10px] text-white/70 leading-none"
            >
              #{track.genre}
            </FadeText>
          )}
        </div>
      </div>

      {!isCompact && track.playbackCount > 0 && (
        <div className="hidden md:flex group-hover:hidden items-center gap-1 text-[11px] text-white/50 shrink-0 w-14 justify-end">
          <Play className="w-2.5 h-2.5 fill-current" />
          {formatCount(track.playbackCount)}
        </div>
      )}

      {/* Action Buttons: ZERO width when not hovered (except active like/repost), so text flows all the way right! */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleLike(track);
          }}
          title={
            !scUser
              ? 'Войдите в аккаунт SoundCloud, чтобы лайкать'
              : liked
                ? 'Убрать из лайков'
                : 'Лайк в SoundCloud'
          }
          className={`p-1.5 ui-radius-btn transition-all cursor-pointer ${
            liked
              ? 'inline-flex text-[var(--accent-primary)] bg-white/12'
              : !scUser
                ? 'hidden group-hover:inline-flex text-white/35 hover:text-white/70 hover:bg-white/10'
                : 'hidden group-hover:inline-flex text-white/60 hover:text-white hover:bg-white/12'
          }`}
        >
          <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleRepost(track);
          }}
          title={
            !scUser
              ? 'Войдите в аккаунт SoundCloud, чтобы делать репосты'
              : reposted
                ? 'Убрать репост'
                : 'Репостнуть в SoundCloud'
          }
          className={`p-1.5 ui-radius-btn transition-all cursor-pointer ${
            reposted
              ? 'inline-flex text-[var(--accent-primary)] bg-white/12'
              : !scUser
                ? 'hidden group-hover:inline-flex text-white/35 hover:text-white/70 hover:bg-white/10'
                : 'hidden group-hover:inline-flex text-white/60 hover:text-white hover:bg-white/12'
          }`}
        >
          <Repeat2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDownloadModalTrack(track);
          }}
          title="Скачать трек (с FX или без)"
          className="hidden group-hover:inline-flex p-1.5 ui-radius-btn text-white/60 hover:text-white hover:bg-white/12 transition-all cursor-pointer"
        >
          <Download className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addToQueue(track);
          }}
          title="В очередь"
          className="hidden group-hover:inline-flex p-1.5 ui-radius-btn text-white/60 hover:text-white hover:bg-white/12 transition-all cursor-pointer"
        >
          <ListPlus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPlaylistModalTrack(track);
          }}
          title="В плейлист"
          className="hidden group-hover:inline-flex p-1.5 ui-radius-btn text-white/60 hover:text-white hover:bg-white/12 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        {onRemoveFromLocalPlaylist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveFromLocalPlaylist();
            }}
            title="Удалить из плейлиста"
            className="hidden group-hover:inline-flex p-1.5 ui-radius-btn text-white/60 hover:text-rose-400 hover:bg-rose-500/15 transition-all cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="w-10 text-right text-xs text-white/55 shrink-0 font-mono-tech">
        {formatDuration(track.duration)}
      </div>
    </div>
  );
});
