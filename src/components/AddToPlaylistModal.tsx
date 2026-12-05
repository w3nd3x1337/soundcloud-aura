import React, { useState } from 'react';
import { Check, ListMusic, Plus, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { FadeText } from './ui/FadeText';

export const AddToPlaylistModal: React.FC = () => {
  const {
    playlistModalTrack,
    setPlaylistModalTrack,
    library,
    createPlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
  } = usePlayer();
  const [name, setName] = useState('');

  if (!playlistModalTrack) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const pl = await createPlaylist(name.trim());
    if (pl) {
      await addTrackToPlaylist(pl.id, playlistModalTrack);
    }
    setName('');
  };

  return (
    <div
      onClick={() => setPlaylistModalTrack(null)}
      className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md glass-panel ui-radius-lg p-5 flex flex-col gap-4 animate-pop-in shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <h3 className="font-display text-base font-semibold text-white">Добавить в плейлист</h3>
            <FadeText as="p" className="text-xs text-white/55 mt-0.5">
              {playlistModalTrack.title}
            </FadeText>
          </div>
          <button
            type="button"
            onClick={() => setPlaylistModalTrack(null)}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Создать новый плейлист..."
            className="flex-1 px-3.5 py-2.5 ui-radius-md bg-white/[0.08] border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent-primary)]"
          />
          <button
            type="submit"
            className="px-4 ui-radius-md accent-btn text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Создать
          </button>
        </form>

        <div className="max-h-64 overflow-y-auto flex flex-col gap-1.5">
          {library.playlists.map((pl) => {
            const hasTrack = pl.tracks.some((t) => t.id === playlistModalTrack.id);
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() =>
                  hasTrack
                    ? removeTrackFromPlaylist(pl.id, playlistModalTrack)
                    : addTrackToPlaylist(pl.id, playlistModalTrack)
                }
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer ${
                  hasTrack
                    ? 'bg-[var(--accent-primary)]/15 border-[var(--accent-primary)]/40 text-white'
                    : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.1] text-white/85'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                  <ListMusic className="w-4 h-4 text-white/55 shrink-0" />
                  <FadeText as="span" className="text-sm min-w-0 flex-1 text-left">
                    {pl.name}
                  </FadeText>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono-tech text-white/45">
                    {pl.tracks.length}
                  </span>
                  {hasTrack && <Check className="w-4 h-4 text-[var(--accent-primary)]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
