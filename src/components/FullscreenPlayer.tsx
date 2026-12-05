import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Heart,
  ListMusic,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  Repeat2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, formatCount, formatDuration } from '../api';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCComment, SCTrack } from '../types';
import { AuraSlider } from './ui/AuraSlider';
import { FadeText } from './ui/FadeText';
import { VisualizerCanvas } from './VisualizerCanvas';
import { Waveform } from './Waveform';

interface FullscreenPlayerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
}

export const FullscreenPlayer: React.FC<FullscreenPlayerProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  const {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    isLoading,
    duration,
    volume,
    isMuted,
    repeat,
    shuffle,
    streamQuality,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    cycleRepeat,
    toggleShuffle,
    jumpToQueueIndex,
    playTrack,
    isLiked,
    toggleLike,
    isReposted,
    toggleRepost,
    setPlaylistModalTrack,
    setDownloadModalTrack,
  } = usePlayer();
  const { currentTime } = usePlaybackTime();

  const [sideTab, setSideTab] = useState<'queue' | 'comments' | 'related'>('queue');
  const [comments, setComments] = useState<SCComment[]>([]);
  const [related, setRelated] = useState<SCTrack[]>([]);

  useEffect(() => {
    if (!open || !currentTrack) return;
    let cancelled = false;
    api
      .trackDetails(currentTrack.id)
      .then((res) => {
        if (!cancelled) {
          setComments(res.comments || []);
          setRelated(res.related || []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, currentTrack?.id]);

  if (!open || !currentTrack) return null;

  const progress = duration > 0 ? currentTime / duration : 0;
  const liked = isLiked(currentTrack.id);

  return (
    <div className="keep-light-text fixed inset-0 z-50 flex flex-col bg-[#06060b]/90 backdrop-blur-3xl animate-in fade-in duration-300 overflow-hidden">
      {/* Ultra-saturated deep cover blur backdrop */}
      {currentTrack.artwork && (
        <div className="absolute -inset-24 pointer-events-none">
          <img
            src={currentTrack.artwork}
            alt=""
            className="w-full h-full object-cover scale-125"
            style={{ filter: 'blur(110px) saturate(210%) brightness(0.42)' }}
          />
        </div>
      )}
      <div className="noise-overlay absolute inset-0" />

      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-6 md:px-10 pt-5 pb-3">
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-full glass-pill text-[11px] font-mono-tech uppercase tracking-[0.16em] text-white/75 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            Aura Immersion
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[10.5px] font-mono-tech text-white/55">
            {streamQuality}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {currentTrack.permalinkUrl && (
            <a
              href={currentTrack.permalinkUrl}
              target="_blank"
              rel="noreferrer"
              className="h-9 px-3.5 rounded-2xl glass-pill flex items-center gap-2 text-xs text-white/75 hover:text-white"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              SoundCloud
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-2xl glass-pill flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
            title="Свернуть (Esc / F)"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-8 px-6 md:px-12 pb-8 pt-2 overflow-y-auto lg:overflow-hidden">
        {/* Left: Artwork + Typography + Live Visualizer + Waveform */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-6 min-h-0">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-7 my-auto">
            {/* Floating Art with Glow */}
            <div className="relative shrink-0">
              <div
                className="glow-backdrop absolute -inset-4 rounded-[38px] opacity-65 blur-2xl pointer-events-none transition-opacity"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                }}
              />
              <div className="relative w-56 h-56 sm:w-64 sm:h-64 xl:w-[304px] xl:h-[304px] rounded-[32px] overflow-hidden border border-white/25 shadow-[0_30px_80px_rgba(0,0,0,0.65)]">
                {currentTrack.artwork ? (
                  <img
                    src={currentTrack.artwork}
                    alt={currentTrack.title}
                    className={`w-full h-full object-cover transition-transform duration-700 ${
                      isPlaying ? 'scale-[1.03]' : 'scale-100'
                    }`}
                  />
                ) : (
                  <div className="w-full h-full accent-gradient-bg flex items-center justify-center">
                    <Radio className="w-16 h-16 text-white/80" />
                  </div>
                )}
              </div>
            </div>

            {/* Editorial Typography */}
            <div className="min-w-0 flex-1 text-center sm:text-left">
              {currentTrack.genre && (
                <span className="inline-block px-3 py-1 rounded-full glass-pill text-[11px] font-mono-tech uppercase tracking-wider text-white/75 mb-3">
                  #{currentTrack.genre}
                </span>
              )}
              <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-bold leading-tight text-white line-clamp-3">
                {currentTrack.title}
              </h1>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (currentTrack.artistId) {
                    onNavigate({ view: 'artist', id: currentTrack.artistId });
                  }
                }}
                className="mt-3 inline-flex items-center gap-2.5 text-base text-white/75 hover:text-white transition-colors cursor-pointer"
              >
                {currentTrack.artistAvatar && (
                  <img
                    src={currentTrack.artistAvatar}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover border border-white/20"
                  />
                )}
                <span className="font-medium">{currentTrack.artist}</span>
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-4 text-xs font-mono-tech text-white/50">
                <span>{formatCount(currentTrack.playbackCount)} просл.</span>
                <span>{formatCount(currentTrack.likesCount)} лайков</span>
                <span>{formatCount(currentTrack.commentCount)} комм.</span>
              </div>

              <div className="mt-5 flex items-center justify-center sm:justify-start gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleLike(currentTrack)}
                  className={`h-10 px-4 rounded-2xl flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
                    liked
                      ? 'bg-[var(--accent-primary)]/20 border-[var(--accent-primary)]/50 text-white'
                      : 'glass-pill text-white/80 hover:text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${liked ? 'fill-[var(--accent-primary)] text-[var(--accent-primary)]' : ''}`} />
                  {liked ? 'В лайках' : 'Лайк'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleRepost(currentTrack)}
                  className={`h-10 px-4 rounded-2xl flex items-center gap-2 text-xs font-medium border transition-all cursor-pointer ${
                    isReposted(currentTrack.id)
                      ? 'bg-[var(--accent-primary)]/20 border-[var(--accent-primary)]/50 text-white'
                      : 'glass-pill text-white/80 hover:text-white'
                  }`}
                >
                  <Repeat2 className="w-4 h-4" />
                  {isReposted(currentTrack.id) ? 'Репостнут' : 'Репост'}
                </button>
                <button
                  type="button"
                  onClick={() => setPlaylistModalTrack(currentTrack)}
                  className="h-10 px-4 rounded-2xl glass-pill flex items-center gap-2 text-xs font-medium text-white/80 hover:text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  В плейлист
                </button>
                <button
                  type="button"
                  onClick={() => setDownloadModalTrack(currentTrack)}
                  className="h-10 px-4 rounded-2xl glass-pill flex items-center gap-2 text-xs font-medium text-white/80 hover:text-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Скачать
                </button>
              </div>
            </div>
          </div>

          {/* Live Reactive Audio Spectrum */}
          <div className="h-14 w-full opacity-90">
            <VisualizerCanvas bars={56} />
          </div>

          {/* Real SoundCloud Waveform + Timed Comments */}
          <div className="glass-panel rounded-3xl p-5 flex flex-col gap-4">
            <Waveform
              waveformUrl={currentTrack.waveformUrl}
              seed={currentTrack.id}
              progress={progress}
              duration={duration}
              onSeek={seekTo}
              height={74}
              barsCount={128}
              comments={comments}
            />

            <div className="flex items-center justify-between gap-4">
              <span className="font-mono-tech text-xs text-white/55 w-14">
                {formatDuration(currentTime)}
              </span>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`p-2 rounded-xl cursor-pointer ${
                    shuffle ? 'text-[var(--accent-primary)] bg-white/10' : 'text-white/50 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => prevTrack()}
                  className="p-2 rounded-xl text-white/80 hover:text-white cursor-pointer"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="design-play-btn w-[52px] h-[52px] rounded-full accent-btn flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                >
                  {isLoading ? (
                    <div className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => nextTrack()}
                  className="p-2 rounded-xl text-white/80 hover:text-white cursor-pointer"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  className={`p-2 rounded-xl cursor-pointer ${
                    repeat !== 'off'
                      ? 'text-[var(--accent-primary)] bg-white/10'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="text-white/60 hover:text-white cursor-pointer shrink-0"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <div className="w-20 hidden sm:flex items-center">
                  <AuraSlider
                    min={0}
                    max={1}
                    step={0.01}
                    value={isMuted ? 0 : volume}
                    onChange={(v) => setVolume(v)}
                    ariaLabel="Громкость"
                  />
                </div>
                <span className="font-mono-tech text-xs text-white/55 w-12 text-right shrink-0">
                  {formatDuration(duration)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Frosted Glass Side Panel (Queue / Comments / Related) */}
        <div className="lg:col-span-5 glass-panel rounded-3xl p-4 flex flex-col min-h-[340px] lg:min-h-0 overflow-hidden">
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-black/25 border border-white/10 mb-3 shrink-0">
            {[
              { id: 'queue', label: 'Очередь', icon: <ListMusic className="w-3.5 h-3.5" /> },
              { id: 'comments', label: `Комм. (${comments.length})`, icon: <MessageSquare className="w-3.5 h-3.5" /> },
              { id: 'related', label: 'Похожие', icon: <Radio className="w-3.5 h-3.5" /> },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSideTab(tab.id as typeof sideTab)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  sideTab === tab.id
                    ? 'bg-white/15 text-white shadow'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-1">
            {sideTab === 'queue' &&
              queue.map((t, i) => {
                const active = i === queueIndex;
                return (
                  <button
                    key={`${t.id}-${i}`}
                    type="button"
                    onClick={() => jumpToQueueIndex(i)}
                    className={`flex items-center gap-3 p-2 rounded-2xl text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-white/15 border border-white/20'
                        : 'hover:bg-white/[0.07] border border-transparent'
                    }`}
                  >
                    <img
                      src={t.artworkSmall || t.artwork}
                      alt=""
                      className="w-10 h-10 rounded-xl object-cover bg-white/10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <FadeText
                        className={`text-xs font-medium ${
                          active ? 'text-[var(--accent-primary)]' : 'text-white/90'
                        }`}
                      >
                        {t.title}
                      </FadeText>
                      <FadeText className="text-[11px] text-white/50">{t.artist}</FadeText>
                    </div>
                    <span className="font-mono-tech text-[11px] text-white/40">
                      {formatDuration(t.duration)}
                    </span>
                  </button>
                );
              })}

            {sideTab === 'comments' &&
              (comments.length === 0 ? (
                <div className="m-auto text-xs text-white/45 py-10">Комментариев пока нет</div>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => {
                      if (c.timestamp !== null) seekTo(c.timestamp);
                    }}
                    className="flex items-start gap-3 p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] transition-colors cursor-pointer"
                  >
                    {c.user.avatar ? (
                      <img
                        src={c.user.avatar}
                        alt=""
                        className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-white/15 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <FadeText as="span" className="text-xs font-medium text-white/90 flex-1 min-w-0">
                          {c.user.username}
                        </FadeText>
                        {c.timestamp !== null && (
                          <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[var(--accent-primary)] shrink-0">
                            {formatDuration(c.timestamp)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/70 mt-0.5 break-words">{c.body}</p>
                    </div>
                  </div>
                ))
              ))}

            {sideTab === 'related' &&
              related.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => playTrack(t, related)}
                  className="flex items-center gap-3 p-2 rounded-2xl text-left hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <img
                    src={t.artworkSmall || t.artwork}
                    alt=""
                    className="w-10 h-10 rounded-xl object-cover bg-white/10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <FadeText className="text-xs font-medium text-white/90">{t.title}</FadeText>
                    <FadeText className="text-[11px] text-white/50">{t.artist}</FadeText>
                  </div>
                  <span className="font-mono-tech text-[11px] text-white/40">
                    {formatDuration(t.duration)}
                  </span>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
