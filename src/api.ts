import type {
  AppIconId,
  AppSettings,
  AudioPrivacyStatus,
  CustomEqPreset,
  CustomFont,
  DiscoverData,
  LocalPlaylist,
  LyricsResponse,
  MyWaveResponse,
  OnlineGifItem,
  OnlineWallpaperItem,
  RpcStatus,
  SCComment,
  SCPlaylist,
  SCTrack,
  SCUser,
  SearchResult,
  ThemePreset,
  UserLibrary,
  UserMarketPreset,
  WaveMood,
} from './types';

type CaptchaHandler = (info: { message: string; url: string }) => void;
let captchaHandler: CaptchaHandler | null = null;

export function setCaptchaHandler(fn: CaptchaHandler | null) {
  captchaHandler = fn;
}

const API_BASE =
  typeof window !== 'undefined' && window.location.protocol === 'file:'
    ? 'http://127.0.0.1:3847'
    : '';

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    if (body?.captchaRequired && captchaHandler) {
      captchaHandler({
        message: body.error || 'SoundCloud запросил проверку безопасности (CAPTCHA)',
        url: body.captchaUrl || 'https://soundcloud.com/discover',
      });
    }
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  health: () =>
    fetchJson<{ ok: boolean; connected: boolean; authenticated: boolean; rpc: RpcStatus }>('/api/health'),

  // Discord RPC
  rpcStatus: () => fetchJson<RpcStatus & { icons: Record<string, string> }>('/api/rpc/status'),
  rpcUpdate: (payload: {
    track: SCTrack | null;
    isPlaying: boolean;
    currentTime: number;
    duration: number;
    quality: string;
    fxLabel: string;
  }) =>
    fetchJson<RpcStatus>('/api/rpc/update', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rpcReconnect: () => fetchJson<RpcStatus>('/api/rpc/reconnect', { method: 'POST' }),

  // Auth & SC Social
  authMe: () =>
    fetchJson<{
      authenticated: boolean;
      user: SCUser | null;
      likesCount?: number;
      likedIds?: number[];
      repostedIds?: number[];
      scPlaylists?: SCPlaylist[];
      library?: UserLibrary;
    }>('/api/auth/me'),

  authWithToken: (oauthToken: string, cookieHeader = '') =>
    fetchJson<{
      authenticated: boolean;
      user: SCUser | null;
      likedIds?: number[];
      repostedIds?: number[];
      scPlaylists?: SCPlaylist[];
      library?: UserLibrary;
    }>('/api/auth/token', {
      method: 'POST',
      body: JSON.stringify({ oauthToken, cookieHeader }),
    }),

  authSaveCookies: (cookieHeader: string, oauthToken = '') =>
    fetchJson<{ ok: boolean; hasCookies: boolean }>('/api/auth/cookies', {
      method: 'POST',
      body: JSON.stringify({ cookieHeader, oauthToken }),
    }),

  authLogout: () => fetchJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  myStream: () => fetchJson<{ tracks: SCTrack[] }>('/api/me/stream'),

  toggleRepost: (trackId: number, repost?: boolean, track?: SCTrack) =>
    fetchJson<{ reposted: boolean; syncedSC: boolean; repostedTrackIds: number[]; repostedTracks?: SCTrack[] }>(
      `/api/tracks/${trackId}/repost`,
      { method: 'POST', body: JSON.stringify({ repost, track }) }
    ),

  postComment: (trackId: number, body: string, timestamp: number) =>
    fetchJson<{ comment: SCComment }>(`/api/tracks/${trackId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body, timestamp }),
    }),

  // My Wave
  myWave: (params: { mood?: WaveMood; discoveryOnly?: boolean; excludeIds?: number[] }) =>
    fetchJson<MyWaveResponse>('/api/my-wave', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // Wallpapers, Live GIFs & Theme Market
  uploadWallpaper: (dataUrl: string) =>
    fetchJson<{ ok: boolean; wallpaperFile: string; settings: AppSettings }>('/api/wallpaper', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  applyWallpaperFromUrl: (url: string, extraSettings?: Partial<AppSettings>) =>
    fetchJson<{ ok: boolean; wallpaperFile: string; settings: AppSettings }>(
      '/api/wallpaper/from-url',
      { method: 'POST', body: JSON.stringify({ url, extraSettings }) }
    ),

  deleteWallpaper: () =>
    fetchJson<{ ok: boolean; settings: AppSettings }>('/api/wallpaper', { method: 'DELETE' }),

  marketGifs: (q: string, limit = 24) =>
    fetchJson<{ items: OnlineGifItem[]; query: string }>(
      `/api/market/gifs?q=${encodeURIComponent(q)}&limit=${limit}`
    ),

  marketWallpapers: (params: { q?: string; sorting?: string; categories?: string; page?: number }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.sorting) sp.set('sorting', params.sorting);
    if (params.categories) sp.set('categories', params.categories);
    if (params.page) sp.set('page', String(params.page));
    return fetchJson<{ items: OnlineWallpaperItem[]; page: number; lastPage: number; total: number }>(
      `/api/market/wallpapers?${sp.toString()}`
    );
  },

  publishPreset: (payload: { name: string; author: string; description: string; tag: string }) =>
    fetchJson<{ preset: UserMarketPreset; userPresets: UserMarketPreset[] }>('/api/market/presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  applyUserPreset: (id: string) =>
    fetchJson<{ ok: boolean; settings: AppSettings }>(
      `/api/market/presets/${encodeURIComponent(id)}/apply`,
      { method: 'POST' }
    ),

  deleteUserPreset: (id: string) =>
    fetchJson<{ userPresets: UserMarketPreset[] }>(
      `/api/market/presets/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  toggleMarketReaction: (id: string, kind: 'like' | 'favorite') =>
    fetchJson<{ active: boolean; marketLikes: string[]; marketFavorites: string[] }>(
      '/api/market/react',
      { method: 'POST', body: JSON.stringify({ id, kind }) }
    ),

  // SoundCloud Catalog
  discover: () => fetchJson<DiscoverData>('/api/discover'),
  search: (q: string, type = 'all', limit = 24, offset = 0) =>
    fetchJson<SearchResult>(
      `/api/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&limit=${limit}&offset=${offset}`
    ),
  suggest: (q: string) =>
    fetchJson<{ suggestions: string[] }>(`/api/suggest?q=${encodeURIComponent(q)}`),
  resolve: (url: string) =>
    fetchJson<{ kind: string; data: SCTrack | SCPlaylist | SCUser }>(
      `/api/resolve?url=${encodeURIComponent(url)}`
    ),
  trackDetails: (id: number) =>
    fetchJson<{ track: SCTrack; related: SCTrack[]; comments: SCComment[] }>(`/api/tracks/${id}`),
  relatedTracks: (id: number) =>
    fetchJson<{ tracks: SCTrack[] }>(`/api/tracks/${id}/related`),
  trackStream: (id: number) =>
    fetchJson<{
      type: 'hls' | 'progressive';
      url: string;
      quality: string;
      isPreview: boolean;
      duration: number;
      fullDuration: number;
    }>(`/api/tracks/${id}/stream`),
  waveform: (waveformUrl: string) =>
    fetchJson<{ peaks: number[] }>(`/api/waveform?url=${encodeURIComponent(waveformUrl)}`),
  playlistDetails: (id: string, isSystem = false) =>
    fetchJson<SCPlaylist>(
      isSystem
        ? `/api/system-playlists/${encodeURIComponent(id)}`
        : `/api/playlists/${encodeURIComponent(id)}`
    ),
  userProfile: (id: number) =>
    fetchJson<{ user: SCUser; tracks: SCTrack[]; reposts: SCTrack[]; playlists: SCPlaylist[]; likes: SCTrack[] }>(
      `/api/users/${id}`
    ),

  // Library persistence
  getLibrary: () => fetchJson<UserLibrary>('/api/library'),
  toggleLike: (track: SCTrack) =>
    fetchJson<{ liked: boolean; syncedSC: boolean; scError?: string; likedTracks: SCTrack[] }>('/api/library/like', {
      method: 'POST',
      body: JSON.stringify({ track }),
    }),
  pushHistory: (track: SCTrack) =>
    fetchJson<{ history: SCTrack[] }>('/api/library/history', {
      method: 'POST',
      body: JSON.stringify({ track }),
    }),
  toggleFollow: (artist: SCUser) =>
    fetchJson<{ followed: boolean; syncedSC: boolean; followedArtists: SCUser[] }>(
      '/api/library/follow',
      { method: 'POST', body: JSON.stringify({ artist }) }
    ),
  createPlaylist: (name: string, description = '') =>
    fetchJson<{ playlist: LocalPlaylist; playlists: LocalPlaylist[] }>('/api/library/playlists', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  deletePlaylist: (id: string) =>
    fetchJson<{ playlists: LocalPlaylist[] }>(`/api/library/playlists/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  modifyPlaylistTrack: (playlistId: string, track: SCTrack, action: 'add' | 'remove' = 'add') =>
    fetchJson<{ playlist: LocalPlaylist; playlists: LocalPlaylist[] }>(
      `/api/library/playlists/${encodeURIComponent(playlistId)}/tracks`,
      { method: 'POST', body: JSON.stringify({ track, action }) }
    ),
  updateSettings: (partial: Partial<AppSettings>) =>
    fetchJson<{ settings: AppSettings; rpc?: RpcStatus }>('/api/library/settings', {
      method: 'PATCH',
      body: JSON.stringify(partial),
    }),
  saveEqPreset: (name: string, bands: number[]) =>
    fetchJson<{ preset: CustomEqPreset; customEqPresets: CustomEqPreset[] }>('/api/library/eq-presets', {
      method: 'POST',
      body: JSON.stringify({ name, bands }),
    }),
  deleteEqPreset: (id: string) =>
    fetchJson<{ customEqPresets: CustomEqPreset[] }>(`/api/library/eq-presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  saveThemePreset: (name: string) =>
    fetchJson<{ preset: ThemePreset; themePresets: ThemePreset[] }>('/api/library/theme-presets', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  deleteThemePreset: (id: string) =>
    fetchJson<{ themePresets: ThemePreset[] }>(`/api/library/theme-presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  uploadCustomFont: (fileName: string, dataUrl: string) =>
    fetchJson<{ font: CustomFont; customFonts: CustomFont[] }>('/api/fonts', {
      method: 'POST',
      body: JSON.stringify({ fileName, dataUrl }),
    }),
  deleteCustomFont: (id: string) =>
    fetchJson<{ customFonts: CustomFont[]; settings: AppSettings }>(
      `/api/fonts/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  // Synced Lyrics + Artist Photos + Looping Videos
  trackLyrics: (params: {
    title: string;
    artist: string;
    duration?: number;
    genre?: string;
    artistAvatar?: string;
    q?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params.title) sp.set('title', params.title);
    if (params.artist) sp.set('artist', params.artist);
    if (params.duration) sp.set('duration', String(Math.round(params.duration)));
    if (params.genre) sp.set('genre', params.genre);
    if (params.artistAvatar) sp.set('artistAvatar', params.artistAvatar);
    if (params.q) sp.set('q', params.q);
    return fetchJson<LyricsResponse>(`/api/lyrics?${sp.toString()}`);
  },

  // App Icon & Desktop Shortcut Switcher
  setAppIcon: (iconId: AppIconId) =>
    fetchJson<{ ok: boolean; iconId: AppIconId; icoPath: string; shortcutUpdated: boolean; settings: AppSettings }>(
      '/api/app-icon',
      { method: 'POST', body: JSON.stringify({ iconId }) }
    ),

  uploadCustomAppIcon: (dataUrl: string) =>
    fetchJson<{ ok: boolean; iconId: 'custom'; icoPath: string; shortcutUpdated: boolean; settings: AppSettings }>(
      '/api/app-icon/custom',
      { method: 'POST', body: JSON.stringify({ dataUrl }) }
    ),

  // Audio Capture Privacy (Built-in Native WASAPI Bridge — zero external apps!)
  audioPrivacyStatus: () => fetchJson<AudioPrivacyStatus>('/api/audio/privacy-status'),
  enableAudioIsolation: (preferredTarget = '') =>
    fetchJson<{ ok: boolean; mode?: string; error?: string; status: AudioPrivacyStatus }>(
      '/api/audio/enable-isolation',
      { method: 'POST', body: JSON.stringify({ preferredTarget }) }
    ),
  disableAudioIsolation: () =>
    fetchJson<{ ok: boolean; status: AudioPrivacyStatus }>('/api/audio/disable-isolation', {
      method: 'POST',
    }),
};

export function formatDuration(ms: number): string {
  if (!ms || Number.isNaN(ms) || ms < 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatCount(num: number): string {
  if (!num) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'сегодня';
  if (diffDays === 1) return 'вчера';
  if (diffDays < 30) return `${diffDays} дн. назад`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} мес. назад`;
  return `${Math.floor(diffDays / 365)} г. назад`;
}

const SC_ART_SIZE_RE = /-(?:t500x500|t300x300|t200x200|large|badge|small)\.(jpg|jpeg|png|webp)(\?.*)?$/i;

/**
 * Picks optimal SoundCloud CDN artwork size so small thumbnails never waste 1MB+ RGBA RAM per cover:
 * - 'tiny' -> 100x100 (-large, 40 KB RGBA — >2x Retina sharp for 36-44px rows/avatars)
 * - 'card' -> 200x200 (-t200x200, 160 KB RGBA vs 1 MB t500x500 — 6.25x less RAM for grid cards)
 */
export function scThumb(url: string | undefined | null, tier: 'tiny' | 'card' = 'tiny'): string {
  if (!url) return '';
  if (!url.includes('sndcdn.com')) return url;
  const target = tier === 'tiny' ? 'large' : 't200x200';
  return url.replace(SC_ART_SIZE_RE, `-${target}.$1$2`);
}
