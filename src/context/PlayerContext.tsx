import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { api, apiUrl, setCaptchaHandler } from '../api';
import { ensureGoogleFontLoaded } from '../fonts';
import type {
  AppIconId,
  AppSettings,
  AudioPrivacyStatus,
  LocalPlaylist,
  LyricsResponse,
  RpcConfig,
  RpcStatus,
  SCComment,
  SCPlaylist,
  SCTrack,
  SCUser,
  UILayoutId,
  UserLibrary,
  WaveMood,
  WaveSeed,
} from '../types';
import { detectImageLuminance, resolveTextTone } from '../utils/adaptiveLuminance';

export type RepeatMode = 'off' | 'all' | 'one';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const EQ_PRESETS: Record<string, { label: string; bands: number[] }> = {
  flat: { label: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { label: 'Bass Boost / Phonk', bands: [8, 7, 5, 2, 0, -1, 0, 2, 3, 2] },
  club: { label: 'Club / Trap', bands: [6, 5, 2, 0, -1, 1, 3, 4, 4, 3] },
  vocal: { label: 'Вокал', bands: [-2, -1, 0, 2, 5, 5, 4, 2, 0, -1] },
  lofi: { label: 'Lo-Fi Warm', bands: [4, 3, 2, 1, 0, -2, -4, -6, -8, -9] },
  crystal: { label: 'Кристальный', bands: [2, 1, 0, -1, 0, 2, 4, 6, 7, 6] },
  electronic: { label: 'Electronic', bands: [5, 4, 1, 0, -2, 2, 1, 3, 5, 6] },
};

// Signature complete visual presets when switching between the 6 UI Designs!
export const DESIGN_DEFAULTS: Record<UILayoutId, Partial<AppSettings>> = {
  glass: {
    uiLayout: 'glass',
    accentColor: '#f472b6',
    borderRadius: 20,
    borderStyle: 'subtle',
    glassOpacity: 24,
    blurIntensity: 66,
    artworkShape: 'rounded',
    fontDisplay: 'unbounded',
    fontUi: 'unbounded',
    letterSpacing: 0,
    uppercaseTitles: false,
    glowEnabled: false,
    textColorMode: 'light',
  },
  cyber: {
    uiLayout: 'cyber',
    accentColor: '#ff2e63',
    borderRadius: 6,
    borderStyle: 'accent',
    glassOpacity: 44,
    blurIntensity: 48,
    artworkShape: 'square',
  },
  apple: {
    uiLayout: 'apple',
    accentColor: '#38bdf8',
    borderRadius: 26,
    borderStyle: 'subtle',
    glassOpacity: 22,
    blurIntensity: 88,
    artworkShape: 'rounded',
  },
  brutal: {
    uiLayout: 'brutal',
    accentColor: '#ffdd00',
    borderRadius: 3,
    borderStyle: 'accent',
    glassOpacity: 52,
    blurIntensity: 24,
    artworkShape: 'square',
  },
  vinyl: {
    uiLayout: 'vinyl',
    accentColor: '#e6b86a',
    borderRadius: 26,
    borderStyle: 'subtle',
    glassOpacity: 28,
    blurIntensity: 74,
    artworkShape: 'vinyl',
  },
  aura: {
    uiLayout: 'aura',
    accentColor: '#ff5500',
    borderRadius: 22,
    borderStyle: 'subtle',
    glassOpacity: 28,
    blurIntensity: 76,
    artworkShape: 'rounded',
  },
};

interface PlayerContextValue {
  currentTrack: SCTrack | null;
  queue: SCTrack[];
  queueIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  duration: number;
  volume: number;
  isMuted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  streamQuality: string;
  isPreview: boolean;
  playbackError: string | null;
  analyser: AnalyserNode | null;

  sleepTimerRemainingSec: number | null;
  setSleepTimer: (minutes: number | null) => void;

  playTrack: (track: SCTrack, trackList?: SCTrack[]) => Promise<void>;
  togglePlay: () => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (ms: number) => void;
  seekRelative: (deltaMs: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  addToQueue: (track: SCTrack) => void;
  playNextInQueue: (track: SCTrack) => void;
  removeFromQueue: (index: number) => void;
  clearUpcomingQueue: () => void;
  jumpToQueueIndex: (index: number) => Promise<void>;
  appendSimilarToQueue: () => Promise<void>;
  loadingSimilar: boolean;

  applyAudioFxPreset: (preset: 'normal' | 'slowed' | 'speedup') => Promise<void>;
  applyDesignSystem: (layout: UILayoutId) => Promise<void>;

  // Discord RPC
  rpcStatus: RpcStatus | null;
  updateRpcConfig: (partial: Partial<RpcConfig>) => Promise<void>;
  reconnectRpc: () => Promise<void>;

  // My Wave
  waveActive: boolean;
  waveMood: WaveMood;
  waveDiscoveryOnly: boolean;
  waveTracks: SCTrack[];
  waveSeeds: WaveSeed[];
  waveBasedOnLikes: boolean;
  waveTotalLikesPool: number;
  waveLoading: boolean;
  setWaveMood: (mood: WaveMood) => void;
  setWaveDiscoveryOnly: (val: boolean) => void;
  refreshMyWave: (opts?: { mood?: WaveMood; discoveryOnly?: boolean; autoPlay?: boolean }) => Promise<void>;
  startMyWave: () => Promise<void>;

  // SoundCloud Account
  scUser: SCUser | null;
  scPlaylists: SCPlaylist[];
  authLoading: boolean;
  loginWithSoundCloud: () => Promise<boolean>;
  loginWithToken: (token: string) => Promise<boolean>;
  logoutSoundCloud: () => Promise<void>;
  syncAccount: () => Promise<void>;

  // Library & Persistence
  library: UserLibrary;
  isLiked: (trackId: number) => boolean;
  toggleLike: (track: SCTrack) => Promise<void>;
  isReposted: (trackId: number) => boolean;
  toggleRepost: (track: SCTrack) => Promise<void>;
  postComment: (trackId: number, body: string, timestampMs: number) => Promise<SCComment | null>;
  isFollowed: (artistId: number) => boolean;
  toggleFollow: (artist: SCUser) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<LocalPlaylist | null>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: SCTrack) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, track: SCTrack) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;

  // Wallpaper & Market
  wallpaperVersion: number;
  uploadWallpaper: (dataUrl: string) => Promise<void>;
  applyWallpaperFromUrl: (url: string, extraSettings?: Partial<AppSettings>) => Promise<void>;
  deleteWallpaper: () => Promise<void>;
  publishPreset: (payload: { name: string; author: string; description: string; tag: string }) => Promise<boolean>;
  applyUserPreset: (id: string) => Promise<void>;
  deleteUserPreset: (id: string) => Promise<void>;
  toggleMarketReaction: (id: string, kind: 'like' | 'favorite') => Promise<void>;

  toast: string | null;
  showToast: (msg: string) => void;
  playlistModalTrack: SCTrack | null;
  setPlaylistModalTrack: (track: SCTrack | null) => void;
  downloadModalTrack: SCTrack | null;
  setDownloadModalTrack: (track: SCTrack | null) => void;
  saveCustomEqPreset: (name: string, bands: number[]) => Promise<boolean>;
  deleteCustomEqPreset: (id: string) => Promise<void>;

  // Theme Presets, Custom Fonts, Adaptive Text Tone & SoundCloud CAPTCHA
  detectedTextTone: 'light' | 'dark';
  effectiveTextTone: 'light' | 'dark';
  saveThemePreset: (name: string) => Promise<boolean>;
  applyThemePreset: (id: string) => Promise<void>;
  deleteThemePreset: (id: string) => Promise<void>;
  uploadCustomFont: (fileName: string, dataUrl: string) => Promise<boolean>;
  deleteCustomFont: (id: string) => Promise<void>;
  captchaChallenge: { message: string; url: string } | null;
  dismissCaptcha: () => void;
  openSoundCloudCaptcha: (targetUrl?: string) => Promise<boolean>;

  // Right-Side Spotify Lyrics Panel & App Icon Switcher
  lyricsOpen: boolean;
  setLyricsOpen: (open: boolean) => void;
  toggleLyricsOpen: () => void;
  lyricsData: LyricsResponse | null;
  lyricsLoading: boolean;
  searchLyricsManually: (query: string) => Promise<void>;
  appIconVersion: number;
  selectAppIcon: (iconId: AppIconId) => Promise<void>;
  uploadCustomAppIcon: (pngDataUrl: string) => Promise<void>;

  // Audio Capture Privacy (Exclude Music from NVIDIA ShadowPlay / OBS)
  audioPrivacy: AudioPrivacyStatus | null;
  audioOutputDevices: { deviceId: string; label: string }[];
  activeAudioSinkLabel: string;
  audioPrivacyLoading: boolean;
  refreshAudioPrivacy: () => Promise<AudioPrivacyStatus | null>;
  toggleAudioCapturePrivacy: (enabled: boolean) => Promise<void>;
  activateAudioIsolationHelper: () => Promise<void>;
  setAudioOutputDevice: (deviceId: string) => Promise<void>;
  setHideWindowFromCapture: (enabled: boolean) => Promise<void>;
}

