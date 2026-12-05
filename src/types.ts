export interface Transcoding {
  url: string;
  preset: string;
  protocol: string;
  mimeType: string;
  quality: string;
  snipped: boolean;
}

export interface SCTrack {
  id: number;
  kind: 'track';
  title: string;
  artist: string;
  artistId: number;
  artistAvatar: string;
  artistVerified: boolean;
  artistPermalink: string;
  artwork: string;
  artworkSmall: string;
  duration: number;
  fullDuration: number;
  playbackCount: number;
  likesCount: number;
  repostsCount: number;
  commentCount: number;
  genre: string;
  tagList: string;
  description: string;
  createdAt: string;
  permalinkUrl: string;
  waveformUrl: string;
  trackAuthorization: string;
  transcodings: Transcoding[];
  policy?: string;
  access?: string;
  isBlocked?: boolean;
  blockReason?: string;
  isPreview: boolean;
  streamable: boolean;
}

export interface SCUser {
  id: number;
  kind: 'user';
  username: string;
  fullName: string;
  avatar: string;
  avatarSmall: string;
  banner: string;
  city: string;
  country: string;
  description: string;
  followersCount: number;
  followingsCount: number;
  trackCount: number;
  likesCount: number;
  verified: boolean;
  permalinkUrl: string;
}

export interface SCPlaylist {
  id: string;
  urn: string;
  kind: 'playlist' | 'system-playlist' | 'album';
  isSystem: boolean;
  isAlbum: boolean;
  title: string;
  description: string;
  artwork: string;
  artworkSmall: string;
  trackCount: number;
  likesCount: number;
  permalinkUrl: string;
  user: SCUser | null;
  tracks: SCTrack[];
}

export interface SCComment {
  id: number;
  body: string;
  timestamp: number | null;
  createdAt: string;
  user: {
    id: number;
    username: string;
    avatar: string;
  };
}

export interface DiscoverSection {
  id: string;
  title: string;
  description: string;
  items: (SCPlaylist | SCTrack)[];
}

export interface DiscoverData {
  featuredTracks: SCTrack[];
  trendingGenres: SCPlaylist[];
  sections: DiscoverSection[];
}

export interface SearchResult {
  query: string;
  type: string;
  totalResults: number;
  tracks: SCTrack[];
  playlists: SCPlaylist[];
  users: SCUser[];
  hasMore: boolean;
}

export interface LocalPlaylist {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  tracks: SCTrack[];
}

export interface CustomEqPreset {
  id: string;
  name: string;
  bands: number[];
  createdAt: string;
}

export interface CustomFont {
  id: string;
  name: string;
  family: string;
  fileName: string;
  ext: string;
  createdAt: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  createdAt: string;
  settings: Partial<AppSettings>;
}

export type ThemeId = 'obsidian' | 'aurora' | 'sunset' | 'frost';
export type UILayoutId = 'glass' | 'cyber' | 'apple' | 'brutal' | 'vinyl' | 'aura';
export type BuiltinFontId =
  | 'minecraft'
  | 'tektur'
  | 'unbounded'
  | 'pixelify'
  | 'press-start'
  | 'dela'
  | 'rubik-glitch'
  | 'rubik-dirt'
  | 'russo'
  | 'stalinist'
  | 'exo2'
  | 'jura'
  | 'golos'
  | 'onest'
  | 'manrope'
  | 'geologica'
  | 'shantell'
  | 'philosopher'
  | 'cormorant'
  | 'jetbrains';

export type FontDisplayId = BuiltinFontId | (string & {});
export type FontUiId = FontDisplayId;
export type TextColorMode = 'auto' | 'light' | 'dark';
export type BeatReactiveMode = 'pulse' | 'shake' | 'flash' | 'combo';
export type CursorTrailMode = 'none' | 'ribbon' | 'sparkles' | 'bubbles' | 'pixels' | 'rings';
export type AmbientParticlesMode = 'none' | 'dust' | 'snow' | 'stars' | 'rain';
export type LyricsVisualMode = 'glass' | 'artwork' | 'artist' | 'video';
export type AppIconId =
  | 'anime'
  | 'sc-orange'
  | 'sc-pink'
  | 'sc-black'
  | 'sc-white'
  | 'sc-purple'
  | 'sc-cyan'
  | 'sc-green'
  | 'sc-red'
  | 'custom';

export interface AudioPrivacyStatus {
  defaultDevice: string;
  bridgeRunning: boolean;
  isolationActive: boolean;
  virtualMixerActive: boolean;
  virtualMixerName: string;
  canBuildBridge: boolean;
  carrierDevice: string;
  recommendedPhysicalDevice: string;
  playbackEndpoints: string[];
}

export interface LyricsLine {
  timeMs: number;
  text: string;
}

export interface LyricsVideoLoop {
  id: string;
  title: string;
  mp4: string;
  gif: string;
}

export interface LyricsResponse {
  found: boolean;
  synced: boolean;
  source: string;
  matchedTitle: string;
  matchedArtist: string;
  syncedLines: LyricsLine[];
  plainLines: string[];
  artistPhotos: string[];
  videos: LyricsVideoLoop[];
}

export type BackgroundMode = 'custom' | 'artwork' | 'gradient';
export type BorderStyleId = 'subtle' | 'accent' | 'none';
export type ArtworkShapeId = 'rounded' | 'square' | 'vinyl';
export type VisualizerStyleId = 'bars' | 'wave' | 'mirror' | 'dots' | 'off';
export type WaveMood = 'any' | 'energetic' | 'chill' | 'underground' | 'popular';

