import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Image as ImageIcon,
  Link2,
  LogIn,
  Minus,
  Search,
  Square,
  X,
} from 'lucide-react';
import { api } from '../api';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute, SCPlaylist, SCTrack, SCUser } from '../types';
import { FadeText } from './ui/FadeText';

interface TopBarProps {
  route: AppRoute;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (route: AppRoute) => void;
  searchInputRef: React.RefObject<HTMLInputElement>;
}

declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      isRustNative?: boolean;
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      openDataDir?: () => void;
      soundcloudLogin?: () => Promise<{ ok: boolean; oauthToken?: string; cookieHeader?: string; cancelled?: boolean }>;
      soundcloudVerify?: (targetUrl?: string) => Promise<{ ok: boolean; cookieHeader?: string; oauthToken?: string; hasDatadome?: boolean }>;
      soundcloudLogout?: () => Promise<{ ok: boolean }>;
      setAppIcon?: (icoPath: string) => Promise<{ ok: boolean }>;
      setContentProtection?: (enabled: boolean) => Promise<{ ok: boolean; enabled?: boolean }>;
      hideToTray?: () => void;
      onWindowMaximized?: (cb: (isMax: boolean) => void) => () => void;
      onMediaKey?: (cb: (action: string) => void) => () => void;
    };
  }
}

const ROUTE_TITLES: Record<AppRoute['view'], string> = {
  player: 'Плеер',
  home: 'Главная',
  wave: 'Моя волна',
  market: 'Маркет',
  search: 'Поиск',
  track: 'Трек',
  playlist: 'Плейлист',
  'local-playlist': 'Мой плейлист',
  artist: 'Артист',
  library: 'Медиатека',
  settings: 'Настройки',
};