const DEFAULT_RPC: RpcConfig = {
  enabled: false,
  clientId: '802958833214423081',
  activityType: 2,
  detailsTemplate: '{title}',
  stateTemplate: '{artist} · {fx}',
  largeIcon: 'artwork',
  customLargeIconUrl: '',
  largeTextTemplate: 'AuraCloud · {quality}',
  smallIcon: 'status',
  customSmallIconUrl: '',
  smallTextTemplate: 'SoundCloud Aura',
  showTimestamps: true,
  showWhenPaused: true,
  showWhenIdle: true,
  idleDetails: 'AuraCloud · SoundCloud',
  idleState: 'Выбирает трек...',
  button1Enabled: true,
  button1Label: 'Слушать на SoundCloud',
  button2Enabled: false,
  button2Label: 'Мой SoundCloud',
  button2Url: 'https://soundcloud.com',
};

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'frost',
  uiLayout: 'glass',
  fontDisplay: 'unbounded',
  fontUi: 'unbounded',
  globalFontOverride: true,
  fontScale: 100,
  letterSpacing: 0,
  uppercaseTitles: false,
  accentColor: '#f472b6',
  textColorMode: 'light',
  backgroundMode: 'custom',
  wallpaperFile: 'wallpaper.jpg',
  backgroundBlur: 7,
  backgroundDim: 22,
  backgroundSaturate: 200,
  glassOpacity: 24,
  blurIntensity: 66,
  glowEnabled: false,
  glowIntensity: 100,
  animationsEnabled: true,
  beatReactiveEnabled: true,
  beatReactiveMode: 'pulse',
  beatReactiveIntensity: 55,
  cursorTrail: 'none',
  ambientParticles: 'none',
  clickRipple: false,
  appIcon: 'anime',
  excludeAudioFromCapture: false,
  audioOutputDeviceId: '',
  hideWindowFromCapture: false,
  lyricsVisualMode: 'artwork',
  windowRadius: 16,
  borderRadius: 20,
  borderStyle: 'subtle',
  artworkShape: 'rounded',
  compactMode: false,
  visualizerEnabled: true,
  visualizerStyle: 'bars',
  autoplayRelated: true,
  eqEnabled: false,
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  playbackRate: 1.0,
  preservesPitch: true,
  reverbAmount: 0,
  volume: 0.5,
  isMuted: false,
  repeat: 'off',
  shuffle: false,
  waveMood: 'any',
  waveDiscoveryOnly: true,
  oauthToken: '',
  rpc: DEFAULT_RPC,
};

const QUICK_CFG_KEY = 'auracloud_quick_cfg_v1';