export interface RpcConfig {
  enabled: boolean;
  clientId: string;
  activityType: 0 | 2 | 3;
  detailsTemplate: string;
  stateTemplate: string;
  largeIcon: string;
  customLargeIconUrl: string;
  largeTextTemplate: string;
  smallIcon: string;
  customSmallIconUrl: string;
  smallTextTemplate: string;
  showTimestamps: boolean;
  showWhenPaused: boolean;
  showWhenIdle: boolean;
  idleDetails: string;
  idleState: string;
  button1Enabled: boolean;
  button1Label: string;
  button2Enabled: boolean;
  button2Label: string;
  button2Url: string;
}

export interface RpcStatus {
  enabled: boolean;
  connected: boolean;
  clientId: string;
  discordUser: {
    id: string;
    username: string;
    tag: string;
    avatar: string;
  } | null;
  lastError: string;
}

export interface WaveSeed {
  id: number;
  title: string;
  artist: string;
  artwork: string;
}

export interface MyWaveResponse {
  tracks: SCTrack[];
  seeds: WaveSeed[];
  basedOnLikes: boolean;
  totalLikesPool: number;
}

export interface AppSettings {
  theme: ThemeId;
  uiLayout: UILayoutId;
  fontDisplay: FontDisplayId;
  fontUi: FontUiId;
  globalFontOverride: boolean;
  fontScale: number;
  letterSpacing: number;
  uppercaseTitles: boolean;
  accentColor: string;
  textColorMode: TextColorMode;
  backgroundMode: BackgroundMode;
  wallpaperFile: string;
  backgroundBlur: number;
  backgroundDim: number;
  backgroundSaturate: number;
  glassOpacity: number;
  blurIntensity: number;
  glowEnabled: boolean;
  glowIntensity: number;
  animationsEnabled: boolean;
  beatReactiveEnabled: boolean;
  beatReactiveMode: BeatReactiveMode;
  beatReactiveIntensity: number;
  cursorTrail: CursorTrailMode;
  ambientParticles: AmbientParticlesMode;
  clickRipple: boolean;
  appIcon: AppIconId;
  excludeAudioFromCapture: boolean;
  audioOutputDeviceId: string;
  hideWindowFromCapture: boolean;
  lyricsVisualMode: LyricsVisualMode;
  windowRadius: number;
  borderRadius: number;
  borderStyle: BorderStyleId;
  artworkShape: ArtworkShapeId;
  compactMode: boolean;
  visualizerEnabled: boolean;
  visualizerStyle: VisualizerStyleId;
  autoplayRelated: boolean;
  eqEnabled: boolean;
  eqPreset: string;
  eqBands: number[];
  playbackRate: number;
  preservesPitch: boolean;
  reverbAmount: number;
  volume?: number;
  isMuted?: boolean;
  repeat?: 'off' | 'all' | 'one';
  shuffle?: boolean;
  waveMood?: WaveMood;
  waveDiscoveryOnly?: boolean;
  oauthToken: string;
  rpc: RpcConfig;
}

export interface SavedWaveState {
  mood: WaveMood;
  discoveryOnly: boolean;
  tracks: SCTrack[];
  seeds: WaveSeed[];
  basedOnLikes: boolean;
  totalLikesPool: number;
  updatedAt: string;
}

export interface UserMarketPreset {
  id: string;
  name: string;
  author: string;
  description: string;
  tag: string;
  createdAt: string;
  wallpaperThumb: string;
  settings: Partial<AppSettings>;
}

export interface OnlineWallpaperItem {
  id: string;
  title: string;
  author: string;
  category: string;
  resolution: string;
  thumb: string;
  fullUrl: string;
  colors: string[];
  likes: number;
  views: number;
  createdAt: string;
}

export interface OnlineGifItem {
  id: string;
  title: string;
  author: string;
  thumb: string;
  previewMp4: string;
  fullUrl: string;
  gifUrl: string;
  isVideo: boolean;
  quality: string;
  likes: number;
  downloads: number;
}

export interface UserLibrary {
  likedTracks: SCTrack[];
  repostedTrackIds: number[];
  repostedTracks: SCTrack[];
  savedWave?: SavedWaveState | null;
  playlists: LocalPlaylist[];
  history: SCTrack[];
  followedArtists: SCUser[];
  userPresets: UserMarketPreset[];
  themePresets: ThemePreset[];
  customFonts: CustomFont[];
  customEqPresets: CustomEqPreset[];
  marketLikes: string[];
  marketFavorites: string[];
  hasSavedSession?: boolean;
  authStoragePath?: string;
  dataDir?: string;
  settings: AppSettings;
}

export type SettingsTabId =
  | 'layout'
  | 'market'
  | 'background'
  | 'effects'
  | 'fonts'
  | 'audio'
  | 'rpc'
  | 'account'
  | 'general'
  | 'shortcuts'
  | 'about';

export type AppRoute =
  | { view: 'player' }
  | { view: 'home' }
  | { view: 'wave' }
  | { view: 'market' }
  | { view: 'search'; query: string; tab?: 'all' | 'tracks' | 'playlists' | 'albums' | 'users' }
  | { view: 'track'; id: number; initialTrack?: SCTrack }
  | { view: 'playlist'; id: string; isSystem?: boolean; initialPlaylist?: SCPlaylist }
  | { view: 'local-playlist'; id: string }
  | { view: 'artist'; id: number; initialUser?: SCUser }
  | { view: 'library'; tab?: 'likes' | 'reposts' | 'playlists' | 'history' | 'artists' | 'sc-playlists' }
  | { view: 'settings'; tab?: SettingsTabId };
