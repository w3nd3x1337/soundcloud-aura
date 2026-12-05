import React from 'react';
import {
  Compass,
  Disc3,
  Gamepad2,
  Headphones,
  Library,
  ListMusic,
  LogIn,
  Package,
  PlaySquare,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import type { AppRoute } from '../types';
import { FadeText } from './ui/FadeText';

interface SidebarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export const Sidebar: React.FC<SidebarProps> = React.memo(({ route, onNavigate }) => {
  const { scUser, waveActive, rpcStatus, library, loginWithSoundCloud } = usePlayer();
  const design = library.settings.uiLayout || 'glass';

  const items = [
    { id: 'home', label: 'Главная', active: route.view === 'home', icon: <Compass className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'home' }) },
    { id: 'wave', label: 'Моя волна', active: route.view === 'wave', pulse: waveActive, icon: <Sparkles className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'wave' }) },
    { id: 'player', label: 'Плеер', active: route.view === 'player' || route.view === 'track', icon: <PlaySquare className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'player' }) },
    { id: 'search', label: 'Поиск', active: route.view === 'search', icon: <Search className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'search', query: route.view === 'search' ? route.query : '' }) },
    { id: 'library', label: 'Медиатека', active: route.view === 'library' || route.view === 'local-playlist', icon: <Library className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'library', tab: 'likes' }) },
    { id: 'market', label: 'Маркет GIF', active: route.view === 'settings' && route.tab === 'market', icon: <Package className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'settings', tab: 'market' }) },
    { id: 'rpc', label: 'Discord RPC', active: route.view === 'settings' && route.tab === 'rpc', pulse: Boolean(rpcStatus?.connected), icon: <Gamepad2 className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'settings', tab: 'rpc' }) },
    { id: 'audio', label: 'EQ / FX', active: route.view === 'settings' && route.tab === 'audio', pulse: library.settings.eqEnabled || library.settings.reverbAmount > 0, icon: <Headphones className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'settings', tab: 'audio' }) },
    { id: 'settings', label: 'Настройки', active: route.view === 'settings' && route.tab !== 'market' && route.tab !== 'rpc' && route.tab !== 'audio', icon: <Settings className="w-[18px] h-[18px]" />, onClick: () => onNavigate({ view: 'settings', tab: 'layout' }) },
  ];

  const renderAvatar = (size = 'w-9 h-9') =>
    scUser ? (
      <button
        type="button"
        onClick={() => onNavigate({ view: 'artist', id: scUser.id, initialUser: scUser })}
        title={`${scUser.username} · SoundCloud`}
        className={`${size} rounded-full overflow-hidden border-2 border-[var(--accent-primary)] glow-active hover:scale-105 transition-transform cursor-pointer shrink-0`}
      >
        <img src={scUser.avatarSmall || scUser.avatar} alt="" className="w-full h-full object-cover" />
      </button>
    ) : (
      <button
        type="button"
        onClick={() =>
          window.electronAPI?.soundcloudLogin
            ? loginWithSoundCloud()
            : onNavigate({ view: 'settings', tab: 'account' })
        }
        title="Войти в SoundCloud"
        className={`${size} rounded-full glass-pill flex items-center justify-center text-white/80 hover:text-white cursor-pointer shrink-0`}
      >
        <LogIn className="w-4 h-4" />
      </button>
    );

  // DESIGN 2: CYBERDECK — Full-Width Horizontal Top Command Deck (Sharp Angular Neon!)
  if (design === 'cyber') {
    return (
      <nav className="px-3.5 pb-1.5 z-20 shrink-0 select-none">
        <div className="glass-rail ui-radius-md h-[48px] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {items.slice(0, 2).map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={it.onClick}
                className={`h-8 px-3 rounded-[4px] text-[11px] font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                  it.active
                    ? 'accent-btn'
                    : 'bg-black/35 border-white/15 text-white/70 hover:text-white hover:border-[var(--accent-primary)]'
                }`}
              >
                {it.icon}
                <span className="hidden lg:inline">{it.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {items.slice(2, 8).map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={it.onClick}
                title={it.label}
                className={`relative h-8 px-2.5 rounded-[4px] text-[11px] font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                  it.active
                    ? 'accent-btn'
                    : 'bg-black/35 border-white/15 text-white/70 hover:text-white hover:border-[var(--accent-primary)]'
                }`}
              >
                {it.icon}
                <span className="hidden xl:inline">{it.label}</span>
                {it.pulse && !it.active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={items[8].onClick}
              title="Настройки"
              className={`h-8 w-8 rounded-[4px] flex items-center justify-center border cursor-pointer ${
                items[8].active ? 'accent-btn' : 'bg-black/35 border-white/15 text-white/70 hover:text-white'
              }`}
            >
              {items[8].icon}
            </button>
            {renderAvatar('w-8 h-8')}
          </div>
        </div>
      </nav>
    );
  }

  // DESIGN 3: LIQUID PEARL — Floating Bottom Centered Pill Dock (100% Accent-Reactive!)
  if (design === 'apple') {
    return (
      <nav className="px-4 pb-3 pt-1 z-30 shrink-0 flex justify-center select-none">
        <div
          className="glass-dock rounded-full px-3 py-1.5 flex items-center gap-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.42)]"
          style={{ clipPath: 'inset(0 round 999px)' }}
        >
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={it.onClick}
              title={it.label}
              className={`relative h-10 px-3 rounded-full flex items-center gap-2 text-xs font-medium transition-all cursor-pointer ${
                it.active
                  ? 'accent-btn font-bold'
                  : 'text-white/80 hover:text-white hover:bg-white/15'
              }`}
            >
              {it.icon}
              {it.active && <span className="hidden md:inline">{it.label}</span>}
              {it.pulse && !it.active && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--accent-primary)]" />
              )}
            </button>
          ))}
          <div className="w-px h-6 bg-white/20 mx-1" />
          {renderAvatar('w-8 h-8')}
        </div>
      </nav>
    );
  }

  // DESIGN 4: NEO-BRUTAL STREET POSTER — Bold Vertical RIGHT-SIDE Navigation Bar!
  if (design === 'brutal') {
    return (
      <aside className="w-[180px] shrink-0 hidden md:flex flex-col py-2 pr-3 pl-2 z-20 select-none">
        <div className="glass-rail flex-1 p-2.5 flex flex-col justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={it.onClick}
                className={`w-full px-3 py-2 text-left text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer border-2 ${
                  it.active
                    ? 'accent-btn translate-x-[-2px] translate-y-[-2px]'
                    : 'bg-black/45 border-[var(--glass-border)] text-white/85 hover:border-[var(--accent-primary)] hover:bg-white/12'
                }`}
              >
                <span className="shrink-0">{it.icon}</span>
                <FadeText as="span" className="min-w-0 flex-1">{it.label}</FadeText>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t-2 border-[var(--glass-border)] flex items-center gap-2.5 px-1">
            {renderAvatar('w-9 h-9')}
            <div className="min-w-0 flex-1">
              <FadeText className="text-xs font-bold text-white">
                {scUser ? scUser.username : 'Гость SC'}
              </FadeText>
              <div className="text-[10px] text-[var(--accent-primary)]">
                {rpcStatus?.connected ? 'RPC ON' : 'BRUTAL UI'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // DESIGN 5: NOIR VINYL STUDIO — Minimal Floating Split Top Capsules!
  if (design === 'vinyl') {
    return (
      <nav className="px-4 pb-1.5 z-20 shrink-0 flex items-center justify-between gap-2 select-none">
        <div
          className="glass-rail rounded-full px-2 py-1 flex items-center gap-1"
          style={{ clipPath: 'inset(0 round 999px)' }}
        >
          {items.slice(0, 4).map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={it.onClick}
              title={it.label}
              className={`h-8 px-3 rounded-full text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                it.active
                  ? 'accent-btn font-bold'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              {it.icon}
              <span className="hidden lg:inline">{it.label}</span>
            </button>
          ))}
        </div>

        <div
          className="glass-rail rounded-full px-2 py-1 flex items-center gap-1"
          style={{ clipPath: 'inset(0 round 999px)' }}
        >
          {items.slice(4).map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={it.onClick}
              title={it.label}
              className={`relative h-8 w-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                it.active ? 'accent-btn' : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              {it.icon}
              {it.pulse && !it.active && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
              )}
            </button>
          ))}
          <div className="pl-1">{renderAvatar('w-8 h-8')}</div>
        </div>
      </nav>
    );
  }

  // DESIGN 6: AURA STUDIO CLASSIC — Original Beloved Wide Frosted Left Sidebar with Playlists!
  if (design === 'aura') {
    return (
      <aside className="w-[228px] shrink-0 hidden md:flex flex-col py-2 pl-3 pr-1 z-20 select-none">
        <div className="glass-rail ui-radius-lg flex-1 p-3 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-3 min-h-0 flex-1">
            {/* Brand Badge */}
            <div className="flex items-center gap-2.5 px-2 pt-0.5">
              <div className="w-8 h-8 ui-radius-btn accent-btn flex items-center justify-center shrink-0">
                <Disc3 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="font-display text-xs font-bold text-white">AuraCloud</div>
                <div className="text-[10px] text-white/55">SoundCloud Studio</div>
              </div>
            </div>

            {/* Full Labeled Nav */}
            <div className="flex flex-col gap-1">
              {items.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={it.onClick}
                  className={`relative w-full px-3 py-2 ui-radius-btn text-xs font-medium flex items-center gap-2.5 transition-all cursor-pointer border ${
                    it.active
                      ? 'nav-btn-active font-bold'
                      : 'border-transparent text-white/70 hover:text-white hover:bg-white/[0.09]'
                  }`}
                >
                  <span className="shrink-0">{it.icon}</span>
                  <FadeText as="span" className="min-w-0 flex-1 text-left">
                    {it.label}
                  </FadeText>
                  {it.pulse && !it.active && (
                    <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shrink-0" />
                  )}
                </button>
              ))}
            </div>

            {/* Quick Playlists List */}
            {library.playlists.length > 0 && (
              <div className="pt-2 border-t border-white/12 flex flex-col gap-1 min-h-0 flex-1 overflow-y-auto">
                <div className="px-2 pb-0.5 text-[10px] uppercase tracking-wider text-white/45">
                  Плейлисты
                </div>
                {library.playlists.slice(0, 8).map((pl) => {
                  const activePl = route.view === 'local-playlist' && route.id === pl.id;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => onNavigate({ view: 'local-playlist', id: pl.id })}
                      className={`w-full px-2.5 py-1.5 ui-radius-btn text-xs flex items-center gap-2 cursor-pointer transition-all border ${
                        activePl
                          ? 'nav-btn-active font-bold'
                          : 'border-transparent text-white/65 hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      <ListMusic className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <FadeText as="span" className="min-w-0 flex-1 text-left">
                        {pl.name}
                      </FadeText>
                      <span className="text-[10px] text-white/40 shrink-0">{pl.tracks.length}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Account Card */}
          <div className="pt-2.5 border-t border-white/12 flex items-center gap-2.5 px-1">
            {renderAvatar('w-9 h-9')}
            <div className="min-w-0 flex-1 leading-tight">
              <FadeText className="text-xs font-bold text-white">
                {scUser ? scUser.username : 'Войти в SC'}
              </FadeText>
              <div className="text-[10px] text-white/55">
                {scUser ? `${library.likedTracks.length} лайков` : 'Аккаунт SoundCloud'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // DESIGN 1 (Default): GLASS PULSE — Slim Floating Left Vertical Rail with Concentric Harmonized Buttons!
  return (
    <aside className="w-[68px] shrink-0 flex flex-col items-center py-2 pl-3 pr-1 z-20 select-none">
      <div className="glass-rail ui-radius-lg w-[54px] flex-1 py-2.5 px-1.5 flex flex-col items-center justify-between">
        <div className="flex flex-col items-center gap-1.5 w-full">
          {items.slice(0, 2).map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={it.onClick}
              title={it.label}
              className={`relative w-10 h-10 ui-radius-btn flex items-center justify-center transition-all cursor-pointer border ${
                it.active
                  ? 'nav-btn-active'
                  : 'border-transparent text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              {it.icon}
              {it.pulse && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--accent-primary)]" />}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-1.5 w-full">
          {items.slice(2).map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={it.onClick}
              title={it.label}
              className={`relative w-10 h-10 ui-radius-btn flex items-center justify-center transition-all cursor-pointer border ${
                it.active
                  ? 'nav-btn-active'
                  : 'border-transparent text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              {it.icon}
              {it.pulse && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--accent-primary)]" />}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center pt-1">{renderAvatar('w-9 h-9')}</div>
      </div>
    </aside>
  );
});