function readQuickCfg(): Partial<{
  volume: number;
  isMuted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  waveMood: WaveMood;
  waveDiscoveryOnly: boolean;
}> {
  try {
    const raw = localStorage.getItem(QUICK_CFG_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

function writeQuickCfg(patch: Record<string, unknown>) {
  try {
    const prev = readQuickCfg();
    localStorage.setItem(QUICK_CFG_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch {}
}

const DEFAULT_LIBRARY: UserLibrary = {
  likedTracks: [],
  repostedTrackIds: [],
  repostedTracks: [],
  savedWave: null,
  playlists: [],
  history: [],
  followedArtists: [],
  userPresets: [],
  themePresets: [],
  customFonts: [],
  customEqPresets: [],
  marketLikes: [],
  marketFavorites: [],
  settings: DEFAULT_SETTINGS,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(34, 229, 104, ${alpha})`;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#06130b';
  const lum = (0.299 * ((num >> 16) & 255) + 0.587 * ((num >> 8) & 255) + 0.114 * (num & 255)) / 255;
  return lum > 0.58 ? '#070a0d' : '#ffffff';
}

function createHallImpulse(ctx: AudioContext, seconds = 2.6, decay = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);
const PlaybackTimeContext = createContext<{ currentTime: number; duration: number }>({
  currentTime: 0,
  duration: 0,
});

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const lastEqNodeRef = useRef<AudioNode | null>(null);
  const convolverRef = useRef<ConvolverNode | null>(null);
  const convolverConnectedRef = useRef(false);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const sourceConnectedRef = useRef(false);
  const playRequestIdRef = useRef(0);

  const [currentTrack, setCurrentTrack] = useState<SCTrack | null>(null);
  const [queue, setQueue] = useState<SCTrack[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const initialQuick = useRef(readQuickCfg()).current;
  const [volume, setVolumeState] = useState(
    typeof initialQuick.volume === 'number' ? Math.min(1, Math.max(0, initialQuick.volume)) : 0.5
  );
  const [isMuted, setIsMuted] = useState(Boolean(initialQuick.isMuted));
  const [repeat, setRepeat] = useState<RepeatMode>(initialQuick.repeat || 'off');
  const [shuffle, setShuffle] = useState(Boolean(initialQuick.shuffle));
  const [streamQuality, setStreamQuality] = useState('HLS AAC');
  const [isPreview, setIsPreview] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [loadingSimilar, setLoadingSimilar] = useState(false);

  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);
  const [rpcStatus, setRpcStatus] = useState<RpcStatus | null>(null);

  const [waveActive, setWaveActive] = useState(false);
  const [waveMood, setWaveMoodState] = useState<WaveMood>(initialQuick.waveMood || 'any');
  const [waveDiscoveryOnly, setWaveDiscoveryOnlyState] = useState(
    initialQuick.waveDiscoveryOnly !== undefined ? Boolean(initialQuick.waveDiscoveryOnly) : true
  );
  const [waveTracks, setWaveTracks] = useState<SCTrack[]>([]);
  const [waveSeeds, setWaveSeeds] = useState<WaveSeed[]>([]);
  const [waveBasedOnLikes, setWaveBasedOnLikes] = useState(false);
  const [waveTotalLikesPool, setWaveTotalLikesPool] = useState(0);
  const [waveLoading, setWaveLoading] = useState(false);

  const [scUser, setScUser] = useState<SCUser | null>(null);
  const [scPlaylists, setScPlaylists] = useState<SCPlaylist[]>([]);
  const [authLoading, setAuthLoading] = useState(false);

  const [library, setLibrary] = useState<UserLibrary>(DEFAULT_LIBRARY);
  const [wallpaperVersion, setWallpaperVersion] = useState(Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<SCTrack | null>(null);
  const [downloadModalTrack, setDownloadModalTrack] = useState<SCTrack | null>(null);
  const [detectedTextTone, setDetectedTextTone] = useState<'light' | 'dark'>('light');
  const [captchaChallenge, setCaptchaChallenge] = useState<{ message: string; url: string } | null>(null);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsData, setLyricsData] = useState<LyricsResponse | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [appIconVersion, setAppIconVersion] = useState(Date.now());
  const [audioPrivacy, setAudioPrivacy] = useState<AudioPrivacyStatus | null>(null);
  const [audioOutputDevices, setAudioOutputDevices] = useState<{ deviceId: string; label: string }[]>([]);
  const [activeAudioSinkLabel, setActiveAudioSinkLabel] = useState('По умолчанию (Windows)');
  const [audioPrivacyLoading, setAudioPrivacyLoading] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const settingsWriteSeqRef = useRef(0);
  const pendingSettingsPatchRef = useRef<Partial<AppSettings>>({});
  const settingsFlushTimerRef = useRef<number | null>(null);
  const updateSettingsRef = useRef<((partial: Partial<AppSettings>) => Promise<void>) | null>(null);

  const queueRef = useRef(queue);
  const queueIndexRef = useRef(queueIndex);
  const repeatRef = useRef(repeat);
  const shuffleRef = useRef(shuffle);
  const currentTrackRef = useRef(currentTrack);
  const settingsRef = useRef(library.settings);
  const waveActiveRef = useRef(waveActive);
  const waveMoodRef = useRef(waveMood);
  const waveDiscoveryRef = useRef(waveDiscoveryOnly);

  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { queueIndexRef.current = queueIndex; }, [queueIndex]);
  useEffect(() => { repeatRef.current = repeat; }, [repeat]);
  useEffect(() => { shuffleRef.current = shuffle; }, [shuffle]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { settingsRef.current = library.settings; }, [library.settings]);
  useEffect(() => { waveActiveRef.current = waveActive; }, [waveActive]);
  useEffect(() => { waveMoodRef.current = waveMood; }, [waveMood]);
  useEffect(() => { waveDiscoveryRef.current = waveDiscoveryOnly; }, [waveDiscoveryOnly]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const syncAccount = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await api.authMe();
      if (res.authenticated && res.user) {
        setScUser(res.user);
        setScPlaylists(res.scPlaylists || []);
        if (res.library) setLibrary(res.library);
      } else {
        setScUser(null);
        setScPlaylists([]);
      }
    } catch {
      setScUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    api
      .getLibrary()
      .then((data) => {
        const mergedSettings = {
          ...DEFAULT_SETTINGS,
          ...(data.settings || {}),
          rpc: { ...DEFAULT_RPC, ...(data.settings?.rpc || {}) },
        };
        setLibrary({
          ...DEFAULT_LIBRARY,
          ...data,
          settings: mergedSettings,
        });

        // Restore persisted audio volume, mute, repeat, shuffle & My Wave config from disk!
        if (typeof mergedSettings.volume === 'number' && Number.isFinite(mergedSettings.volume)) {
          const v = Math.min(1, Math.max(0, mergedSettings.volume));
          setVolumeState(v);
          if (audioRef.current) audioRef.current.volume = v;
        }
        if (typeof mergedSettings.isMuted === 'boolean') {
          setIsMuted(mergedSettings.isMuted);
          if (audioRef.current) audioRef.current.muted = mergedSettings.isMuted;
        }
        if (mergedSettings.repeat === 'off' || mergedSettings.repeat === 'all' || mergedSettings.repeat === 'one') {
          setRepeat(mergedSettings.repeat);
        }
        if (typeof mergedSettings.shuffle === 'boolean') {
          setShuffle(mergedSettings.shuffle);
        }
        if (mergedSettings.waveMood) {
          setWaveMoodState(mergedSettings.waveMood);
        }
        if (typeof mergedSettings.waveDiscoveryOnly === 'boolean') {
          setWaveDiscoveryOnlyState(mergedSettings.waveDiscoveryOnly);
        }
        if (data.savedWave && Array.isArray(data.savedWave.tracks) && data.savedWave.tracks.length > 0) {
          setWaveTracks(data.savedWave.tracks);
          setWaveSeeds(data.savedWave.seeds || []);
          setWaveBasedOnLikes(Boolean(data.savedWave.basedOnLikes));
          setWaveTotalLikesPool(Number(data.savedWave.totalLikesPool || 0));
          if (data.savedWave.mood) setWaveMoodState(data.savedWave.mood);
          if (typeof data.savedWave.discoveryOnly === 'boolean') {
            setWaveDiscoveryOnlyState(data.savedWave.discoveryOnly);
          }
        }
        writeQuickCfg({
          volume: mergedSettings.volume,
          isMuted: mergedSettings.isMuted,
          repeat: mergedSettings.repeat,
          shuffle: mergedSettings.shuffle,
          waveMood: mergedSettings.waveMood,
          waveDiscoveryOnly: mergedSettings.waveDiscoveryOnly,
        });

        if (data.hasSavedSession || data.settings?.oauthToken) syncAccount();
      })
      .catch(() => {});

    api.rpcStatus().then(setRpcStatus).catch(() => {});

    // Listen for SoundCloud CAPTCHA challenges across all API requests
    setCaptchaHandler((info) => {
      setCaptchaChallenge((prev) => prev || info);
    });
    return () => setCaptchaHandler(null);
  }, [syncAccount]);

  // Inject @font-face declarations for all user-uploaded custom fonts
  useEffect(() => {
    const styleId = 'aura-custom-fonts';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    const customFonts = library.customFonts || [];
    if (customFonts.length === 0) {
      styleEl?.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const fmtMap: Record<string, string> = {
      ttf: 'truetype',
      otf: 'opentype',
      woff: 'woff',
      woff2: 'woff2',
    };
    styleEl.textContent = customFonts
      .map(
        (f) =>
          `@font-face { font-family: '${f.family}'; src: url('${apiUrl(
            `/api/fonts/${encodeURIComponent(f.fileName)}`
          )}') format('${fmtMap[f.ext] || 'truetype'}'); font-weight: 100 900; font-style: normal; font-display: swap; }`
      )
      .join('\n');
  }, [library.customFonts]);

  // Automatic Background Brightness Detection -> White or Black text
  useEffect(() => {
    const s = library.settings;
    let cancelled = false;

    const runDetect = async () => {
      if (s.backgroundMode === 'gradient') {
        if (!cancelled) setDetectedTextTone('light');
        return;
      }
      const isCustom = s.backgroundMode === 'custom' && Boolean(s.wallpaperFile);
      const isVid = isCustom && /\.(mp4|webm)$/i.test(s.wallpaperFile || '');
      const src = isCustom
        ? apiUrl(`/api/wallpaper?v=${wallpaperVersion}`)
        : currentTrack?.artwork || '';

      if (!src) {
        if (!cancelled) setDetectedTextTone('light');
        return;
      }
      const lum = await detectImageLuminance(src, isVid);
      if (!cancelled) {
        setDetectedTextTone(resolveTextTone(lum, s.backgroundDim ?? 26));
      }
    };

    runDetect();
    return () => {
      cancelled = true;
    };
  }, [
    library.settings.backgroundMode,
    library.settings.wallpaperFile,
    library.settings.backgroundDim,
    wallpaperVersion,
    currentTrack?.artwork,
  ]);

  const effectiveTextTone: 'light' | 'dark' =
    library.settings.textColorMode === 'light' || library.settings.textColorMode === 'dark'
      ? library.settings.textColorMode
      : detectedTextTone;

  // Apply ALL global design attributes, font override, colors, radius, glass & adaptive tone tokens!
  useEffect(() => {
    const root = document.documentElement;
    const s = library.settings;
    const customFonts = library.customFonts || [];

    root.setAttribute('data-design', s.uiLayout || 'glass');
    root.setAttribute('data-font', s.fontDisplay || 'tektur');
    root.setAttribute('data-ui-font', s.fontUi || 'onest');
    ensureGoogleFontLoaded(s.fontDisplay || 'tektur');
    ensureGoogleFontLoaded(s.fontUi || 'onest');
    ensureGoogleFontLoaded('jetbrains');
    root.setAttribute('data-global-font', s.globalFontOverride !== false ? 'true' : 'false');
    root.setAttribute('data-glow', s.glowEnabled !== false ? 'true' : 'false');
    root.setAttribute('data-animations', s.animationsEnabled !== false ? 'true' : 'false');
    root.setAttribute('data-border', s.borderStyle || 'subtle');
    root.setAttribute('data-text-tone', effectiveTextTone);
    root.style.fontSize = `${Math.min(125, Math.max(85, s.fontScale || 100))}%`;

    // Custom uploaded font CSS variable overrides
    const customDisplay = customFonts.find((f) => f.id === s.fontDisplay);
    if (customDisplay) {
      root.style.setProperty('--font-display', `'${customDisplay.family}', sans-serif`);
    } else {
      root.style.removeProperty('--font-display');
    }

    const customUi = customFonts.find((f) => f.id === s.fontUi);
    if (customUi) {
      root.style.setProperty('--font-sans', `'${customUi.family}', sans-serif`);
    } else {
      root.style.removeProperty('--font-sans');
    }

    const accent = s.accentColor || '#22e568';
    const glowScale = s.glowEnabled === false ? 0 : Math.min(1, Math.max(0.1, (s.glowIntensity ?? 70) / 100));
    root.style.setProperty('--accent-primary', accent);
    root.style.setProperty('--accent-secondary', accent);
    root.style.setProperty('--accent-glow', hexToRgba(accent, 0.52 * glowScale));
    root.style.setProperty('--accent-glow-soft', hexToRgba(accent, 0.24 * glowScale));
    root.style.setProperty('--accent-contrast', getContrastText(accent));
    root.style.setProperty('--orb-1', hexToRgba(accent, 0.25));

    const glassBlurPx = Math.round(((s.blurIntensity ?? 66) / 100) * 32);
    const glassAlpha = Number(Math.min(0.76, Math.max(0.04, (s.glassOpacity ?? 24) / 100)).toFixed(2));
    root.style.setProperty('--glass-blur', `${glassBlurPx}px`);
    root.style.setProperty('--glass-alpha', String(glassAlpha));
    root.style.setProperty('--ui-radius', `${s.borderRadius ?? 20}px`);
    root.style.setProperty('--window-radius', `${s.windowRadius ?? 16}px`);
    root.style.setProperty('--title-tracking', `${((s.letterSpacing ?? 4) / 100).toFixed(2)}em`);
    root.style.setProperty('--title-transform', s.uppercaseTitles !== false ? 'uppercase' : 'none');
  }, [library.settings, library.customFonts, effectiveTextTone]);

  // Sync Discord RPC live whenever track, play state, FX, or RPC config changes
  const getFxLabel = useCallback((s: AppSettings) => {
    if (s.playbackRate < 0.92 && s.reverbAmount > 20) return 'Slowed + Reverb';
    if (s.playbackRate > 1.12) return 'Speed Up';
    if (s.eqEnabled) {
      const customName = library.customEqPresets?.find((p) => p.id === s.eqPreset)?.name;
      return `EQ: ${EQ_PRESETS[s.eqPreset]?.label || customName || 'Custom'}`;
    }
    return 'Original';
  }, [library.customEqPresets]);

  const pushRpcActivity = useCallback(
    (timeOverrideMs?: number) => {
      const s = settingsRef.current;
      if (!s.rpc?.enabled) return;
      api
        .rpcUpdate({
          track: currentTrackRef.current,
          isPlaying: Boolean(audioRef.current && !audioRef.current.paused),
          currentTime:
            typeof timeOverrideMs === 'number'
              ? timeOverrideMs
              : (audioRef.current?.currentTime || 0) * 1000,
          duration:
            Number.isFinite(audioRef.current?.duration) && (audioRef.current?.duration || 0) > 0
              ? (audioRef.current?.duration || 0) * 1000
              : currentTrackRef.current?.duration || 0,
          quality: streamQuality,
          fxLabel: getFxLabel(s),
        })
        .then(setRpcStatus)
        .catch(() => {});
    },
    [streamQuality, getFxLabel]
  );

  useEffect(() => {
    if (!library.settings.rpc?.enabled) return;
    pushRpcActivity();
  }, [
    currentTrack?.id,
    isPlaying,
    duration,
    library.settings.rpc,
    library.settings.playbackRate,
    library.settings.reverbAmount,
    library.settings.eqEnabled,
    pushRpcActivity,
  ]);

  // Poll RPC status every 10s while enabled so connection badge updates live
  useEffect(() => {
    if (!library.settings.rpc?.enabled) return;
    const t = window.setInterval(() => {
      api.rpcStatus().then(setRpcStatus).catch(() => {});
    }, 10000);
    return () => window.clearInterval(t);
  }, [library.settings.rpc?.enabled]);

  // Sync Web Audio EQ, Speed, Pitch, Reverb
  const applyAudioGraphParams = useCallback((s: AppSettings) => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = Math.min(1.5, Math.max(0.6, s.playbackRate ?? 1.0));
      const extended = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      const preserve = s.preservesPitch !== false;
      if ('preservesPitch' in extended) extended.preservesPitch = preserve;
      if ('webkitPreservesPitch' in extended) extended.webkitPreservesPitch = preserve;
    }

    const filters = eqFiltersRef.current;
    if (filters.length === 10) {
      const bands = s.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      filters.forEach((f, idx) => {
        f.gain.value = s.eqEnabled ? bands[idx] || 0 : 0;
      });
    }

    if (dryGainRef.current && wetGainRef.current) {
      const wet = Math.min(1, Math.max(0, (s.reverbAmount || 0) / 100));
      const ctx = audioCtxRef.current;
      const lastEq = lastEqNodeRef.current;
      if (wet > 0 && ctx && lastEq) {
        if (!convolverRef.current) {
          const conv = ctx.createConvolver();
          conv.buffer = createHallImpulse(ctx, 2.7, 2.3);
          convolverRef.current = conv;
        }
        if (!convolverConnectedRef.current && convolverRef.current) {
          try {
            lastEq.connect(convolverRef.current);
            convolverRef.current.connect(wetGainRef.current);
            convolverConnectedRef.current = true;
          } catch {}
        }
      } else if (wet === 0 && convolverConnectedRef.current && convolverRef.current && lastEq) {
        try {
          lastEq.disconnect(convolverRef.current);
          convolverRef.current.disconnect(wetGainRef.current);
          convolverConnectedRef.current = false;
        } catch {}
      }
      wetGainRef.current.gain.value = wet * 0.78;
      dryGainRef.current.gain.value = 1 - wet * 0.35;
    }
  }, []);

  useEffect(() => {
    applyAudioGraphParams(library.settings);
  }, [
    library.settings.eqEnabled,
    library.settings.eqBands,
    library.settings.playbackRate,
    library.settings.preservesPitch,
    library.settings.reverbAmount,
    applyAudioGraphParams,
    library.settings,
  ]);

  // Suspend idle AudioContext after 15s of pause to drop AudioService CPU & RAM (resumed instantly on play)
  useEffect(() => {
    if (isPlaying) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }
    const timer = window.setTimeout(() => {
      if (audioCtxRef.current?.state === 'running') {
        audioCtxRef.current.suspend().catch(() => {});
      }
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [isPlaying]);

  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (!sourceConnectedRef.current && audioCtxRef.current) {
      try {
        const ctx = audioCtxRef.current;
        const source = ctx.createMediaElementSource(audio);
        const filters = EQ_FREQUENCIES.map((freq, idx) => {
          const filter = ctx.createBiquadFilter();
          filter.type = idx === 0 ? 'lowshelf' : idx === 9 ? 'highshelf' : 'peaking';
          filter.frequency.value = freq;
          filter.Q.value = 1.25;
          filter.gain.value = 0;
          return filter;
        });
        let lastNode: AudioNode = source;
        for (const f of filters) {
          lastNode.connect(f);
          lastNode = f;
        }
        eqFiltersRef.current = filters;

        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        dryGain.gain.value = 1;
        wetGain.gain.value = 0;

        const analyserNode = ctx.createAnalyser();
        analyserNode.fftSize = 256;
        analyserNode.smoothingTimeConstant = 0.82;

        lastNode.connect(dryGain);
        dryGain.connect(analyserNode);
        wetGain.connect(analyserNode);
        analyserNode.connect(ctx.destination);

        lastEqNodeRef.current = lastNode;
        dryGainRef.current = dryGain;
        wetGainRef.current = wetGain;
        analyserRef.current = analyserNode;
        sourceConnectedRef.current = true;
        setAnalyser(analyserNode);
        applyAudioGraphParams(settingsRef.current);
        // Apply capture-isolation audio sink immediately after AudioContext creation
        void applyAudioSinkRef.current?.(undefined, true);
      } catch {}
    }
  }, [applyAudioGraphParams]);

  const audioPrivacyRef = useRef<AudioPrivacyStatus | null>(null);
  const audioPrivacySnapRef = useRef<string>('');
  const audioDevicesSnapRef = useRef<string>('');
  const lastAppliedSinkIdRef = useRef<string | null>(null);
  const applyAudioSinkRef = useRef<
    ((overridePrivacy?: AudioPrivacyStatus | null, forceSink?: boolean) => Promise<void>) | null
  >(null);

  const enumerateAudioOutputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outputs = list
        .filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Устройство вывода #${idx + 1}`,
        }));
      const snap = JSON.stringify(outputs);
      if (snap !== audioDevicesSnapRef.current) {
        audioDevicesSnapRef.current = snap;
        setAudioOutputDevices(outputs);
      }
      return outputs;
    } catch {
      return [];
    }
  }, []);

  const applyAudioOutputSink = useCallback(
    async (overridePrivacy?: AudioPrivacyStatus | null, forceSink = false) => {
      const s = settingsRef.current;
      const outputs = await enumerateAudioOutputs();
      const priv = overridePrivacy !== undefined ? overridePrivacy : audioPrivacyRef.current;

      let targetId = '';
      let targetLabel = 'По умолчанию (Windows)';

      if (s.excludeAudioFromCapture) {
        const VIRTUAL_RE = /fxsound|voicemeeter|vb-audio|cable input|steelseries sonar|wave link|elgato|virtual audio/i;
        if (s.audioOutputDeviceId) {
          const picked = outputs.find((o) => o.deviceId === s.audioOutputDeviceId);
          if (picked) {
            targetId = picked.deviceId;
            targetLabel = picked.label;
          }
        }
        if (!targetId) {
          // Auto-match recommended physical headset/speakers from Windows probe
          const rec = (priv?.recommendedPhysicalDevice || '').toLowerCase();
          const matchedRec = rec
            ? outputs.find((o) => o.label.toLowerCase().includes(rec) || rec.includes(o.label.toLowerCase()))
            : undefined;
          const fallbackPhysical =
            matchedRec ||
            outputs.find((o) => !VIRTUAL_RE.test(o.label) && /headset|headphone|earphone|g435|наушник/i.test(o.label)) ||
            outputs.find((o) => !VIRTUAL_RE.test(o.label));
          if (fallbackPhysical) {
            targetId = fallbackPhysical.deviceId;
            targetLabel = fallbackPhysical.label;
          }
        }
      }

      if (forceSink || targetId !== lastAppliedSinkIdRef.current) {
        lastAppliedSinkIdRef.current = targetId;
        const audioEl = audioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
        const ctx = audioCtxRef.current as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null;
        try {
          if (ctx && typeof ctx.setSinkId === 'function') {
            await ctx.setSinkId(targetId);
          }
        } catch {}
        try {
          if (audioEl && typeof audioEl.setSinkId === 'function') {
            await audioEl.setSinkId(targetId);
          }
        } catch {}
      }

      setActiveAudioSinkLabel((prev) => (prev === targetLabel ? prev : targetLabel));
    },
    [enumerateAudioOutputs]
  );

  useEffect(() => {
    applyAudioSinkRef.current = applyAudioOutputSink;
  }, [applyAudioOutputSink]);

  const refreshAudioPrivacy = useCallback(async () => {
    try {
      const status = await api.audioPrivacyStatus();
      audioPrivacyRef.current = status;
      const snap = JSON.stringify(status);
      if (snap !== audioPrivacySnapRef.current) {
        audioPrivacySnapRef.current = snap;
        setAudioPrivacy(status);
      }
      await applyAudioOutputSink(status);
      return status;
    } catch {
      return null;
    }
  }, [applyAudioOutputSink]);

  useEffect(() => {
    void refreshAudioPrivacy();
    let debounceId: number | null = null;
    const onDevChange = () => {
      if (debounceId) window.clearTimeout(debounceId);
      debounceId = window.setTimeout(() => {
        debounceId = null;
        void refreshAudioPrivacy();
      }, 500);
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', onDevChange);
    return () => {
      if (debounceId) window.clearTimeout(debounceId);
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDevChange);
    };
  }, [refreshAudioPrivacy]);

  useEffect(() => {
    void applyAudioOutputSink();
  }, [
    library.settings.excludeAudioFromCapture,
    library.settings.audioOutputDeviceId,
    applyAudioOutputSink,
  ]);

  // NEVER call Electron setContentProtection(true) (WDA_EXCLUDEFROMCAPTURE) because it trips
  // NVIDIA ShadowPlay DRM protection and disables desktop recording! Always keep it false.
  useEffect(() => {
    void window.electronAPI?.setContentProtection?.(false);
  }, []);

  const setSleepTimer = useCallback(
    (minutes: number | null) => {
      if (!minutes || minutes <= 0) {
        setSleepEndAt(null);
        setSleepTimerRemainingSec(null);
        showToast('Таймер сна отключён');
      } else {
        setSleepEndAt(Date.now() + minutes * 60 * 1000);
        setSleepTimerRemainingSec(minutes * 60);
        showToast(`Таймер сна: выключу музыку через ${minutes} мин`);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!sleepEndAt) return;
    const interval = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000));
      setSleepTimerRemainingSec(left);
      if (left <= 0) {
        setSleepEndAt(null);
        setSleepTimerRemainingSec(null);
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
          setIsPlaying(false);
          showToast('Таймер сна завершён');
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sleepEndAt, showToast]);

  const loadAndPlay = useCallback(
    async (track: SCTrack) => {
      const reqId = ++playRequestIdRef.current;
      const audio = audioRef.current;
      if (!audio) return;

      setCurrentTrack(track);
      setPlaybackError(null);
      setCurrentTime(0);
      setDuration(track.duration || track.fullDuration || 0);
      setIsPreview(track.isPreview);

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      audio.pause();
      audio.removeAttribute('src');
      audio.load();

      // Immediately report SoundCloud geo-blocked / unavailable tracks instead of hanging on loading!
      if (track.isBlocked) {
        const msg = track.blockReason
          ? `${track.blockReason} (ограничение SoundCloud)`
          : 'Трек недоступен в вашем регионе (ограничение SoundCloud)';
        setIsLoading(false);
        setIsPlaying(false);
        setPlaybackError(msg);
        showToast(`«${track.title}» — ${track.blockReason || 'недоступно в вашем регионе'}`);
        return;
      }

      setIsLoading(true);

      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.genre ? `SoundCloud · ${track.genre}` : 'AuraCloud',
          artwork: track.artwork
            ? [
                { src: track.artworkSmall || track.artwork, sizes: '200x200', type: 'image/jpeg' },
                { src: track.artwork, sizes: '500x500', type: 'image/jpeg' },
              ]
            : [],
        });
      }

      api.pushHistory(track).then(({ history }) => setLibrary((prev) => ({ ...prev, history }))).catch(() => {});

      try {
        const stream = await api.trackStream(track.id);
        if (reqId !== playRequestIdRef.current) return;

        setStreamQuality(stream.quality || 'HLS AAC');
        setIsPreview(stream.isPreview);
        if (stream.duration) setDuration(stream.duration);

        const fullStreamUrl = apiUrl(stream.url);
        ensureAudioGraph();
        applyAudioGraphParams(settingsRef.current);

        if (stream.type === 'hls') {
          const { default: HlsCtor } = await import('hls.js');
          if (reqId !== playRequestIdRef.current) return;
          if (HlsCtor.isSupported()) {
            const hls = new HlsCtor({
              enableWorker: false,
              lowLatencyMode: false,
              maxBufferLength: 15,
              maxMaxBufferLength: 30,
              backBufferLength: 10,
            });
            hlsRef.current = hls;
            hls.loadSource(fullStreamUrl);
            hls.attachMedia(audio);

            hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
              if (reqId !== playRequestIdRef.current) return;
              applyAudioGraphParams(settingsRef.current);
              audio
                .play()
                .then(() => {
                  setIsPlaying(true);
                  setIsLoading(false);
                })
                .catch((e) => {
                  setIsLoading(false);
                  setPlaybackError(e.message || 'Не удалось начать воспроизведение');
                });
            });

            hls.on(HlsCtor.Events.ERROR, (_ev, data) => {
              if (data.fatal && reqId === playRequestIdRef.current) {
                if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) hls.startLoad();
                else if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
                else {
                  setIsLoading(false);
                  setIsPlaying(false);
                  setPlaybackError('Ошибка аудиопотока HLS');
                }
              }
            });
          } else {
            audio.src = fullStreamUrl;
            applyAudioGraphParams(settingsRef.current);
            await audio.play();
            if (reqId !== playRequestIdRef.current) return;
            setIsPlaying(true);
            setIsLoading(false);
          }
        } else {
          audio.src = fullStreamUrl;
          applyAudioGraphParams(settingsRef.current);
          await audio.play();
          if (reqId !== playRequestIdRef.current) return;
          setIsPlaying(true);
          setIsLoading(false);
        }
      } catch (err) {
        if (reqId !== playRequestIdRef.current) return;
        setIsLoading(false);
        setIsPlaying(false);
        const msg = err instanceof Error ? err.message : 'Ошибка загрузки трека';
        setPlaybackError(msg);
        showToast(msg.includes('регион') ? `«${track.title}» — недоступно в вашем регионе` : msg);
      }
    },
    [ensureAudioGraph, applyAudioGraphParams, showToast]
  );

  const playTrack = useCallback(
    async (track: SCTrack, trackList?: SCTrack[]) => {
      setWaveActive(false);
      if (trackList && trackList.length > 0) {
        const idx = trackList.findIndex((t) => t.id === track.id);
        if (idx >= 0) {
          setQueue(trackList);
          setQueueIndex(idx);
        } else {
          setQueue([track, ...trackList]);
          setQueueIndex(0);
        }
      } else {
        const existingIdx = queueRef.current.findIndex((t) => t.id === track.id);
        if (existingIdx >= 0) {
          setQueueIndex(existingIdx);
        } else {
          const nextQueue = [...queueRef.current];
          const insertAt = queueIndexRef.current >= 0 ? queueIndexRef.current + 1 : 0;
          nextQueue.splice(insertAt, 0, track);
          setQueue(nextQueue);
          setQueueIndex(insertAt);
        }
      }
      await loadAndPlay(track);
    },
    [loadAndPlay]
  );

  const refreshMyWave = useCallback(
    async (opts?: { mood?: WaveMood; discoveryOnly?: boolean; autoPlay?: boolean }) => {
      const targetMood = opts?.mood ?? waveMoodRef.current;
      const targetDiscovery = opts?.discoveryOnly ?? waveDiscoveryRef.current;
      setWaveLoading(true);
      try {
        const data = await api.myWave({
          mood: targetMood,
          discoveryOnly: targetDiscovery,
          excludeIds: currentTrackRef.current ? [currentTrackRef.current.id] : [],
        });
        setWaveTracks(data.tracks || []);
        setWaveSeeds(data.seeds || []);
        setWaveBasedOnLikes(data.basedOnLikes);
        setWaveTotalLikesPool(data.totalLikesPool || 0);

        if (opts?.autoPlay && data.tracks.length > 0) {
          setWaveActive(true);
          setQueue(data.tracks);
          setQueueIndex(0);
          await loadAndPlay(data.tracks[0]);
          showToast(
            data.basedOnLikes
              ? `Моя волна запущена (${data.tracks.length} треков по лайкам)`
              : 'Моя волна запущена'
          );
        }
      } catch {
        showToast('Не удалось собрать Мою волну');
      } finally {
        setWaveLoading(false);
      }
    },
    [loadAndPlay, showToast]
  );

  const startMyWave = useCallback(async () => {
    await refreshMyWave({ autoPlay: true });
  }, [refreshMyWave]);

  const setWaveMood = useCallback(
    (mood: WaveMood) => {
      setWaveMoodState(mood);
      writeQuickCfg({ waveMood: mood });
      void updateSettingsRef.current?.({ waveMood: mood });
      refreshMyWave({ mood, autoPlay: waveActiveRef.current });
    },
    [refreshMyWave]
  );

  const setWaveDiscoveryOnly = useCallback(
    (val: boolean) => {
      setWaveDiscoveryOnlyState(val);
      writeQuickCfg({ waveDiscoveryOnly: val });
      void updateSettingsRef.current?.({ waveDiscoveryOnly: val });
      refreshMyWave({ discoveryOnly: val, autoPlay: waveActiveRef.current });
    },
    [refreshMyWave]
  );

  const appendSimilarToQueue = useCallback(async () => {
    setLoadingSimilar(true);
    try {
      let fresh: SCTrack[] = [];
      const existingIds = new Set(queueRef.current.map((t) => t.id));
      if (currentTrackRef.current) {
        const { tracks } = await api.relatedTracks(currentTrackRef.current.id);
        fresh = tracks.filter((t) => !existingIds.has(t.id) && t.streamable);
      } else {
        const wave = await api.myWave({
          mood: waveMoodRef.current,
          discoveryOnly: waveDiscoveryRef.current,
          excludeIds: [...existingIds],
        });
        fresh = wave.tracks;
      }
      if (fresh.length === 0) {
        showToast('Новых похожих треков пока не найдено');
        return;
      }
      if (!currentTrackRef.current) {
        setQueue(fresh);
        setQueueIndex(0);
        await loadAndPlay(fresh[0]);
      } else {
        setQueue((prev) => [...prev, ...fresh.slice(0, 12)]);
        showToast(`Добавлено ${Math.min(12, fresh.length)} похожих треков`);
      }
    } catch {
      showToast('Не удалось загрузить похожие треки');
    } finally {
      setLoadingSimilar(false);
    }
  }, [loadAndPlay, showToast]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrackRef.current) return;
    ensureAudioGraph();
    if (audio.paused) audio.play().then(() => setIsPlaying(true)).catch(() => {});
    else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [ensureAudioGraph]);

  const nextTrack = useCallback(async () => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;

    if (shuffleRef.current && q.length > 1) {
      let randIdx = idx;
      while (randIdx === idx) randIdx = Math.floor(Math.random() * q.length);
      setQueueIndex(randIdx);
      await loadAndPlay(q[randIdx]);
      return;
    }
    if (idx + 1 < q.length) {
      setQueueIndex(idx + 1);
      await loadAndPlay(q[idx + 1]);
      return;
    }
    if (repeatRef.current === 'all') {
      setQueueIndex(0);
      await loadAndPlay(q[0]);
      return;
    }
    if (waveActiveRef.current) {
      try {
        const more = await api.myWave({
          mood: waveMoodRef.current,
          discoveryOnly: waveDiscoveryRef.current,
          excludeIds: q.map((t) => t.id),
        });
        if (more.tracks.length > 0) {
          setQueue([...q, ...more.tracks]);
          setWaveTracks(more.tracks);
          setQueueIndex(q.length);
          await loadAndPlay(more.tracks[0]);
          return;
        }
      } catch {}
    }
    if (settingsRef.current.autoplayRelated && currentTrackRef.current) {
      try {
        const { tracks } = await api.relatedTracks(currentTrackRef.current.id);
        const existingIds = new Set(q.map((t) => t.id));
        const fresh = tracks.filter((t) => !existingIds.has(t.id) && t.streamable);
        if (fresh.length > 0) {
          setQueue([...q, ...fresh]);
          setQueueIndex(q.length);
          showToast('Радио: добавлены похожие треки');
          await loadAndPlay(fresh[0]);
          return;
        }
      } catch {}
    }
    setIsPlaying(false);
  }, [loadAndPlay, showToast]);

  const prevTrack = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      pushRpcActivity(0);
      return;
    }
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    const prevIdx = idx > 0 ? idx - 1 : repeatRef.current === 'all' ? q.length - 1 : 0;
    setQueueIndex(prevIdx);
    await loadAndPlay(q[prevIdx]);
  }, [loadAndPlay, pushRpcActivity]);

  const seekTo = useCallback(
    (ms: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const sec = Math.max(0, ms / 1000);
      audio.currentTime =
        Number.isFinite(audio.duration) && audio.duration > 0 ? Math.min(sec, audio.duration) : sec;
      setCurrentTime(sec * 1000);
      pushRpcActivity(sec * 1000);
    },
    [pushRpcActivity]
  );

  const seekRelative = useCallback(
    (deltaMs: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const durMs =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0;
      const curMs = (audio.currentTime || 0) * 1000;
      const target = Math.max(0, durMs > 0 ? Math.min(durMs, curMs + deltaMs) : curMs + deltaMs);
      seekTo(target);
    },
    [seekTo]
  );

  const setVolume = useCallback(
    (vol: number) => {
      const v = Number(Math.min(1, Math.max(0, vol)).toFixed(3));
      setVolumeState(v);
      const nextMuted = v > 0 ? false : isMuted;
      if (v > 0 && isMuted) setIsMuted(false);
      if (audioRef.current) {
        audioRef.current.volume = v;
        audioRef.current.muted = false;
      }
      writeQuickCfg({ volume: v, isMuted: nextMuted });
      void updateSettingsRef.current?.({ volume: v, isMuted: nextMuted });
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.muted = next;
      writeQuickCfg({ isMuted: next });
      void updateSettingsRef.current?.({ isMuted: next });
      return next;
    });
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => {
      const next = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      writeQuickCfg({ repeat: next });
      void updateSettingsRef.current?.({ repeat: next });
      return next;
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      writeQuickCfg({ shuffle: next });
      void updateSettingsRef.current?.({ shuffle: next });
      return next;
    });
  }, []);

  const addToQueue = useCallback((track: SCTrack) => {
    setQueue((prev) => [...prev, track]);
    showToast(`В очередь: ${track.title}`);
  }, [showToast]);

  const playNextInQueue = useCallback((track: SCTrack) => {
    setQueue((prev) => {
      const copy = [...prev];
      copy.splice(queueIndexRef.current >= 0 ? queueIndexRef.current + 1 : 0, 0, track);
      return copy;
    });
    showToast(`Следующим: ${track.title}`);
  }, [showToast]);

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== index));
    setQueueIndex((prevIdx) => (index < prevIdx ? prevIdx - 1 : prevIdx));
  }, []);

  const clearUpcomingQueue = useCallback(() => {
    setQueue((prev) => (queueIndexRef.current >= 0 ? prev.slice(0, queueIndexRef.current + 1) : []));
  }, []);

  const jumpToQueueIndex = useCallback(
    async (index: number) => {
      const target = queueRef.current[index];
      if (!target) return;
      setQueueIndex(index);
      await loadAndPlay(target);
    },
    [loadAndPlay]
  );

  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.volume = volume;
    audio.muted = isMuted;
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime * 1000);
    const onDurationChange = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration * 1000);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (repeatRef.current === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        nextTrack();
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('loadedmetadata', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('loadedmetadata', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
      if (hlsRef.current) hlsRef.current.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('nexttrack', () => { nextTrack(); });
      navigator.mediaSession.setActionHandler('previoustrack', () => { prevTrack(); });
    }
    const unsub = window.electronAPI?.onMediaKey?.((action) => {
      if (action === 'play-pause') togglePlay();
      if (action === 'next') nextTrack();
      if (action === 'prev') prevTrack();
    });
    return () => { unsub?.(); };
  }, [togglePlay, nextTrack, prevTrack]);

  // Auth
  const loginWithToken = useCallback(
    async (token: string, cookieHeader = '') => {
      setAuthLoading(true);
      try {
        const res = await api.authWithToken(token, cookieHeader);
        if (res.authenticated && res.user) {
          setScUser(res.user);
          setScPlaylists(res.scPlaylists || []);
          if (res.library) setLibrary(res.library);
          showToast(`Вход выполнен: ${res.user.username}`);
          return true;
        }
        return false;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка входа');
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast]
  );

  const loginWithSoundCloud = useCallback(async () => {
    if (!window.electronAPI?.soundcloudLogin) {
      showToast('Окно входа доступно в десктоп-версии (или введите OAuth-токен)');
      return false;
    }
    setAuthLoading(true);
    try {
      const result = await window.electronAPI.soundcloudLogin();
      if (result.ok && result.oauthToken) {
        return await loginWithToken(result.oauthToken, result.cookieHeader || '');
      }
      return false;
    } catch {
      showToast('Не удалось открыть окно входа');
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, [loginWithToken, showToast]);

  const dismissCaptcha = useCallback(() => setCaptchaChallenge(null), []);

  const openSoundCloudCaptcha = useCallback(
    async (targetUrl?: string) => {
      if (!window.electronAPI?.soundcloudVerify) {
        window.open(targetUrl || 'https://soundcloud.com/discover', '_blank', 'noopener,noreferrer');
        setCaptchaChallenge(null);
        return false;
      }
      try {
        const result = await window.electronAPI.soundcloudVerify(targetUrl);
        if (result?.cookieHeader) {
          await api.authSaveCookies(result.cookieHeader, result.oauthToken || '');
          setCaptchaChallenge(null);
          showToast('Проверка SoundCloud сохранена! Повторите действие.');
          return true;
        }
        setCaptchaChallenge(null);
        return false;
      } catch {
        showToast('Не удалось открыть окно проверки SoundCloud');
        return false;
      }
    },
    [showToast]
  );

  const logoutSoundCloud = useCallback(async () => {
    await api.authLogout().catch(() => {});
    await window.electronAPI?.soundcloudLogout?.().catch(() => {});
    setScUser(null);
    setScPlaylists([]);
    setLibrary((prev) => ({ ...prev, settings: { ...prev.settings, oauthToken: '' } }));
    showToast('Вы вышли из аккаунта SoundCloud');
  }, [showToast]);

  const likedTrackIdSet = useMemo(
    () => new Set(library.likedTracks.map((t) => t.id)),
    [library.likedTracks]
  );

  const repostedTrackIdSet = useMemo(
    () => new Set(library.repostedTrackIds || []),
    [library.repostedTrackIds]
  );

  const followedArtistIdSet = useMemo(
    () => new Set(library.followedArtists.map((a) => a.id)),
    [library.followedArtists]
  );

  const isLiked = useCallback(
    (trackId: number) => Boolean(scUser) && likedTrackIdSet.has(trackId),
    [scUser, likedTrackIdSet]
  );

  const toggleLike = useCallback(
    async (track: SCTrack) => {
      if (!scUser) {
        showToast('Войдите в аккаунт SoundCloud, чтобы ставить лайки');
        return;
      }
      try {
        const res = await api.toggleLike(track);
        setLibrary((prev) => ({ ...prev, likedTracks: res.likedTracks }));
        if (res.scError) {
          showToast(`SoundCloud ответил ошибкой: ${res.scError}`);
        } else {
          showToast(res.liked ? `Лайк в SoundCloud: ${track.title}` : 'Лайк убран из SoundCloud');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Не удалось обновить лайк');
      }
    },
    [scUser, showToast]
  );

  const isReposted = useCallback(
    (trackId: number) => Boolean(scUser) && repostedTrackIdSet.has(trackId),
    [scUser, repostedTrackIdSet]
  );

  const toggleRepost = useCallback(
    async (track: SCTrack) => {
      if (!scUser) {
        showToast('Войдите в аккаунт SoundCloud, чтобы делать репосты');
        return;
      }
      try {
        const res = await api.toggleRepost(track.id, undefined, track);
        setLibrary((prev) => ({
          ...prev,
          repostedTrackIds: res.repostedTrackIds,
          repostedTracks: res.repostedTracks ?? prev.repostedTracks,
        }));
        showToast(res.reposted ? `Репост в SoundCloud: ${track.title}` : 'Репост удалён из SoundCloud');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка репоста');
      }
    },
    [scUser, showToast]
  );

  const postComment = useCallback(
    async (trackId: number, body: string, timestampMs: number) => {
      if (!scUser) {
        showToast('Войдите в SoundCloud, чтобы комментировать');
        return null;
      }
      try {
        const res = await api.postComment(trackId, body, timestampMs);
        showToast('Комментарий опубликован в SoundCloud');
        return res.comment;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Не удалось отправить комментарий');
        return null;
      }
    },
    [scUser, showToast]
  );

  const isFollowed = useCallback(
    (artistId: number) => Boolean(scUser) && followedArtistIdSet.has(artistId),
    [scUser, followedArtistIdSet]
  );

  const toggleFollow = useCallback(
    async (artist: SCUser) => {
      if (!scUser) {
        showToast('Войдите в аккаунт SoundCloud, чтобы подписываться на артистов');
        return;
      }
      try {
        const res = await api.toggleFollow(artist);
        setLibrary((prev) => ({ ...prev, followedArtists: res.followedArtists }));
        showToast(res.followed ? `Подписка: ${artist.username}` : `Отписка: ${artist.username}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Не удалось обновить подписку');
      }
    },
    [scUser, showToast]
  );

  const createPlaylist = useCallback(
    async (name: string, description = '') => {
      try {
        const res = await api.createPlaylist(name, description);
        setLibrary((prev) => ({ ...prev, playlists: res.playlists }));
        showToast(`Плейлист «${name}» создан`);
        return res.playlist;
      } catch {
        showToast('Ошибка создания плейлиста');
        return null;
      }
    },
    [showToast]
  );

  const deletePlaylist = useCallback(
    async (id: string) => {
      try {
        const res = await api.deletePlaylist(id);
        setLibrary((prev) => ({ ...prev, playlists: res.playlists }));
        showToast('Плейлист удалён');
      } catch {}
    },
    [showToast]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: SCTrack) => {
      try {
        const res = await api.modifyPlaylistTrack(playlistId, track, 'add');
        setLibrary((prev) => ({ ...prev, playlists: res.playlists }));
        showToast(`Добавлено в «${res.playlist.name}»`);
      } catch {}
    },
    [showToast]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, track: SCTrack) => {
      try {
        const res = await api.modifyPlaylistTrack(playlistId, track, 'remove');
        setLibrary((prev) => ({ ...prev, playlists: res.playlists }));
        showToast('Трек удалён из плейлиста');
      } catch {}
    },
    [showToast]
  );

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const nextSeq = ++settingsWriteSeqRef.current;

    setLibrary((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...partial,
        rpc: partial.rpc ? { ...prev.settings.rpc, ...partial.rpc } : prev.settings.rpc,
      },
    }));

    // Coalesce rapid slider drags into a single debounced write so stale HTTP responses
    // NEVER snap sliders backwards mid-drag!
    pendingSettingsPatchRef.current = {
      ...pendingSettingsPatchRef.current,
      ...partial,
      ...(partial.rpc
        ? { rpc: { ...(pendingSettingsPatchRef.current.rpc || settingsRef.current.rpc), ...partial.rpc } }
        : {}),
    };

    if (settingsFlushTimerRef.current) {
      window.clearTimeout(settingsFlushTimerRef.current);
    }

    settingsFlushTimerRef.current = window.setTimeout(async () => {
      settingsFlushTimerRef.current = null;
      const patchToSend = pendingSettingsPatchRef.current;
      pendingSettingsPatchRef.current = {};
      const sentSeq = settingsWriteSeqRef.current;
      try {
        const res = await api.updateSettings(patchToSend);
        if (res.rpc) setRpcStatus(res.rpc);
        // Only apply server snapshot if no newer drag/edit happened while request was in flight
        if (settingsWriteSeqRef.current === sentSeq && nextSeq <= sentSeq) {
          setLibrary((prev) => ({ ...prev, settings: res.settings }));
        }
      } catch {}
    }, 110);
  }, []);

  useEffect(() => {
    updateSettingsRef.current = updateSettings;
  }, [updateSettings]);

  const updateRpcConfig = useCallback(
    async (partial: Partial<RpcConfig>) => {
      const merged: RpcConfig = { ...settingsRef.current.rpc, ...partial };
      await updateSettings({ rpc: merged });
      if (merged.enabled) {
        setTimeout(() => pushRpcActivity(), 300);
      }
    },
    [updateSettings, pushRpcActivity]
  );

  const reconnectRpc = useCallback(async () => {
    try {
      const st = await api.rpcReconnect();
      setRpcStatus(st);
      setTimeout(() => pushRpcActivity(), 500);
      showToast(st.connected ? 'Discord RPC подключён!' : st.lastError || 'Переподключение к Discord...');
    } catch {}
  }, [pushRpcActivity, showToast]);

  const applyDesignSystem = useCallback(
    async (layout: UILayoutId) => {
      const preset = DESIGN_DEFAULTS[layout];
      await updateSettings(preset);
      const names: Record<UILayoutId, string> = {
        glass: 'Glass Pulse',
        cyber: 'Cyberdeck Neon',
        apple: 'Liquid Pearl',
        brutal: 'Neo-Brutal Poster',
        vinyl: 'Noir Vinyl Studio',
        aura: 'Aura Studio Classic',
      };
      showToast(`Дизайн переключён: ${names[layout]}`);
    },
    [updateSettings, showToast]
  );

  const applyAudioFxPreset = useCallback(
    async (preset: 'normal' | 'slowed' | 'speedup') => {
      if (preset === 'normal') {
        await updateSettings({ playbackRate: 1.0, preservesPitch: true, reverbAmount: 0 });
        showToast('Аудио: Обычный режим (1.0x)');
      } else if (preset === 'slowed') {
        await updateSettings({ playbackRate: 0.84, preservesPitch: false, reverbAmount: 55 });
        showToast('Включён Slowed + Reverb (0.84x)');
      } else {
        await updateSettings({ playbackRate: 1.22, preservesPitch: false, reverbAmount: 0 });
        showToast('Включён Speed Up / Nightcore (1.22x)');
      }
    },
    [updateSettings, showToast]
  );

  const uploadWallpaper = useCallback(
    async (dataUrl: string) => {
      try {
        const res = await api.uploadWallpaper(dataUrl);
        setLibrary((prev) => ({ ...prev, settings: res.settings }));
        setWallpaperVersion(Date.now());
        showToast('Фон установлен!');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Не удалось загрузить файл');
      }
    },
    [showToast]
  );

  const applyWallpaperFromUrl = useCallback(
    async (url: string, extraSettings?: Partial<AppSettings>) => {
      try {
        const res = await api.applyWallpaperFromUrl(url, extraSettings);
        setLibrary((prev) => ({ ...prev, settings: res.settings }));
        setWallpaperVersion(Date.now());
        showToast('Живой фон применён из Маркета!');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Не удалось скачать фон');
      }
    },
    [showToast]
  );

  const deleteWallpaper = useCallback(async () => {
    try {
      const res = await api.deleteWallpaper();
      setLibrary((prev) => ({ ...prev, settings: res.settings }));
      setWallpaperVersion(Date.now());
      showToast('Фон удалён');
    } catch {}
  }, [showToast]);

  const publishPreset = useCallback(
    async (payload: { name: string; author: string; description: string; tag: string }) => {
      try {
        const res = await api.publishPreset(payload);
        setLibrary((prev) => ({ ...prev, userPresets: res.userPresets }));
        showToast(`Тема «${payload.name}» опубликована!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка публикации');
        return false;
      }
    },
    [showToast]
  );

  const applyUserPreset = useCallback(
    async (id: string) => {
      try {
        const res = await api.applyUserPreset(id);
        setLibrary((prev) => ({ ...prev, settings: res.settings }));
        setWallpaperVersion(Date.now());
        showToast('Тема применена!');
      } catch {}
    },
    [showToast]
  );

  const deleteUserPreset = useCallback(
    async (id: string) => {
      try {
        const res = await api.deleteUserPreset(id);
        setLibrary((prev) => ({ ...prev, userPresets: res.userPresets }));
        showToast('Пресет удалён');
      } catch {}
    },
    [showToast]
  );

  const toggleMarketReaction = useCallback(async (id: string, kind: 'like' | 'favorite') => {
    try {
      const res = await api.toggleMarketReaction(id, kind);
      setLibrary((prev) => ({
        ...prev,
        marketLikes: res.marketLikes,
        marketFavorites: res.marketFavorites,
      }));
    } catch {}
  }, []);

  const saveCustomEqPreset = useCallback(
    async (name: string, bands: number[]) => {
      try {
        const res = await api.saveEqPreset(name, bands);
        setLibrary((prev) => ({ ...prev, customEqPresets: res.customEqPresets }));
        showToast(`EQ пресет «${name}» сохранён!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка сохранения EQ');
        return false;
      }
    },
    [showToast]
  );

  const deleteCustomEqPreset = useCallback(
    async (id: string) => {
      try {
        const res = await api.deleteEqPreset(id);
        setLibrary((prev) => ({ ...prev, customEqPresets: res.customEqPresets }));
        showToast('EQ пресет удалён');
      } catch {}
    },
    [showToast]
  );

  const saveThemePreset = useCallback(
    async (name: string) => {
      try {
        const res = await api.saveThemePreset(name);
        setLibrary((prev) => ({ ...prev, themePresets: res.themePresets }));
        showToast(`Пресет темы «${name}» сохранён!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка сохранения пресета');
        return false;
      }
    },
    [showToast]
  );

  const applyThemePreset = useCallback(
    async (id: string) => {
      const found = (library.themePresets || []).find((p) => p.id === id);
      if (!found) return;
      // STRICTLY apply visual keys only — never touch EQ, Audio FX, speed, reverb, volume, wave, or capture settings!
      const VISUAL_KEYS: (keyof AppSettings)[] = [
        'theme',
        'uiLayout',
        'fontDisplay',
        'fontUi',
        'globalFontOverride',
        'fontScale',
        'letterSpacing',
        'uppercaseTitles',
        'accentColor',
        'textColorMode',
        'backgroundMode',
        'backgroundBlur',
        'backgroundDim',
        'backgroundSaturate',
        'glassOpacity',
        'blurIntensity',
        'glowEnabled',
        'glowIntensity',
        'animationsEnabled',
        'beatReactiveEnabled',
        'beatReactiveMode',
        'beatReactiveIntensity',
        'cursorTrail',
        'ambientParticles',
        'lyricsVisualMode',
        'windowRadius',
        'borderRadius',
        'borderStyle',
        'artworkShape',
        'compactMode',
        'visualizerEnabled',
        'visualizerStyle',
      ];
      const visualPatch: Partial<AppSettings> = {};
      for (const k of VISUAL_KEYS) {
        if (found.settings[k] !== undefined) {
          (visualPatch as Record<string, unknown>)[k] = found.settings[k];
        }
      }
      await updateSettings(visualPatch);
      showToast(`Применён визуал темы: ${found.name}`);
    },
    [library.themePresets, updateSettings, showToast]
  );

  const deleteThemePreset = useCallback(
    async (id: string) => {
      try {
        const res = await api.deleteThemePreset(id);
        setLibrary((prev) => ({ ...prev, themePresets: res.themePresets }));
        showToast('Пресет темы удалён');
      } catch {}
    },
    [showToast]
  );

  const uploadCustomFont = useCallback(
    async (fileName: string, dataUrl: string) => {
      try {
        const res = await api.uploadCustomFont(fileName, dataUrl);
        setLibrary((prev) => ({ ...prev, customFonts: res.customFonts }));
        await updateSettings({ fontDisplay: res.font.id, fontUi: res.font.id });
        showToast(`Шрифт «${res.font.name}» загружен и применён!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка загрузки шрифта');
        return false;
      }
    },
    [updateSettings, showToast]
  );

  const deleteCustomFont = useCallback(
    async (id: string) => {
      try {
        const res = await api.deleteCustomFont(id);
        setLibrary((prev) => ({
          ...prev,
          customFonts: res.customFonts,
          settings: res.settings,
        }));
        showToast('Кастомный шрифт удалён');
      } catch {}
    },
    [showToast]
  );

  // Auto-fetch synced lyrics + artist photos + canvas videos when track changes
  useEffect(() => {
    if (!currentTrack) {
      setLyricsData(null);
      setLyricsLoading(false);
      return;
    }
    let cancelled = false;
    setLyricsLoading(true);
    api
      .trackLyrics({
        title: currentTrack.title,
        artist: currentTrack.artist,
        duration: currentTrack.duration,
        genre: currentTrack.genre,
        artistAvatar: currentTrack.artistAvatar,
      })
      .then((res) => {
        if (!cancelled) setLyricsData(res);
      })
      .catch(() => {
        if (!cancelled) setLyricsData(null);
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id]);

  const toggleLyricsOpen = useCallback(() => setLyricsOpen((v) => !v), []);

  const searchLyricsManually = useCallback(
    async (query: string) => {
      if (!currentTrack || !query.trim()) return;
      setLyricsLoading(true);
      try {
        const res = await api.trackLyrics({
          title: currentTrack.title,
          artist: currentTrack.artist,
          duration: currentTrack.duration,
          genre: currentTrack.genre,
          artistAvatar: currentTrack.artistAvatar,
          q: query.trim(),
        });
        setLyricsData(res);
        showToast(res.found ? 'Текст найден!' : 'Текст по этому запросу не найден');
      } catch {
        showToast('Ошибка поиска текста');
      } finally {
        setLyricsLoading(false);
      }
    },
    [currentTrack, showToast]
  );

  const selectAppIcon = useCallback(
    async (iconId: AppIconId) => {
      try {
        const res = await api.setAppIcon(iconId);
        setLibrary((prev) => ({ ...prev, settings: res.settings }));
        if (res.icoPath) {
          await window.electronAPI?.setAppIcon?.(res.icoPath);
        }
        setAppIconVersion(Date.now());
        showToast(
          res.shortcutUpdated
            ? 'Ярлык приложения и окна обновлён!'
            : 'Иконка окна обновлена!'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка смены ярлыка');
      }
    },
    [showToast]
  );

  const uploadCustomAppIcon = useCallback(
    async (pngDataUrl: string) => {
      try {
        const res = await api.uploadCustomAppIcon(pngDataUrl);
        setLibrary((prev) => ({ ...prev, settings: res.settings }));
        if (res.icoPath) {
          await window.electronAPI?.setAppIcon?.(res.icoPath);
        }
        setAppIconVersion(Date.now());
        showToast(
          res.shortcutUpdated
            ? 'Своя картинка установлена на ярлык и окно!'
            : 'Своя иконка окна установлена!'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ошибка загрузки иконки');
      }
    },
    [showToast]
  );

  const toggleAudioCapturePrivacy = useCallback(
    async (enabled: boolean) => {
      setAudioPrivacyLoading(true);
      try {
        await updateSettings({ excludeAudioFromCapture: enabled });
        if (enabled) {
          const res = await api.enableAudioIsolation().catch(() => null);
          const st = res?.status || (await api.audioPrivacyStatus().catch(() => null));
          if (st) {
            audioPrivacyRef.current = st;
            audioPrivacySnapRef.current = JSON.stringify(st);
            setAudioPrivacy(st);
          }
          await applyAudioOutputSink(st, true);
          if (st?.isolationActive) {
            showToast(
              `Встроенный канал создан! Запись слышит только игры, музыка идёт напрямую в ${
                st.recommendedPhysicalDevice || 'наушники'
              }`
            );
          } else {
            showToast(res?.error || 'Не удалось поднять встроенный аудиоканал — выберите устройство вывода вручную');
          }
        } else {
          const res = await api.disableAudioIsolation().catch(() => null);
          if (res?.status) {
            audioPrivacyRef.current = res.status;
            audioPrivacySnapRef.current = JSON.stringify(res.status);
            setAudioPrivacy(res.status);
          }
          await applyAudioOutputSink(res?.status || null, true);
          showToast('Изоляция выключена — звук и устройство Windows восстановлены');
        }
      } finally {
        setAudioPrivacyLoading(false);
      }
    },
    [updateSettings, applyAudioOutputSink, showToast]
  );

  const activateAudioIsolationHelper = useCallback(async () => {
    setAudioPrivacyLoading(true);
    try {
      const res = await api.enableAudioIsolation();
      if (res.status) {
        audioPrivacyRef.current = res.status;
        audioPrivacySnapRef.current = JSON.stringify(res.status);
        setAudioPrivacy(res.status);
      }
      await updateSettings({ excludeAudioFromCapture: true });
      await applyAudioOutputSink(res.status, true);
      if (res.ok && res.status?.isolationActive) {
        showToast(
          `Встроенный канал активен! Музыка играет в ${res.status.recommendedPhysicalDevice || 'наушники'}, на видео тишина`
        );
      } else {
        showToast(res.error || 'Не удалось создать встроенный аудиоканал');
      }
    } catch {
      showToast('Не удалось запустить встроенный аудиомост');
    } finally {
      setAudioPrivacyLoading(false);
    }
  }, [updateSettings, applyAudioOutputSink, showToast]);

  const setAudioOutputDevice = useCallback(
    async (deviceId: string) => {
      await updateSettings({ audioOutputDeviceId: deviceId });
      setTimeout(() => void applyAudioOutputSink(), 60);
      showToast(deviceId ? 'Устройство вывода обновлено' : 'Авто-выбор физического устройства');
    },
    [updateSettings, applyAudioOutputSink, showToast]
  );

  const setHideWindowFromCapture = useCallback(
    async (enabled: boolean) => {
      await updateSettings({ hideWindowFromCapture: enabled });
      // Safe mode: NEVER enables WDA_EXCLUDEFROMCAPTURE (which breaks NVIDIA ShadowPlay desktop capture!)
      await window.electronAPI?.setContentProtection?.(enabled);
      showToast(
        enabled
          ? 'Скрыт из панели задач (NVIDIA ShadowPlay не блокируется · Alt+H скрыть окно в трей)'
          : 'Окно снова отображается в панели задач'
      );
    },
    [updateSettings, showToast]
  );

  const playerContextValue = useMemo<PlayerContextValue>(
    () => ({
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
      playbackError,
      analyser,
      sleepTimerRemainingSec,
      setSleepTimer,
      playTrack,
      togglePlay,
      nextTrack,
      prevTrack,
      seekTo,
      seekRelative,
      setVolume,
      toggleMute,
      cycleRepeat,
      toggleShuffle,
      addToQueue,
      playNextInQueue,
      removeFromQueue,
      clearUpcomingQueue,
      jumpToQueueIndex,
      appendSimilarToQueue,
      loadingSimilar,
      applyAudioFxPreset,
      applyDesignSystem,
      rpcStatus,
      updateRpcConfig,
      reconnectRpc,
      waveActive,
      waveMood,
      waveDiscoveryOnly,
      waveTracks,
      waveSeeds,
      waveBasedOnLikes,
      waveTotalLikesPool,
      waveLoading,
      setWaveMood,
      setWaveDiscoveryOnly,
      refreshMyWave,
      startMyWave,
      scUser,
      scPlaylists,
      authLoading,
      loginWithSoundCloud,
      loginWithToken,
      logoutSoundCloud,
      syncAccount,
      library,
      isLiked,
      toggleLike,
      isReposted,
      toggleRepost,
      postComment,
      isFollowed,
      toggleFollow,
      createPlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      updateSettings,
      wallpaperVersion,
      uploadWallpaper,
      applyWallpaperFromUrl,
      deleteWallpaper,
      publishPreset,
      applyUserPreset,
      deleteUserPreset,
      toggleMarketReaction,
      toast,
      showToast,
      playlistModalTrack,
      setPlaylistModalTrack,
      downloadModalTrack,
      setDownloadModalTrack,
      saveCustomEqPreset,
      deleteCustomEqPreset,
      detectedTextTone,
      effectiveTextTone,
      saveThemePreset,
      applyThemePreset,
      deleteThemePreset,
      uploadCustomFont,
      deleteCustomFont,
      captchaChallenge,
      dismissCaptcha,
      openSoundCloudCaptcha,
      lyricsOpen,
      setLyricsOpen,
      toggleLyricsOpen,
      lyricsData,
      lyricsLoading,
      searchLyricsManually,
      appIconVersion,
      selectAppIcon,
      uploadCustomAppIcon,
      audioPrivacy,
      audioOutputDevices,
      activeAudioSinkLabel,
      audioPrivacyLoading,
      refreshAudioPrivacy,
      toggleAudioCapturePrivacy,
      activateAudioIsolationHelper,
      setAudioOutputDevice,
      setHideWindowFromCapture,
    }),
    [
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
      playbackError,
      analyser,
      sleepTimerRemainingSec,
      setSleepTimer,
      playTrack,
      togglePlay,
      nextTrack,
      prevTrack,
      seekTo,
      seekRelative,
      setVolume,
      toggleMute,
      cycleRepeat,
      toggleShuffle,
      addToQueue,
      playNextInQueue,
      removeFromQueue,
      clearUpcomingQueue,
      jumpToQueueIndex,
      appendSimilarToQueue,
      loadingSimilar,
      applyAudioFxPreset,
      applyDesignSystem,
      rpcStatus,
      updateRpcConfig,
      reconnectRpc,
      waveActive,
      waveMood,
      waveDiscoveryOnly,
      waveTracks,
      waveSeeds,
      waveBasedOnLikes,
      waveTotalLikesPool,
      waveLoading,
      setWaveMood,
      setWaveDiscoveryOnly,
      refreshMyWave,
      startMyWave,
      scUser,
      scPlaylists,
      authLoading,
      loginWithSoundCloud,
      loginWithToken,
      logoutSoundCloud,
      syncAccount,
      library,
      isLiked,
      toggleLike,
      isReposted,
      toggleRepost,
      postComment,
      isFollowed,
      toggleFollow,
      createPlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      updateSettings,
      wallpaperVersion,
      uploadWallpaper,
      applyWallpaperFromUrl,
      deleteWallpaper,
      publishPreset,
      applyUserPreset,
      deleteUserPreset,
      toggleMarketReaction,
      toast,
      showToast,
      playlistModalTrack,
      downloadModalTrack,
      saveCustomEqPreset,
      deleteCustomEqPreset,
      detectedTextTone,
      effectiveTextTone,
      saveThemePreset,
      applyThemePreset,
      deleteThemePreset,
      uploadCustomFont,
      deleteCustomFont,
      captchaChallenge,
      dismissCaptcha,
      openSoundCloudCaptcha,
      lyricsOpen,
      toggleLyricsOpen,
      lyricsData,
      lyricsLoading,
      searchLyricsManually,
      appIconVersion,
      selectAppIcon,
      uploadCustomAppIcon,
      audioPrivacy,
      audioOutputDevices,
      activeAudioSinkLabel,
      audioPrivacyLoading,
      refreshAudioPrivacy,
      toggleAudioCapturePrivacy,
      activateAudioIsolationHelper,
      setAudioOutputDevice,
      setHideWindowFromCapture,
    ]
  );

  const timeContextValue = useMemo(
    () => ({ currentTime, duration }),
    [currentTime, duration]
  );

  return (
    <PlayerContext.Provider value={playerContextValue}>
      <PlaybackTimeContext.Provider value={timeContextValue}>
        {children}
      </PlaybackTimeContext.Provider>
    </PlayerContext.Provider>
  );
};

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}

export function usePlaybackTime() {
  return useContext(PlaybackTimeContext);
}
