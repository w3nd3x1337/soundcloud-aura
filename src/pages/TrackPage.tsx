import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Clock,
  Download,
  ExternalLink,
  GlobeLock,
  Heart,
  ListPlus,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat2,
  Send,
} from 'lucide-react';
import { api, formatCount, formatDuration, formatRelativeDate } from '../api';
import { TrackRow } from '../components/TrackRow';
import { AuraSwitch } from '../components/ui/AuraSwitch';
import { FadeText } from '../components/ui/FadeText';
import { VisualizerCanvas } from '../components/VisualizerCanvas';
import { Waveform } from '../components/Waveform';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCComment, SCTrack } from '../types';

interface TrackPageProps {
  trackId: number;
  initialTrack?: SCTrack;
  onNavigate: (route: AppRoute) => void;
}

export const TrackPage: React.FC<TrackPageProps> = ({ trackId, initialTrack, onNavigate }) => {
  const {
    currentTrack,
    isPlaying,
    duration,
    playTrack,
    togglePlay,
    seekTo,
    isLiked,
    toggleLike,
    isReposted,
    toggleRepost,
    postComment,
    scUser,
    loginWithSoundCloud,
    addToQueue,
    setPlaylistModalTrack,
    setDownloadModalTrack,
  } = usePlayer();
  const { currentTime } = usePlaybackTime();

  const [track, setTrack] = useState<SCTrack | null>(initialTrack || null);
  const [related, setRelated] = useState<SCTrack[]>([]);
  const [comments, setComments] = useState<SCComment[]>([]);
  const [loading, setLoading] = useState(!initialTrack);
  const [commentBody, setCommentBody] = useState('');
  const [attachTs, setAttachTs] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(!initialTrack);
    api
      .trackDetails(trackId)
      .then((res) => {
        if (!cancelled) {
          setTrack(res.track);
          setRelated(res.related || []);
          setComments(res.comments || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [trackId, initialTrack]);

  if (loading && !track) {
    return (
      <div className="p-6 animate-pulse flex flex-col gap-6 pb-8">
        <div className="h-[300px] rounded-[28px] bg-white/[0.08]" />
        <div className="h-40 rounded-3xl bg-white/[0.06]" />
      </div>
    );
  }

  if (!track) {
    return (
      <div className="p-6">
        <div className="glass-panel rounded-3xl p-10 text-center text-white/65">Трек не найден.</div>
      </div>
    );
  }

  const isCurrent = currentTrack?.id === track.id;
  const progress = isCurrent && duration > 0 ? currentTime / duration : 0;
  const liked = isLiked(track.id);
  const reposted = isReposted(track.id);

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim() || sending) return;
    setSending(true);
    try {
      const ts = attachTs && isCurrent ? Math.floor(currentTime) : 0;
      const created = await postComment(track.id, commentBody.trim(), ts);
      if (created) {
        setComments((prev) => [created, ...prev]);
        setCommentBody('');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-5 md:p-7 flex flex-col gap-6 pb-10">
      <section className="relative rounded-[28px] overflow-hidden glass-panel p-6 md:p-8 border border-white/18">
        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col md:flex-row gap-6 items-start md:items-end">
            <div className="w-44 h-44 md:w-52 md:h-52 rounded-[22px] overflow-hidden shrink-0 border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.55)] bg-black/30">
              {track.artwork ? (
                <img src={track.artwork} alt={track.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full accent-btn flex items-center justify-center">
                  <Radio className="w-12 h-12" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {track.genre && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'search', query: track.genre, tab: 'tracks' })}
                    className="px-3 py-0.5 rounded-full glass-pill text-[11px] font-mono-tech uppercase text-white/90 cursor-pointer"
                  >
                    #{track.genre}
                  </button>
                )}
                {track.createdAt && (
                  <span className="text-xs font-mono-tech text-white/55">
                    {formatRelativeDate(track.createdAt)}
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-bold uppercase text-white text-shadow-soft leading-tight">
                {track.title}
              </h1>

              <button
                type="button"
                onClick={() => track.artistId && onNavigate({ view: 'artist', id: track.artistId })}
                className="mt-2.5 inline-flex items-center gap-2.5 text-base text-white/85 hover:text-white cursor-pointer"
              >
                {track.artistAvatar && (
                  <img
                    src={track.artistAvatar}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover border border-white/25"
                  />
                )}
                <span className="font-medium">{track.artist}</span>
                {track.artistVerified && (
                  <BadgeCheck className="w-4 h-4 text-[var(--accent-primary)]" />
                )}
              </button>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                {track.isBlocked && (
                  <div className="w-full mb-2 px-4 py-2.5 ui-radius-md bg-rose-500/20 border border-rose-400/45 text-xs font-medium text-rose-100 flex items-center gap-2">
                    <GlobeLock className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>{track.blockReason || 'Трек недоступен в вашем регионе'} (ограничение SoundCloud)</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => (isCurrent ? togglePlay() : playTrack(track, [track, ...related]))}
                  className="h-10 px-6 rounded-full accent-btn text-xs font-bold inline-flex items-center gap-2 hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  {isCurrent && isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      Пауза
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      Слушать
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => toggleLike(track)}
                  className={`h-10 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer transition-all ${
                    liked
                      ? 'bg-white/20 border-[var(--accent-primary)] text-[var(--accent-primary)] glow-active'
                      : 'glass-pill text-white/85 hover:text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                  {formatCount(track.likesCount)}
                </button>

                <button
                  type="button"
                  onClick={() => toggleRepost(track)}
                  className={`h-10 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer transition-all ${
                    reposted
                      ? 'bg-white/20 border-[var(--accent-primary)] text-[var(--accent-primary)] glow-active'
                      : 'glass-pill text-white/85 hover:text-white'
                  }`}
                >
                  <Repeat2 className="w-4 h-4" />
                  {reposted ? 'Репостнут' : formatCount(track.repostsCount)}
                </button>

                <button
                  type="button"
                  onClick={() => setDownloadModalTrack(track)}
                  className="h-10 px-3.5 rounded-full glass-pill text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Скачать
                </button>

                <button
                  type="button"
                  onClick={() => addToQueue(track)}
                  className="h-10 px-3.5 rounded-full glass-pill text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ListPlus className="w-4 h-4" />
                  Очередь
                </button>

                <button
                  type="button"
                  onClick={() => setPlaylistModalTrack(track)}
                  className="h-10 px-3.5 rounded-full glass-pill text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Плейлист
                </button>

                {track.permalinkUrl && (
                  <a
                    href={track.permalinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="h-10 px-3.5 rounded-full glass-pill text-xs text-white/80 hover:text-white inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    SC
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="pt-1">
            <Waveform
              waveformUrl={track.waveformUrl}
              seed={track.id}
              progress={progress}
              duration={isCurrent ? duration : track.duration}
              onSeek={(ms) => {
                if (isCurrent) seekTo(ms);
                else playTrack(track, [track, ...related]).then(() => seekTo(ms));
              }}
              height={78}
              barsCount={136}
              comments={comments}
            />
            <div className="mt-2 flex items-center justify-between text-xs font-mono-tech text-white/60">
              <span>{formatDuration(isCurrent ? currentTime : 0)}</span>
              <span>{formatCount(track.playbackCount)} просл.</span>
              <span>{formatDuration(isCurrent ? duration : track.duration)}</span>
            </div>
          </div>

          {isCurrent && isPlaying && (
            <div className="h-10 opacity-85">
              <VisualizerCanvas bars={60} />
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 glass-panel rounded-[26px] p-5 flex flex-col gap-3.5">
          <h2 className="font-display text-sm font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[var(--accent-primary)]" />
            Комментарии SoundCloud ({comments.length})
          </h2>

          {/* Write real SC comment */}
          {scUser ? (
            <form onSubmit={handleSubmitComment} className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Написать комментарий..."
                  className="flex-1 px-3.5 py-2 rounded-2xl bg-black/35 border border-white/18 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="submit"
                  disabled={!commentBody.trim() || sending}
                  className="px-3.5 py-2 rounded-2xl accent-btn text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
              {isCurrent && (
                <div
                  onClick={() => setAttachTs((v) => !v)}
                  className="inline-flex items-center gap-2 text-[11px] font-mono-tech text-white/70 cursor-pointer w-fit select-none"
                >
                  <AuraSwitch size="sm" checked={attachTs} onChange={setAttachTs} />
                  <Clock className="w-3 h-3" />
                  <span>Привязать к {formatDuration(currentTime)}</span>
                </div>
              )}
            </form>
          ) : (
            <button
              type="button"
              onClick={() =>
                window.electronAPI?.soundcloudLogin
                  ? loginWithSoundCloud()
                  : onNavigate({ view: 'settings' })
              }
              className="px-3.5 py-2 rounded-2xl bg-black/30 border border-white/15 text-xs text-white/75 hover:text-white text-left cursor-pointer"
            >
              Войдите в аккаунт SoundCloud, чтобы оставлять комментарии →
            </button>
          )}

          <div className="flex flex-col gap-1.5 max-h-[420px] overflow-y-auto pr-1">
            {comments.length === 0 ? (
              <p className="text-xs text-white/45 py-4">Комментариев пока нет.</p>
            ) : (
              comments.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    if (c.timestamp !== null) {
                      if (isCurrent) seekTo(c.timestamp);
                      else playTrack(track, [track, ...related]).then(() => seekTo(c.timestamp!));
                    }
                  }}
                  className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] text-left cursor-pointer"
                >
                  {c.user.avatar ? (
                    <img
                      src={c.user.avatar}
                      alt=""
                      className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/18"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-white/15 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <FadeText as="span" className="text-xs font-medium text-white/95 flex-1 min-w-0">
                        {c.user.username}
                      </FadeText>
                      {c.timestamp !== null && (
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-black/35 text-[var(--accent-primary)] shrink-0">
                          {formatDuration(c.timestamp)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/80 mt-0.5 break-words">{c.body}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 glass-panel rounded-[26px] p-5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Похожие треки</h2>
            {related.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(related[0], related)}
                className="px-3.5 py-1.5 rounded-full accent-btn text-xs font-bold cursor-pointer"
              >
                Играть всё
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1">
            {related.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} trackList={related} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