export const TopBar: React.FC<TopBarProps> = React.memo(({
  route,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onNavigate,
  searchInputRef,
}) => {
  const { currentTrack, isPlaying, scUser, loginWithSoundCloud, showToast } = usePlayer();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [resolving, setResolving] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isElectron = Boolean(window.electronAPI?.isElectron);

  const isUrl = /soundcloud\.com\//i.test(query.trim());

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2 || isUrl) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .suggest(trimmed)
        .then((res) => setSuggestions(res.suggestions || []))
        .catch(() => setSuggestions([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, isUrl]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const submitSearch = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setSearchOpen(false);

    if (/soundcloud\.com\//i.test(trimmed)) {
      setResolving(true);
      try {
        const resolved = await api.resolve(trimmed);
        if (resolved.kind === 'track') {
          const t = resolved.data as SCTrack;
          onNavigate({ view: 'track', id: t.id, initialTrack: t });
          showToast(`Открыт трек: ${t.title}`);
        } else if (resolved.kind === 'playlist') {
          const p = resolved.data as SCPlaylist;
          onNavigate({ view: 'playlist', id: p.id, isSystem: p.isSystem, initialPlaylist: p });
          showToast(`Открыт плейлист: ${p.title}`);
        } else if (resolved.kind === 'user') {
          const u = resolved.data as SCUser;
          onNavigate({ view: 'artist', id: u.id, initialUser: u });
          showToast(`Открыт артист: ${u.username}`);
        }
      } catch {
        showToast('Не удалось распознать ссылку SoundCloud');
      } finally {
        setResolving(false);
      }
      return;
    }

    onNavigate({ view: 'search', query: trimmed, tab: 'all' });
  };

  return (
    <header className="h-[46px] shrink-0 px-3.5 flex items-center justify-between gap-3 z-30 app-drag select-none">
      {/* Left: Spinning Mini Vinyl Record with Current Track Cover & Alpha-Faded Title! */}
      <div className="flex items-center gap-2 app-no-drag min-w-0 max-w-[260px] lg:max-w-[310px]">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'player' })}
          title={currentTrack ? `${currentTrack.title} — ${currentTrack.artist}` : 'AuraCloud'}
          className="flex items-center gap-2.5 min-w-0 group cursor-pointer pr-1"
        >
          {/* Mini Vinyl Disc */}
          <div
            className={`relative w-7 h-7 rounded-full shrink-0 bg-[#101116] border border-white/25 flex items-center justify-center overflow-hidden glow-active ${
              currentTrack && isPlaying ? 'animate-vinyl' : 'animate-vinyl-paused'
            }`}
            style={{
              backgroundImage:
                'radial-gradient(circle, transparent 42%, rgba(255,255,255,0.08) 46%, transparent 50%, rgba(255,255,255,0.06) 66%, transparent 72%)',
            }}
          >
            {currentTrack?.artworkSmall || currentTrack?.artwork ? (
              <img
                src={currentTrack.artworkSmall || currentTrack.artwork}
                alt=""
                className="w-[18px] h-[18px] rounded-full object-cover border border-black/80"
              />
            ) : (
              <Disc3 className="w-4 h-4 text-[var(--accent-primary)]" />
            )}
            <span className="absolute w-[5px] h-[5px] rounded-full bg-[#090a10] border border-white/40" />
          </div>

          <div className="min-w-0 flex-1 flex flex-col justify-center gap-[1px] text-left">
            {currentTrack ? (
              <>
                <FadeText className="text-[11.5px] font-bold leading-[1.2] text-white/95 group-hover:text-[var(--accent-primary)] transition-colors">
                  {currentTrack.title}
                </FadeText>
                <FadeText className="text-[10px] leading-[1.2] text-white/55">
                  {currentTrack.artist}
                </FadeText>
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-[12px] font-bold text-white/95">AuraCloud</span>
                <span className="text-[10px] text-white/40">v2.5</span>
              </div>
            )}
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            className="w-6 h-6 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/65 disabled:opacity-25 cursor-pointer"
            title="Назад"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward}
            className="w-6 h-6 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/65 disabled:opacity-25 cursor-pointer"
            title="Вперёд"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Compact Search Pill */}
      <div ref={wrapperRef} className="relative flex-1 max-w-[420px] flex justify-center app-no-drag">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch(query);
          }}
          className={`flex items-center gap-2 px-3 h-[30px] rounded-full transition-all duration-200 border ${
            searchOpen || query
              ? 'w-full bg-black/55 backdrop-blur-xl border-white/25'
              : 'w-[240px] hover:w-[320px] bg-black/25 hover:bg-black/40 backdrop-blur-md border-white/14'
          }`}
        >
          {isUrl ? (
            <Link2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
          ) : (
            <Search className="w-3.5 h-3.5 text-white/50 shrink-0" />
          )}
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`• ${ROUTE_TITLES[route.view]}   (Поиск / ссылка)`}
            className="w-full bg-transparent text-[12px] text-white placeholder:text-white/60 focus:outline-none text-center focus:text-left"
          />
          {resolving && (
            <div className="w-3 h-3 rounded-full border-2 border-white/30 border-t-[var(--accent-primary)] animate-spin shrink-0" />
          )}
          {query && !resolving && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSuggestions([]);
              }}
              className="text-white/50 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </form>

        {searchOpen && (suggestions.length > 0 || isUrl) && (
          <div className="absolute left-0 right-0 top-[36px] rounded-2xl glass-dock p-1.5 z-50 flex flex-col gap-0.5">
            {isUrl ? (
              <button
                type="button"
                onClick={() => submitSearch(query)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left text-xs text-white cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <FadeText as="span" className="min-w-0 flex-1">
                  Открыть ссылку SoundCloud: {query}
                </FadeText>
              </button>
            ) : (
              suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setQuery(item);
                    submitSearch(item);
                  }}
                  className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left text-xs text-white/85 hover:text-white cursor-pointer"
                >
                  <Search className="w-3 h-3 text-white/40 shrink-0" />
                  <FadeText as="span" className="min-w-0 flex-1">{item}</FadeText>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right: Market shortcut + Account + Window Controls */}
      <div className="flex items-center justify-end gap-1.5 app-no-drag shrink-0">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'settings', tab: 'market' })}
          title="Маркет GIF и фонов"
          className="h-7 px-2.5 glass-pill text-[11px] text-white/85 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ImageIcon className="w-3 h-3 text-[var(--accent-primary)]" />
          <span className="hidden lg:inline">Маркет</span>
        </button>

        {scUser ? (
          <button
            type="button"
            onClick={() => onNavigate({ view: 'artist', id: scUser.id, initialUser: scUser })}
            className="h-7 pl-1 pr-2.5 glass-pill inline-flex items-center gap-1.5 text-[11px] text-white/90 cursor-pointer max-w-[130px]"
          >
            {scUser.avatarSmall && (
              <img src={scUser.avatarSmall} alt="" className="w-5 h-5 rounded-full object-cover shrink-0" />
            )}
            <FadeText as="span" className="min-w-0 flex-1">{scUser.username}</FadeText>
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              window.electronAPI?.soundcloudLogin
                ? loginWithSoundCloud()
                : onNavigate({ view: 'settings', tab: 'account' })
            }
            className="h-7 px-2.5 glass-pill text-[11px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogIn className="w-3 h-3 text-[var(--accent-primary)]" />
            <span>Войти в SC</span>
          </button>
        )}

        {isElectron && (
          <div className="flex items-center gap-0.5 ml-1 pl-1.5 border-l border-white/15">
            <button
              type="button"
              onClick={() => window.electronAPI?.minimize()}
              className="w-7 h-7 rounded-lg hover:bg-white/12 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
              title="Свернуть"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.electronAPI?.maximize()}
              className="w-7 h-7 rounded-lg hover:bg-white/12 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
              title="Развернуть"
            >
              <Square className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => window.electronAPI?.close()}
              className="w-7 h-7 rounded-lg hover:bg-rose-500/85 flex items-center justify-center text-white/70 hover:text-white cursor-pointer transition-colors"
              title="Закрыть"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
