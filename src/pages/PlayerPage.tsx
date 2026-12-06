import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  Download,
  ExternalLink,
  Headphones,
  Heart,
  ListMusic,
  Maximize2,
  MessageSquare,
  Mic2,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  Repeat2,
  Send,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, formatCount, formatDuration, scThumb } from '../api';
import { AuraSlider } from '../components/ui/AuraSlider';
import { AuraSwitch } from '../components/ui/AuraSwitch';
import { FadeText } from '../components/ui/FadeText';
import { VirtualList } from '../components/VirtualList';
import { VisualizerCanvas } from '../components/VisualizerCanvas';
import { Waveform } from '../components/Waveform';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCComment } from '../types';

interface PlayerPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenFullscreen: () => void;
}

export const PlayerPage: React.FC<PlayerPageProps> = ({ onNavigate, onOpenFullscreen }) => {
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
    isPreview,
    sleepTimerRemainingSec,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    cycleRepeat,
    toggleShuffle,
    jumpToQueueIndex,
    removeFromQueue,
    clearUpcomingQueue,
    appendSimilarToQueue,
    loadingSimilar,
    applyAudioFxPreset,
    startMyWave,
    waveActive,
    waveLoading,
    isLiked,
    toggleLike,
    isReposted,
    toggleRepost,
    postComment,
    setPlaylistModalTrack,
    setDownloadModalTrack,
    lyricsOpen,
    toggleLyricsOpen,
    lyricsData,
    scUser,
    loginWithSoundCloud,
    library,
    updateSettings,
  } = usePlayer();
  const { currentTime } = usePlaybackTime();

  const [bottomTab, setBottomTab] = useState<'queue' | 'comments'>('queue');
  const [comments, setComments] = useState<SCComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [attachTimestamp, setAttachTimestamp] = useState(true);
  const [sendingComment, setSendingComment] = useState(false);

  const s = library.settings;
  const design = s.uiLayout || 'glass';
  const isSlowed = s.playbackRate < 0.92 && s.reverbAmount > 20;
  const isSpeedUp = s.playbackRate > 1.12;

  useEffect(() => {
    if (!currentTrack) {
      setComments([]);
      return;
    }
    let cancelled = false;
    api
      .trackDetails(currentTrack.id)
      .then((res) => {
        if (!cancelled) setComments(res.comments || []);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id]);

  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const liked = currentTrack ? isLiked(currentTrack.id) : false;
  const reposted = currentTrack ? isReposted(currentTrack.id) : false;

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTrack || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    try {
      const created = await postComment(
        currentTrack.id,
        commentText.trim(),
        attachTimestamp ? Math.floor(currentTime) : 0
      );
      if (created) {
        setComments((prev) => [created, ...prev]);
        setCommentText('');
      }
    } finally {
      setSendingComment(false);
    }
  };

  const renderArtwork = (sizeClass: string) => {
    const isVinyl = s.artworkShape === 'vinyl' || design === 'vinyl';
    const shapeClass = isVinyl
      ? 'rounded-full'
      : s.artworkShape === 'square' || design === 'brutal' || design === 'cyber'
        ? 'rounded-[4px]'
        : 'ui-radius-lg';

    return (
      <div
        className={`relative ${sizeClass} ${shapeClass} overflow-hidden shrink-0 border border-white/25 shadow-[0_18px_52px_rgba(0,0,0,0.55)] bg-black/40 group ${
          design === 'brutal' ? 'border-2 border-white shadow-[6px_6px_0px_var(--accent-primary)]' : ''
        } ${isVinyl ? (isPlaying ? 'animate-vinyl' : 'animate-vinyl-paused') : ''}`}
      >
        {currentTrack?.artwork ? (
          <img src={currentTrack.artwork} alt={currentTrack.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-5 text-center bg-black/30">
            <Sparkles className="w-9 h-9 text-[var(--accent-primary)]" />
            <span className="font-display text-xs text-white/80">AuraCloud</span>
            <button
              type="button"
              onClick={() => startMyWave()}
              disabled={waveLoading}
              className="px-4 py-1.5 accent-btn text-xs font-bold cursor-pointer"
            >
              {waveLoading ? 'Сбор...' : 'Моя волна'}
            </button>
          </div>
        )}
        {isVinyl && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-[#120e0a]/90 border-2 border-[var(--accent-primary)]/70 shadow-inner flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-[var(--accent-primary)]" />
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderFxPills = () => (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={() => applyAudioFxPreset(isSlowed ? 'normal' : 'slowed')}
        className={`px-2.5 py-1 text-[10.5px] border transition-all cursor-pointer ${
          isSlowed ? 'accent-btn font-bold' : 'glass-pill text-white/75 hover:text-white'
        }`}
      >
        Slowed + Reverb
      </button>
      <button
        type="button"
        onClick={() => applyAudioFxPreset(isSpeedUp ? 'normal' : 'speedup')}
        className={`px-2.5 py-1 text-[10.5px] border transition-all cursor-pointer ${
          isSpeedUp ? 'accent-btn font-bold' : 'glass-pill text-white/75 hover:text-white'
        }`}
      >
        Speed Up
      </button>
      <button
        type="button"
        onClick={() => onNavigate({ view: 'settings', tab: 'audio' })}
        className={`px-2.5 py-1 text-[10.5px] border inline-flex items-center gap-1 transition-all cursor-pointer ${
          s.eqEnabled ? 'accent-btn font-bold' : 'glass-pill text-white/75 hover:text-white'
        }`}
      >
        <Headphones className="w-3 h-3" />
        EQ {s.eqEnabled ? 'ON' : ''}
      </button>
      {sleepTimerRemainingSec !== null && (
        <span className="px-2.5 py-1 rounded-full bg-black/40 border border-white/18 text-[10.5px] text-[var(--accent-primary)] inline-flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {Math.floor(sleepTimerRemainingSec / 60)}:{String(sleepTimerRemainingSec % 60).padStart(2, '0')}
        </span>
      )}
    </div>
  );

  const renderControlCapsule = () => (
    <div className="glass-capsule ui-radius-md px-4 py-2 flex items-center justify-between gap-2.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => currentTrack && toggleLike(currentTrack)}
          title="Лайк в SoundCloud (L)"
          className={`p-2 rounded-xl transition-all cursor-pointer disabled:opacity-30 ${
            liked ? 'text-[var(--accent-primary)] bg-white/14 glow-active' : 'text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => currentTrack && toggleRepost(currentTrack)}
          title="Репост в SoundCloud"
          className={`p-2 rounded-xl transition-all cursor-pointer disabled:opacity-30 ${
            reposted ? 'text-[var(--accent-primary)] bg-white/14 glow-active' : 'text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <Repeat2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => currentTrack && setPlaylistModalTrack(currentTrack)}
          title="В плейлист"
          className="p-2 rounded-xl text-white/75 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-30"
        >
          <Plus className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => currentTrack && setDownloadModalTrack(currentTrack)}
          title="Скачать трек (Оригинал / с Аудио FX)"
          className="p-2 rounded-xl text-white/75 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-30"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={cycleRepeat}
          className={`p-1.5 rounded-xl cursor-pointer ${
            repeat !== 'off' ? 'text-[var(--accent-primary)] bg-white/10 glow-active' : 'text-white/65 hover:text-white'
          }`}
        >
          {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
        </button>

        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => prevTrack()}
          className="p-1.5 rounded-xl text-white/85 hover:text-white disabled:opacity-30 cursor-pointer"
        >
          <SkipBack className="w-4 h-4 fill-current" />
        </button>

        <button
          type="button"
          onClick={() => (currentTrack ? togglePlay() : startMyWave())}
          className="design-play-btn w-11 h-11 rounded-full accent-btn flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          {isLoading || waveLoading ? (
            <div className="w-4 h-4 rounded-full border-2 border-current/30 border-t-current animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => nextTrack()}
          className="p-1.5 rounded-xl text-white/85 hover:text-white disabled:opacity-30 cursor-pointer"
        >
          <SkipForward className="w-4 h-4 fill-current" />
        </button>

        <button
          type="button"
          onClick={toggleShuffle}
          className={`p-1.5 rounded-xl cursor-pointer ${
            shuffle ? 'text-[var(--accent-primary)] bg-white/10 glow-active' : 'text-white/65 hover:text-white'
          }`}
        >
          <Shuffle className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!currentTrack}
          onClick={toggleLyricsOpen}
          title={lyricsData?.found ? 'Текст песни (найден!) — клавиша T' : 'Текст песни — клавиша T'}
          className={`relative p-2 ui-radius-btn cursor-pointer inline-flex items-center gap-1 text-xs disabled:opacity-30 border ${
            lyricsOpen
              ? 'nav-btn-active font-bold'
              : 'border-transparent text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <Mic2 className="w-4 h-4" />
          <span className="hidden xl:inline text-[11px]">Текст</span>
          {lyricsData?.found && !lyricsOpen && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] glow-active" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setBottomTab((t) => (t === 'comments' ? 'queue' : 'comments'))}
          className={`p-2 rounded-xl cursor-pointer inline-flex items-center gap-1 text-xs ${
            bottomTab === 'comments'
              ? 'text-[var(--accent-primary)] bg-white/14 glow-active'
              : 'text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          {comments.length > 0 && <span className="hidden sm:inline">{comments.length}</span>}
        </button>
        {currentTrack?.permalinkUrl && (
          <a
            href={currentTrack.permalinkUrl}
            target="_blank"
            rel="noreferrer"
            className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
      </div>
    </div>
  );

  const renderVolumeRow = () => (
    <div className="flex items-center justify-center gap-3.5 text-white/75">
      <button
        type="button"
        onClick={() => startMyWave()}
        title="Моя волна"
        className={`p-1.5 rounded-lg cursor-pointer ${waveActive ? 'text-[var(--accent-primary)]' : 'hover:text-white'}`}
      >
        <Sparkles className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => updateSettings({ visualizerEnabled: !s.visualizerEnabled })}
        title="Визуализатор"
        className={`p-1.5 rounded-lg cursor-pointer ${s.visualizerEnabled ? 'text-[var(--accent-primary)]' : 'text-white/40'}`}
      >
        <BarChart3 className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-2 flex-1 max-w-[230px]">
        <button type="button" onClick={toggleMute} className="text-white/80 hover:text-white cursor-pointer shrink-0">
          {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <AuraSlider
          min={0}
          max={1}
          step={0.01}
          value={isMuted ? 0 : volume}
          onChange={(v) => setVolume(v)}
          ariaLabel="Громкость"
        />
        <span className="text-xs font-bold text-[var(--accent-primary)] w-7 text-right shrink-0">
          {Math.round((isMuted ? 0 : volume) * 100)}
        </span>
      </div>
      {currentTrack && (
        <button type="button" onClick={onOpenFullscreen} title="На весь экран (F)" className="p-1.5 rounded-lg hover:text-white cursor-pointer">
          <Maximize2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  const renderQueueList = () =>
    queue.length === 0 ? (
      <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center gap-1">
        <div className="text-sm font-medium text-white/85 text-shadow-soft">Очередь пуста</div>
        <div className="text-xs text-white/55">Нажмите «+ Похожие» или запустите «Мою волну»</div>
      </div>
    ) : (
      <VirtualList
        items={queue}
        estimateRowHeight={s.compactMode ? 48 : 54}
        gap={4}
        className="flex flex-col gap-1"
        renderItem={(track, idx) => {
          const isCurrent = idx === queueIndex;
          const tLiked = isLiked(track.id);
          return (
            <div
              key={`${track.id}-${idx}`}
              onClick={() => jumpToQueueIndex(idx)}
              className={`group flex items-center gap-3 px-3 ${s.compactMode ? 'py-1.5' : 'py-2'} ui-radius-md cursor-pointer transition-all border ${
                isCurrent ? 'nav-btn-active' : 'bg-white/[0.03] border-transparent hover:bg-white/[0.10]'
              }`}
            >
              <span className="w-6 text-center text-[11px] text-white/50 shrink-0">
                {isCurrent && isPlaying ? (
                  <span className="inline-flex items-end gap-[2px] h-3">
                    <span className="eq-bar-1 w-[2px] h-full bg-[var(--accent-primary)] rounded-full origin-bottom" />
                    <span className="eq-bar-2 w-[2px] h-full bg-white rounded-full origin-bottom" />
                    <span className="eq-bar-3 w-[2px] h-full bg-[var(--accent-primary)] rounded-full origin-bottom" />
                  </span>
                ) : (
                  String(idx + 1).padStart(2, '0')
                )}
              </span>
              <img
                src={scThumb(track.artworkSmall || track.artwork, 'tiny')}
                alt=""
                loading="lazy"
                decoding="async"
                className="w-9 h-9 ui-radius-btn object-cover bg-white/10 shrink-0"
              />
              <div className="min-w-0 flex-1 flex flex-col justify-center gap-[2px]">
                <FadeText className={`text-xs font-semibold leading-[1.22] ${isCurrent ? 'text-[var(--accent-primary)]' : 'text-white/95'}`}>
                  {track.title}
                </FadeText>
                <FadeText className="text-[11px] leading-[1.22] text-white/60">{track.artist}</FadeText>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); toggleLike(track); }}
                  className={`p-1 ui-radius-btn cursor-pointer ${tLiked ? 'inline-flex text-[var(--accent-primary)]' : 'hidden group-hover:inline-flex text-white/45 hover:text-white'}`}
                >
                  <Heart className={`w-3.5 h-3.5 ${tLiked ? 'fill-current' : ''}`} />
                </button>
                {!isCurrent && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeFromQueue(idx); }}
                    className="hidden group-hover:inline-flex p-1 ui-radius-btn text-white/45 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="text-[11px] text-white/55 w-10 text-right shrink-0 font-mono-tech">
                {formatDuration(track.duration)}
              </span>
            </div>
          );
        }}
      />
    );

  const renderCommentsList = () => (
    <div className="flex flex-col gap-2.5 h-full min-h-0">
      {currentTrack && (
        <form onSubmit={handleSendComment} className="flex flex-wrap items-center gap-2 shrink-0">
          {scUser ? (
            <>
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Комментарий в SoundCloud..."
                className="flex-1 min-w-[160px] px-3.5 py-2 ui-radius-md bg-black/35 border border-white/18 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <div
                onClick={() => setAttachTimestamp((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.08] text-[10.5px] text-white/80 cursor-pointer select-none"
              >
                <AuraSwitch
                  size="sm"
                  checked={attachTimestamp}
                  onChange={setAttachTimestamp}
                />
                <span>{formatDuration(currentTime)}</span>
              </div>
              <button
                type="submit"
                disabled={!commentText.trim() || sendingComment}
                className="px-3.5 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() =>
                window.electronAPI?.soundcloudLogin
                  ? loginWithSoundCloud()
                  : onNavigate({ view: 'settings', tab: 'account' })
              }
              className="w-full px-3.5 py-2 rounded-xl bg-black/30 border border-white/15 text-xs text-white/75 hover:text-white text-left cursor-pointer"
            >
              Войдите в аккаунт SoundCloud, чтобы оставлять комментарии →
            </button>
          )}
        </form>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1.5 pr-1">
        {comments.length === 0 ? (
          <div className="m-auto text-xs text-white/50 py-6">Комментариев пока нет</div>
        ) : (
          comments.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => c.timestamp !== null && seekTo(c.timestamp)}
              className="flex items-start gap-2.5 p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] text-left cursor-pointer"
            >
              {c.user.avatar ? (
                <img
                  src={scThumb(c.user.avatar, 'tiny')}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-white/15 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <FadeText as="span" className="text-xs font-semibold text-white/95 flex-1 min-w-0">
                    {c.user.username}
                  </FadeText>
                  {c.timestamp !== null && (
                    <span className="text-[10px] text-[var(--accent-primary)] shrink-0">{formatDuration(c.timestamp)}</span>
                  )}
                </div>
                <p className="text-xs text-white/80 mt-0.5 break-words">{c.body}</p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  // ================= DESIGN 2: CYBERDECK BENTO HUD =================
  if (design === 'cyber') {
    return (
      <div className="h-full p-4 grid grid-cols-1 lg:grid-cols-12 grid-rows-12 gap-3 overflow-y-auto lg:overflow-hidden">
        <div className="lg:col-span-4 lg:row-span-7 glass-panel ui-radius-lg p-5 flex flex-col items-center justify-center gap-4">
          {renderArtwork('w-48 h-48 xl:w-56 xl:h-56')}
          {renderFxPills()}
        </div>

        <div className="lg:col-span-5 lg:row-span-7 glass-panel ui-radius-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-[10px] tracking-widest text-[var(--accent-primary)]">
            <span>// NOW_PLAYING</span>
            <span>{streamQuality}</span>
          </div>
          <div className="text-center min-w-0 w-full">
            <FadeText as="h1" className="title-dynamic text-2xl xl:text-3xl font-bold text-white w-full">
              {currentTrack ? currentTrack.title : 'NO_TRACK_LOADED'}
            </FadeText>
            <button
              type="button"
              onClick={() => currentTrack?.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })}
              className="mt-1 text-sm text-white/70 hover:text-white cursor-pointer max-w-full inline-block"
            >
              <FadeText as="span">{currentTrack?.artist || 'AURACLOUD CYBERDECK'}</FadeText>
            </button>
          </div>
          <Waveform
            waveformUrl={currentTrack?.waveformUrl}
            seed={currentTrack?.id || 21}
            progress={progress}
            duration={duration}
            onSeek={currentTrack ? seekTo : undefined}
            height={68}
            barsCount={92}
            comments={comments}
          />
          <div className="flex justify-between text-[11px] text-white/60">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
          {renderControlCapsule()}
          {renderVolumeRow()}
        </div>

        <div className="lg:col-span-3 lg:row-span-7 glass-panel ui-radius-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] tracking-widest text-[var(--accent-primary)]">
            <span>SPECTRUM_HUD</span>
            <span>{s.visualizerStyle.toUpperCase()}</span>
          </div>
          <div className="flex-1 py-4 min-h-[120px]">
            <VisualizerCanvas bars={28} />
          </div>
          <div className="flex justify-between text-[11px] text-white/60">
            <span>{formatCount(currentTrack?.playbackCount || 0)} PLAYS</span>
            <span>{formatCount(currentTrack?.likesCount || 0)} LIKES</span>
          </div>
        </div>

        <div className="lg:col-span-7 lg:row-span-5 glass-panel ui-radius-lg p-4 flex flex-col min-h-[190px] overflow-hidden">
          <div className="flex items-center justify-between mb-2 shrink-0">
            <span className="text-xs font-bold text-white">// ОЧЕРЕДЬ [{queue.length}]</span>
            <button
              type="button"
              disabled={loadingSimilar}
              onClick={() => appendSimilarToQueue()}
              className="px-3 py-1 accent-btn text-[11px] font-bold cursor-pointer"
            >
              {loadingSimilar ? '...' : '+ ПОХОЖИЕ'}
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">{renderQueueList()}</div>
        </div>

        <div className="lg:col-span-5 lg:row-span-5 glass-panel ui-radius-lg p-4 flex flex-col min-h-[190px] overflow-hidden">
          <div className="text-xs font-bold text-white mb-2 shrink-0">// КОММЕНТАРИИ [{comments.length}]</div>
          {renderCommentsList()}
        </div>
      </div>
    );
  }

  // ================= DESIGN 3: LIQUID APPLE / VISIONOS PEARL =================
  if (design === 'apple') {
    return (
      <div className="h-full overflow-y-auto p-6 md:p-9 flex flex-col justify-between gap-7">
        <div className="my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-5xl w-full mx-auto">
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative">
              <div
                className="glow-backdrop absolute -inset-6 rounded-[40px] blur-3xl opacity-45 pointer-events-none transition-opacity"
                style={{ background: 'var(--accent-primary)' }}
              />
              {renderArtwork('w-64 h-64 sm:w-72 sm:h-72')}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-5 text-left">
            <div>
              <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] text-white/90">
                {streamQuality} · Liquid Audio
              </span>
              <h1 className="title-dynamic text-3xl sm:text-4xl font-bold text-white mt-3 leading-tight text-shadow-soft">
                {currentTrack ? currentTrack.title : 'Выберите трек'}
              </h1>
              <button
                type="button"
                onClick={() => currentTrack?.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })}
                className="mt-1.5 text-lg text-white/80 hover:text-white cursor-pointer"
              >
                {currentTrack?.artist || 'SoundCloud Aura'}
              </button>
            </div>

            <div>
              <Waveform
                waveformUrl={currentTrack?.waveformUrl}
                seed={currentTrack?.id || 21}
                progress={progress}
                duration={duration}
                onSeek={currentTrack ? seekTo : undefined}
                height={52}
                barsCount={104}
                compact
              />
              <div className="mt-1.5 flex justify-between text-xs text-white/70">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>

            {renderControlCapsule()}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[200px]">{renderVolumeRow()}</div>
              {renderFxPills()}
            </div>
          </div>
        </div>

        {/* Floating Liquid Pearl Up Next Glass Card (100% Accent-Reactive!) */}
        <div className="max-w-5xl w-full mx-auto glass-panel ui-radius-lg p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBottomTab('queue')}
                className={`px-3.5 py-1.5 rounded-full text-xs cursor-pointer ${
                  bottomTab === 'queue' ? 'accent-btn font-bold' : 'glass-pill text-white/80'
                }`}
              >
                Далее ({queue.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('comments')}
                className={`px-3.5 py-1.5 rounded-full text-xs cursor-pointer ${
                  bottomTab === 'comments' ? 'accent-btn font-bold' : 'glass-pill text-white/80'
                }`}
              >
                Комментарии ({comments.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => appendSimilarToQueue()}
              className="px-4 py-1.5 accent-btn font-bold text-xs cursor-pointer"
            >
              + Похожие
            </button>
          </div>
          <div className="max-h-52 overflow-y-auto">
            {bottomTab === 'queue' ? renderQueueList() : renderCommentsList()}
          </div>
        </div>
      </div>
    );
  }

  // ================= DESIGN 4: NEO-BRUTAL STREET POSTER =================
  if (design === 'brutal') {
    return (
      <div className="h-full overflow-y-auto p-5 md:p-6 flex flex-col gap-5">
        <div className="glass-panel p-6 flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
            {renderArtwork('w-40 h-40 sm:w-44 sm:h-44')}
            <div className="flex-1 min-w-0">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-bold mb-2">
                <span>SOUNDCLOUD // {streamQuality}</span>
              </div>
              <h1 className="title-dynamic text-2xl md:text-4xl font-bold text-white leading-tight">
                {currentTrack ? currentTrack.title : 'DROP A TRACK'}
              </h1>
              <button
                type="button"
                onClick={() => currentTrack?.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })}
                className="text-base font-bold text-[var(--accent-primary)] hover:underline mt-1 cursor-pointer"
              >
                {currentTrack?.artist || 'AURACLOUD POSTER'}
              </button>
              <div className="mt-3 flex justify-start">{renderFxPills()}</div>
            </div>
          </div>

          <Waveform
            waveformUrl={currentTrack?.waveformUrl}
            seed={currentTrack?.id || 21}
            progress={progress}
            duration={duration}
            onSeek={currentTrack ? seekTo : undefined}
            height={88}
            barsCount={144}
            comments={comments}
          />

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-7">{renderControlCapsule()}</div>
            <div className="md:col-span-5">{renderVolumeRow()}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-[240px]">
          <div className="glass-panel p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase">ОЧЕРЕДЬ ({queue.length})</span>
              <button
                type="button"
                onClick={() => appendSimilarToQueue()}
                className="px-3.5 py-1 accent-btn text-xs font-bold cursor-pointer"
              >
                + ПОХОЖИЕ
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto">{renderQueueList()}</div>
          </div>

          <div className="glass-panel p-4 flex flex-col gap-3">
            <span className="text-xs font-bold text-white uppercase">КОММЕНТАРИИ ({comments.length})</span>
            <div className="flex-1 min-h-[210px]">{renderCommentsList()}</div>
          </div>
        </div>
      </div>
    );
  }

  // ================= DESIGN 5: NOIR VINYL STUDIO (100% ACCENT REACTIVE!) =================
  if (design === 'vinyl') {
    return (
      <div className="h-full overflow-y-auto p-6 md:p-8 flex flex-col items-center justify-between gap-6">
        <div className="my-auto flex flex-col items-center gap-5 w-full max-w-2xl text-center">
          <div className="relative p-3 rounded-full border border-[var(--accent-primary)]/45 bg-black/35 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
            <div
              className="glow-backdrop absolute -inset-6 rounded-full blur-3xl opacity-35 pointer-events-none transition-opacity"
              style={{ background: 'var(--accent-primary)' }}
            />
            {renderArtwork('w-56 h-56 sm:w-64 sm:h-64')}
          </div>

          <div className="w-full min-w-0 flex flex-col items-center gap-1">
            <FadeText as="h1" className="title-dynamic text-2xl sm:text-4xl font-bold leading-tight text-white text-shadow-soft w-full">
              {currentTrack ? currentTrack.title : 'NOIR VINYL'}
            </FadeText>
            <button
              type="button"
              onClick={() => currentTrack?.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })}
              className="text-sm text-[var(--accent-primary)] hover:text-white cursor-pointer max-w-full"
            >
              <FadeText as="span">{currentTrack?.artist || 'Включите трек или Мою волну'}</FadeText>
            </button>
          </div>

          {renderFxPills()}

          <div className="w-full">
            <Waveform
              waveformUrl={currentTrack?.waveformUrl}
              seed={currentTrack?.id || 21}
              progress={progress}
              duration={duration}
              onSeek={currentTrack ? seekTo : undefined}
              height={52}
              barsCount={110}
              compact
            />
            <div className="mt-1 flex justify-between text-[11px] text-white/60">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="w-full max-w-lg">{renderControlCapsule()}</div>
          <div className="w-full max-w-md">{renderVolumeRow()}</div>
        </div>

        <div className="w-full max-w-3xl glass-panel ui-radius-lg p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBottomTab('queue')}
                className={`px-3 py-1 rounded-full text-xs cursor-pointer ${bottomTab === 'queue' ? 'accent-btn font-bold' : 'text-white/65'}`}
              >
                Очередь ({queue.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('comments')}
                className={`px-3 py-1 rounded-full text-xs cursor-pointer ${bottomTab === 'comments' ? 'accent-btn font-bold' : 'text-white/65'}`}
              >
                Комментарии ({comments.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => appendSimilarToQueue()}
              className="px-3.5 py-1 accent-btn text-xs font-bold cursor-pointer"
            >
              + Похожие
            </button>
          </div>
          <div className="max-h-52 overflow-y-auto">
            {bottomTab === 'queue' ? renderQueueList() : renderCommentsList()}
          </div>
        </div>
      </div>
    );
  }

  // ================= DESIGN 6: AURA STUDIO CLASSIC (ORIGINAL BELOVED THEME!) =================
  if (design === 'aura') {
    return (
      <div className="h-full overflow-y-auto p-5 md:p-7 flex flex-col gap-5">
        <div className="glass-panel ui-radius-lg p-5 md:p-7 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row items-center md:items-end gap-6">
            <div className="relative shrink-0">
              <div
                className="glow-backdrop absolute -inset-4 ui-radius-lg blur-2xl opacity-40 pointer-events-none transition-opacity"
                style={{ background: 'var(--accent-primary)' }}
              />
              {renderArtwork('w-48 h-48 lg:w-56 lg:h-56')}
            </div>

            <div className="min-w-0 flex-1 w-full flex flex-col gap-3 text-center md:text-left">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                <span className="px-2.5 py-0.5 glass-pill text-[10.5px] font-bold text-[var(--accent-primary)]">
                  {streamQuality}
                </span>
                {currentTrack?.genre && (
                  <span className="px-2.5 py-0.5 glass-pill text-[10.5px] text-white/75">
                    #{currentTrack.genre}
                  </span>
                )}
                {currentTrack && currentTrack.playbackCount > 0 && (
                  <span className="text-[11px] text-white/55">
                    {formatCount(currentTrack.playbackCount)} просл.
                  </span>
                )}
              </div>

              <div className="min-w-0 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() =>
                    currentTrack &&
                    onNavigate({ view: 'track', id: currentTrack.id, initialTrack: currentTrack })
                  }
                  className="text-center md:text-left hover:opacity-90 cursor-pointer block p-0"
                >
                  <FadeText className="title-dynamic text-2xl lg:text-4xl font-bold leading-[1.15] text-white text-shadow-soft">
                    {currentTrack ? currentTrack.title : 'ВЫБЕРИТЕ ТРЕК'}
                  </FadeText>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    currentTrack?.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })
                  }
                  className="text-center md:text-left text-sm lg:text-base text-white/75 hover:text-white cursor-pointer block p-0"
                >
                  <FadeText className="leading-[1.25]">
                    {currentTrack?.artist || 'Aura Studio · SoundCloud'}
                  </FadeText>
                </button>
              </div>

              <div className="flex justify-center md:justify-start">{renderFxPills()}</div>
            </div>
          </div>

          {s.visualizerEnabled && isPlaying && (
            <div className="h-11 w-full opacity-85">
              <VisualizerCanvas bars={56} />
            </div>
          )}

          <div>
            <Waveform
              waveformUrl={currentTrack?.waveformUrl}
              seed={currentTrack?.id || 21}
              progress={progress}
              duration={duration}
              onSeek={currentTrack ? seekTo : undefined}
              height={72}
              barsCount={128}
              comments={comments}
            />
            <div className="mt-1.5 flex justify-between text-[11px] text-white/60 font-mono-tech">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div className="lg:col-span-7">{renderControlCapsule()}</div>
            <div className="lg:col-span-5">{renderVolumeRow()}</div>
          </div>
        </div>

        <div className="glass-panel ui-radius-lg p-4 md:p-5 flex flex-col gap-3 flex-1 min-h-[240px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBottomTab('queue')}
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-1.5 rounded-full border cursor-pointer ${
                  bottomTab === 'queue' ? 'nav-btn-active font-bold' : 'glass-pill text-white/70 hover:text-white'
                }`}
              >
                <ListMusic className="w-3.5 h-3.5" />
                Очередь ({queue.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('comments')}
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-1.5 rounded-full border cursor-pointer ${
                  bottomTab === 'comments' ? 'nav-btn-active font-bold' : 'glass-pill text-white/70 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Комментарии ({comments.length})
              </button>
            </div>
            <div className="flex items-center gap-2">
              {bottomTab === 'queue' && queue.length > queueIndex + 1 && (
                <button
                  type="button"
                  onClick={clearUpcomingQueue}
                  className="px-3 py-1.5 glass-pill text-[11px] text-white/75 cursor-pointer"
                >
                  Очистить
                </button>
              )}
              <button
                type="button"
                disabled={loadingSimilar}
                onClick={() => appendSimilarToQueue()}
                className="px-4 py-1.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Radio className="w-3.5 h-3.5" />
                {loadingSimilar ? 'Ищем...' : '+ Похожие'}
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 max-h-72 overflow-y-auto">
            {bottomTab === 'queue' ? renderQueueList() : renderCommentsList()}
          </div>
        </div>
      </div>
    );
  }

  // ================= DESIGN 1 (DEFAULT): GLASS PULSE =================
  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="p-5 md:p-7 flex flex-col md:flex-row items-center md:items-stretch gap-6 md:gap-8 shrink-0">
        {renderArtwork('w-[220px] h-[220px] lg:w-[264px] lg:h-[264px]')}

        <div className="flex-1 min-w-0 w-full flex flex-col justify-center gap-3.5">
          <div className="text-center min-w-0 w-full flex flex-col items-center gap-1">
            <div className="flex items-center justify-center gap-2 min-w-0 max-w-full">
              <button
                type="button"
                onClick={() =>
                  currentTrack &&
                  onNavigate({ view: 'track', id: currentTrack.id, initialTrack: currentTrack })
                }
                className="min-w-0 max-w-full hover:opacity-90 cursor-pointer block p-0"
              >
                <FadeText
                  as="span"
                  className="title-dynamic text-2xl lg:text-[30px] font-bold leading-[1.18] text-white text-shadow-soft"
                >
                  {currentTrack ? currentTrack.title : 'ВЫБЕРИТЕ ТРЕК'}
                </FadeText>
              </button>
              {currentTrack && (
                <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shrink-0 glow-active" />
              )}
            </div>

            <div className="flex items-center justify-center gap-2.5 text-sm text-white/75 text-shadow-soft min-w-0">
              {currentTrack ? (
                <>
                  <button
                    type="button"
                    onClick={() => currentTrack.artistId && onNavigate({ view: 'artist', id: currentTrack.artistId })}
                    className="hover:text-white hover:underline underline-offset-2 cursor-pointer max-w-[320px]"
                  >
                    <FadeText as="span">{currentTrack.artist}</FadeText>
                  </button>
                  {isPreview && (
                    <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/15 text-[10px] text-amber-200 shrink-0">
                      GO+ 30s
                    </span>
                  )}
                </>
              ) : (
                <span className="text-white/55 text-xs">
                  Запустите Мою волну или найдите любой трек SoundCloud
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-[11px] text-white/75 w-10 text-right shrink-0">{formatDuration(currentTime)}</span>
            <div className="flex-1 flex items-center">
              <AuraSlider
                min={0}
                max={Math.max(1000, duration)}
                step={250}
                value={Math.min(duration || 1000, currentTime)}
                onChange={(ms) => currentTrack && seekTo(ms)}
                ariaLabel="Прогресс трека"
              />
            </div>
            <span className="text-[11px] text-white/75 w-10 shrink-0">{formatDuration(duration)}</span>
          </div>

          <div className="relative h-[78px] ui-radius-md glass-capsule flex items-center px-4">
            <div className="relative z-10 w-full">
              <Waveform
                waveformUrl={currentTrack?.waveformUrl}
                seed={currentTrack?.id || 21}
                progress={progress}
                duration={duration}
                onSeek={currentTrack ? seekTo : undefined}
                height={48}
                barsCount={120}
                compact
              />
            </div>
            {currentTrack && (
              <div className="absolute right-3 top-1.5 z-10 flex items-center gap-2 text-[10px] text-white/60 pointer-events-none font-mono-tech">
                <span>{streamQuality}</span>
                {currentTrack.playbackCount > 0 && <span>· {formatCount(currentTrack.playbackCount)}</span>}
              </div>
            )}
          </div>

          {renderControlCapsule()}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex-1 min-w-[220px]">{renderVolumeRow()}</div>
            {renderFxPills()}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col border-t border-white/16">
        <div className="px-5 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBottomTab('queue')}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full cursor-pointer ${
                bottomTab === 'queue' ? 'bg-white/15 text-white border border-white/20' : 'text-white/60 hover:text-white'
              }`}
            >
              <ListMusic className="w-3.5 h-3.5" />
              {queue.length > 0 ? `В очереди · ${queue.length}` : 'В очереди пусто'}
            </button>
            <button
              type="button"
              onClick={() => setBottomTab('comments')}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full cursor-pointer ${
                bottomTab === 'comments' ? 'bg-white/15 text-white border border-white/20' : 'text-white/60 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Комментарии ({comments.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {bottomTab === 'queue' && queue.length > queueIndex + 1 && (
              <button
                type="button"
                onClick={clearUpcomingQueue}
                className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[11px] text-white/75 cursor-pointer"
              >
                Очистить
              </button>
            )}
            <button
              type="button"
              disabled={loadingSimilar}
              onClick={() => appendSimilarToQueue()}
              className="px-4 py-1.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 hover:scale-[1.03] transition-transform cursor-pointer disabled:opacity-60"
            >
              <Radio className="w-3.5 h-3.5" />
              {loadingSimilar ? 'Ищем...' : '+ Похожие'}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4">
          {bottomTab === 'queue' ? renderQueueList() : renderCommentsList()}
        </div>
      </div>
    </div>
  );
};
