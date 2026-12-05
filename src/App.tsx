import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CursorTrail } from './components/CursorTrail';
import { PlayerDock } from './components/PlayerDock';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { PlayerPage } from './pages/PlayerPage';
import type { AppRoute } from './types';

// Lazy-loaded routes & heavy drawers/modals so V8 heap stays tiny on startup (zero visual change!)
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const WavePage = lazy(() => import('./pages/WavePage').then((m) => ({ default: m.WavePage })));
const MarketView = lazy(() => import('./components/MarketView').then((m) => ({ default: m.MarketView })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const TrackPage = lazy(() => import('./pages/TrackPage').then((m) => ({ default: m.TrackPage })));
const PlaylistPage = lazy(() => import('./pages/PlaylistPage').then((m) => ({ default: m.PlaylistPage })));
const ArtistPage = lazy(() => import('./pages/ArtistPage').then((m) => ({ default: m.ArtistPage })));
const LibraryPage = lazy(() => import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const FullscreenPlayer = lazy(() =>
  import('./components/FullscreenPlayer').then((m) => ({ default: m.FullscreenPlayer }))
);
const LyricsDrawer = lazy(() => import('./components/LyricsDrawer').then((m) => ({ default: m.LyricsDrawer })));
const AddToPlaylistModal = lazy(() =>
  import('./components/AddToPlaylistModal').then((m) => ({ default: m.AddToPlaylistModal }))
);
const DownloadModal = lazy(() => import('./components/DownloadModal').then((m) => ({ default: m.DownloadModal })));
const CaptchaModal = lazy(() => import('./components/CaptchaModal').then((m) => ({ default: m.CaptchaModal })));

const AppShell: React.FC = () => {
  const {
    currentTrack,
    duration,
    volume,
    library,
    togglePlay,
    seekRelative,
    setVolume,
    toggleMute,
    toggleLike,
    lyricsOpen,
    toggleLyricsOpen,
    downloadModalTrack,
    setDownloadModalTrack,
    playlistModalTrack,
    setPlaylistModalTrack,
    captchaChallenge,
    dismissCaptcha,
    toast,
  } = usePlayer();

  const [historyStack, setHistoryStack] = useState<AppRoute[]>([{ view: 'player' }]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const historyIdxRef = useRef(0);
  const historyLenRef = useRef(1);
  historyIdxRef.current = historyIdx;
  historyLenRef.current = historyStack.length;
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const route = historyStack[historyIdx] || { view: 'player' };
  const design = library.settings.uiLayout || 'glass';

  // Keep rounded outer window corners crisp when windowed, and 0px when maximized
  useEffect(() => {
    const unsub = window.electronAPI?.onWindowMaximized?.((isMax) => {
      document.documentElement.setAttribute('data-maximized', isMax ? 'true' : 'false');
    });
    return () => {
      unsub?.();
    };
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const curIdx = historyIdxRef.current;
    setHistoryStack((prev) => {
      const sliced = prev.slice(0, curIdx + 1);
      // Cap navigation history to 40 entries to prevent retaining old Track/Playlist objects in RAM
      const merged = [...sliced, next];
      return merged.length > 40 ? merged.slice(merged.length - 40) : merged;
    });
    setHistoryIdx((prev) => Math.min(39, prev + 1));
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, []);

  const goBack = useCallback(() => {
    const curIdx = historyIdxRef.current;
    if (curIdx > 0) {
      setHistoryIdx(curIdx - 1);
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    }
  }, []);

  const goForward = useCallback(() => {
    const curIdx = historyIdxRef.current;
    if (curIdx < historyLenRef.current - 1) {
      setHistoryIdx(curIdx + 1);
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (fullscreenOpen) setFullscreenOpen(false);
        setDownloadModalTrack(null);
        setPlaylistModalTrack(null);
        dismissCaptcha();
        return;
      }
      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') {
        if (currentTrack) setFullscreenOpen((v) => !v);
      } else if (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') {
        toggleMute();
      } else if (e.key === 'l' || e.key === 'L' || e.key === 'д' || e.key === 'Д') {
        if (currentTrack) toggleLike(currentTrack);
      } else if (e.key === 't' || e.key === 'T' || e.key === 'е' || e.key === 'Е') {
        if (currentTrack) toggleLyricsOpen();
      } else if (e.key === 'ArrowRight' && duration > 0) {
        e.preventDefault();
        seekRelative(5000);
      } else if (e.key === 'ArrowLeft' && duration > 0) {
        e.preventDefault();
        seekRelative(-5000);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setVolume(Math.min(1, volume + 0.08));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolume(Math.max(0, volume - 0.08));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentTrack,
    duration,
    volume,
    fullscreenOpen,
    togglePlay,
    toggleMute,
    toggleLike,
    toggleLyricsOpen,
    setDownloadModalTrack,
    setPlaylistModalTrack,
    dismissCaptcha,
    seekRelative,
    setVolume,
  ]);

  const isPlayerRoute = route.view === 'player';
  const isSettingsRoute = route.view === 'settings';
  const isTopNav = design === 'cyber' || design === 'vinyl';
  const isBottomNav = design === 'apple';
  const isRightNav = design === 'brutal';
  const isLeftNav = design === 'glass' || design === 'aura';

  return (
    <div className="app-window-shell relative h-screen w-screen overflow-hidden flex flex-col">
      <AmbientBackdrop />

      <TopBar
        route={route}
        canGoBack={historyIdx > 0}
        canGoForward={historyIdx < historyStack.length - 1}
        onBack={goBack}
        onForward={goForward}
        onNavigate={navigate}
        searchInputRef={searchInputRef}
      />

      {/* Top Navigation for Cyberdeck & Noir Vinyl */}
      {isTopNav && <Sidebar route={route} onNavigate={navigate} />}

      <div
        className={`relative z-10 flex-1 min-h-0 flex overflow-hidden ${
          isBottomNav ? 'px-3.5 pb-1' : isTopNav ? 'px-3.5 pb-3' : isRightNav ? 'pl-3 pb-3' : 'pr-3 pb-3'
        }`}
      >
        {/* Left Navigation for Glass Pulse & Aura Studio Classic */}
        {isLeftNav && <Sidebar route={route} onNavigate={navigate} />}

        <div
          className={`flex-1 min-w-0 flex flex-col overflow-hidden ${
            isLeftNav ? 'pl-2 py-2' : isRightNav ? 'pr-1 py-2' : 'py-1'
          }`}
        >
          <main
            ref={mainScrollRef}
            className={`glass-frame ui-radius-lg flex-1 min-h-0 ${
              isPlayerRoute || isSettingsRoute ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            {route.view === 'player' && (
              <PlayerPage
                onNavigate={navigate}
                onOpenFullscreen={() => setFullscreenOpen(true)}
              />
            )}
            <Suspense fallback={null}>
              {route.view === 'home' && <HomePage onNavigate={navigate} />}
              {route.view === 'wave' && <WavePage onNavigate={navigate} />}
              {route.view === 'market' && (
                <div className="p-5 md:p-6">
                  <MarketView />
                </div>
              )}
              {route.view === 'search' && (
                <div className="p-5 md:p-7">
                  <SearchPage
                    query={route.query}
                    initialTab={route.tab}
                    onNavigate={navigate}
                  />
                </div>
              )}
              {route.view === 'track' && (
                <TrackPage
                  trackId={route.id}
                  initialTrack={route.initialTrack}
                  onNavigate={navigate}
                />
              )}
              {route.view === 'playlist' && (
                <div className="p-5 md:p-7">
                  <PlaylistPage
                    id={route.id}
                    isSystem={route.isSystem}
                    initialPlaylist={route.initialPlaylist}
                    onNavigate={navigate}
                  />
                </div>
              )}
              {route.view === 'local-playlist' && (
                <div className="p-5 md:p-7">
                  <PlaylistPage id={route.id} isLocal onNavigate={navigate} />
                </div>
              )}
              {route.view === 'artist' && (
                <div className="p-5 md:p-7">
                  <ArtistPage
                    userId={route.id}
                    initialUser={route.initialUser}
                    onNavigate={navigate}
                  />
                </div>
              )}
              {route.view === 'library' && (
                <LibraryPage initialTab={route.tab} onNavigate={navigate} />
              )}
              {route.view === 'settings' && <SettingsPage initialTab={route.tab} />}
            </Suspense>
          </main>

          {!isPlayerRoute && (
            <PlayerDock
              onNavigate={navigate}
              onOpenFullscreen={() => setFullscreenOpen(true)}
            />
          )}
        </div>

        {/* Right-Side Spotify-Style Synced Lyrics & Artist Media Panel */}
        {lyricsOpen && (
          <Suspense fallback={null}>
            <LyricsDrawer />
          </Suspense>
        )}

        {/* Right Vertical Rail for Neo-Brutal Poster */}
        {isRightNav && <Sidebar route={route} onNavigate={navigate} />}
      </div>

      {/* Floating Bottom Liquid Pearl Dock for Apple Design */}
      {isBottomNav && <Sidebar route={route} onNavigate={navigate} />}

      {fullscreenOpen && (
        <Suspense fallback={null}>
          <FullscreenPlayer
            open={fullscreenOpen}
            onClose={() => setFullscreenOpen(false)}
            onNavigate={navigate}
          />
        </Suspense>
      )}

      {playlistModalTrack && (
        <Suspense fallback={null}>
          <AddToPlaylistModal />
        </Suspense>
      )}
      {downloadModalTrack && (
        <Suspense fallback={null}>
          <DownloadModal />
        </Suspense>
      )}
      {captchaChallenge && (
        <Suspense fallback={null}>
          <CaptchaModal />
        </Suspense>
      )}
      <CursorTrail />

      {toast && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full glass-dock text-xs font-medium text-white pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <PlayerProvider>
    <AppShell />
  </PlayerProvider>
);

export default App;
