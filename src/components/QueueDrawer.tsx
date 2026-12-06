import React from 'react';
import { Radio, Trash2, X } from 'lucide-react';
import { formatDuration, scThumb } from '../api';
import { usePlayer } from '../context/PlayerContext';
import { AuraSwitch } from './ui/AuraSwitch';
import { FadeText } from './ui/FadeText';
import { VirtualList } from './VirtualList';

interface QueueDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ open, onClose }) => {
  const {
    queue,
    queueIndex,
    jumpToQueueIndex,
    removeFromQueue,
    clearUpcomingQueue,
    library,
    updateSettings,
  } = usePlayer();

  if (!open) return null;

  return (
    <aside className="w-[330px] shrink-0 p-3.5 pl-0 z-20 flex flex-col">
      <div className="glass-panel rounded-3xl flex-1 flex flex-col min-h-0 overflow-hidden p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">Очередь</h3>
            <p className="text-[11px] text-white/45 font-mono-tech">{queue.length} треков</p>
          </div>
          <div className="flex items-center gap-1.5">
            {queue.length > queueIndex + 1 && (
              <button
                type="button"
                onClick={clearUpcomingQueue}
                title="Очистить следующие"
                className="px-2.5 py-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-[11px] text-white/70 hover:text-white cursor-pointer"
              >
                Очистить
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Auto-Radio toggle */}
        <div
          onClick={() => updateSettings({ autoplayRelated: !library.settings.autoplayRelated })}
          className="flex items-center justify-between gap-2 px-3 py-2.5 mb-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer select-none"
        >
          <span className="flex items-center gap-2 text-xs text-white/80">
            <Radio className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            Авто-радио SoundCloud
          </span>
          <AuraSwitch
            size="sm"
            checked={library.settings.autoplayRelated}
            onChange={(checked) => updateSettings({ autoplayRelated: checked })}
          />
        </div>

        {/* Track list */}
        <div className="flex-1 overflow-y-auto flex flex-col gap-1 pr-0.5">
          {queue.length === 0 ? (
            <div className="m-auto text-center text-xs text-white/40 px-4">
              Очередь пуста. Включите любой трек — и SoundCloud Aura соберёт волну.
            </div>
          ) : (
            <VirtualList
              items={queue}
              estimateRowHeight={54}
              gap={4}
              className="flex flex-col gap-1"
              renderItem={(track, idx) => {
                const isCurrent = idx === queueIndex;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    onClick={() => jumpToQueueIndex(idx)}
                    className={`group flex items-center gap-2.5 p-2 rounded-2xl cursor-pointer transition-all border ${
                      isCurrent
                        ? 'bg-white/[0.12] border-white/20'
                        : 'bg-transparent border-transparent hover:bg-white/[0.06]'
                    }`}
                  >
                    <img
                      src={scThumb(track.artworkSmall || track.artwork, 'tiny')}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="w-9 h-9 rounded-xl object-cover bg-white/10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <FadeText
                        className={`text-xs font-medium ${
                          isCurrent ? 'text-[var(--accent-primary)]' : 'text-white/90'
                        }`}
                      >
                        {track.title}
                      </FadeText>
                      <FadeText className="text-[11px] text-white/50">{track.artist}</FadeText>
                    </div>
                    <span className="font-mono-tech text-[10.5px] text-white/40 group-hover:hidden">
                      {formatDuration(track.duration)}
                    </span>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(idx);
                        }}
                        className="hidden group-hover:flex p-1 rounded-lg hover:bg-rose-500/20 text-white/50 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              }}
            />
          )}
        </div>
      </div>
    </aside>
  );
};
