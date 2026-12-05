import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AppWindow,
  Check,
  Clock,
  Code2,
  Copy,
  Download,
  EyeOff,
  Gamepad2,
  Headphones,
  Image as ImageIcon,
  Info,
  KeyRound,
  Keyboard,
  Layers,
  LogIn,
  LogOut,
  MousePointer2,
  Package,
  Palette,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Sliders,
  Sparkles,
  SunMoon,
  Trash2,
  Type,
  Upload,
  User,
  VideoOff,
  Wand2,
  X,
} from 'lucide-react';
import { apiUrl, formatCount } from '../api';
import { AuraColorPicker } from '../components/ui/AuraColorPicker';
import { AuraSlider } from '../components/ui/AuraSlider';
import { AuraSwitch } from '../components/ui/AuraSwitch';
import { AuraVerticalSlider } from '../components/ui/AuraVerticalSlider';
import { FadeText } from '../components/ui/FadeText';
import { EQ_FREQUENCIES, EQ_PRESETS, usePlayer } from '../context/PlayerContext';
import { ALL_FONTS, loadAllGoogleFonts } from '../fonts';

const DiscordRpcSettings = lazy(() =>
  import('../components/DiscordRpcSettings').then((m) => ({ default: m.DiscordRpcSettings }))
);
const MarketView = lazy(() =>
  import('../components/MarketView').then((m) => ({ default: m.MarketView }))
);
import type {
  AmbientParticlesMode,
  AppIconId,
  AppSettings,
  ArtworkShapeId,
  BackgroundMode,
  BeatReactiveMode,
  BorderStyleId,
  CursorTrailMode,
  SettingsTabId,
  TextColorMode,
  UILayoutId,
  VisualizerStyleId,
} from '../types';

const APP_ICON_OPTIONS: { id: Exclude<AppIconId, 'custom'>; name: string; desc: string }[] = [
  { id: 'anime', name: 'Sakura Anime', desc: 'Дефолт · как на фоне' },
  { id: 'sc-orange', name: 'SC Classic', desc: 'Оранжевый SoundCloud' },
  { id: 'sc-pink', name: 'SC Sakura', desc: 'Розовый SoundCloud' },
  { id: 'sc-black', name: 'SC Stealth', desc: 'Чёрный SoundCloud' },
  { id: 'sc-white', name: 'SC Clean', desc: 'Белый SoundCloud' },
  { id: 'sc-purple', name: 'SC Violet', desc: 'Фиолетовый SoundCloud' },
  { id: 'sc-cyan', name: 'SC Cyan', desc: 'Голубой SoundCloud' },
  { id: 'sc-green', name: 'SC Emerald', desc: 'Зелёный SoundCloud' },
  { id: 'sc-red', name: 'SC Crimson', desc: 'Красный SoundCloud' },
];

const ACCENT_PRESETS = [
  { name: 'Neon Emerald', hex: '#22e568' },
  { name: 'SoundCloud', hex: '#ff5500' },
  { name: 'Cyber Crimson', hex: '#ff2e63' },
  { name: 'Neon Violet', hex: '#a855f7' },
  { name: 'Liquid Cyan', hex: '#38bdf8' },
  { name: 'Sakura Pink', hex: '#f472b6' },
  { name: 'Brutal Yellow', hex: '#ffdd00' },
  { name: 'Champagne Gold', hex: '#e6b86a' },
  { name: 'Pure White', hex: '#ffffff' },
];

const UI_DESIGNS: { id: UILayoutId; name: string; badge: string; desc: string; color: string }[] = [
  {
    id: 'glass',
    name: 'Glass Pulse',
    badge: 'Слева · Тонкий рельс',
    desc: 'Тонкая стеклянная левая панель, мягкие капсулы, круглая кнопка Play, очередь снизу',
    color: '#22e568',
  },
  {
    id: 'cyber',
    name: 'Cyberdeck Neon HUD',
    badge: 'Сверху · Острые углы',
    desc: 'Верхняя командная панель, острые углы, лазерные рамки, 5-блочная Bento сетка и спектр',
    color: '#ff2e63',
  },
  {
    id: 'apple',
    name: 'Liquid Pearl',
    badge: 'Снизу · Молочное стекло',
    desc: 'Нижняя парящая капсула, воздушное молочное стекло, полностью подстраивается под акцент',
    color: '#38bdf8',
  },
  {
    id: 'brutal',
    name: 'Neo-Brutal Street Poster',
    badge: 'Справа · Жёсткие тени',
    desc: 'Правая панель, жирные 2px рамки, смещённые графичные тени, прямоугольная кнопка PLAY',
    color: '#ffdd00',
  },
  {
    id: 'vinyl',
    name: 'Noir Vinyl Studio',
    badge: 'Угловые капсулы · Винил',
    desc: 'Тёплый нуар с акцентными гранями, вращающийся винил по центру и свободный фон',
    color: '#e6b86a',
  },
  {
    id: 'aura',
    name: 'Aura Studio Classic',
    badge: 'Широкая панель · Оригинал',
    desc: 'Та самая классическая тема Aura: широкое меню с плейлистами слева и студийный плеер с волной',
    color: '#ff5500',
  },
];

interface SettingsPageProps {
  initialTab?: SettingsTabId;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ initialTab = 'layout' }) => {
  const {
    library,
    updateSettings,
    applyDesignSystem,
    applyAudioFxPreset,
    sleepTimerRemainingSec,
    setSleepTimer,
    rpcStatus,
    scUser,
    authLoading,
    loginWithSoundCloud,
    loginWithToken,
    logoutSoundCloud,
    syncAccount,
    wallpaperVersion,
    uploadWallpaper,
    deleteWallpaper,
    saveCustomEqPreset,
    deleteCustomEqPreset,
    detectedTextTone,
    effectiveTextTone,
    saveThemePreset,
    applyThemePreset,
    deleteThemePreset,
    uploadCustomFont,
    deleteCustomFont,
    openSoundCloudCaptcha,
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
    showToast,
  } = usePlayer();

  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [tokenInput, setTokenInput] = useState(library.settings.oauthToken || '');
  const [showManualToken, setShowManualToken] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingFont, setUploadingFont] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [customEqName, setCustomEqName] = useState('');
  const [savingEq, setSavingEq] = useState(false);
  const [themePresetName, setThemePresetName] = useState('');
  const [savingThemePreset, setSavingThemePreset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const appIconInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (activeTab === 'fonts') {
      loadAllGoogleFonts();
    }
  }, [activeTab]);

  const s = library.settings;
  const hasCustomFile = Boolean(s.wallpaperFile);
  const isVideoWp = /\.(mp4|webm)$/i.test(s.wallpaperFile || '');
  const wallpaperPreview = hasCustomFile ? apiUrl(`/api/wallpaper?v=${wallpaperVersion}`) : '';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      showToast('Выберите фото, GIF или MP4/WebM видео');
      return;
    }
    if (file.size > 28 * 1024 * 1024) {
      showToast('Файл слишком большой (максимум 28 МБ)');
      return;
    }
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result === 'string') await uploadWallpaper(reader.result);
      } finally {
        setUploadingPhoto(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setUploadingPhoto(false);
      showToast('Не удалось прочитать файл');
    };
    reader.readAsDataURL(file);
  };

  const VISUAL_EXPORT_KEYS: (keyof AppSettings)[] = [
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

  const handleExportTheme = () => {
    const exportable: Partial<AppSettings> = {};
    for (const k of VISUAL_EXPORT_KEYS) {
      if (s[k] !== undefined) (exportable as Record<string, unknown>)[k] = s[k];
    }
    const blob = new Blob([JSON.stringify(exportable, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auracloud-theme-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Визуал темы сохранён в JSON');
  };

  const handleImportTheme = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const visualOnly: Partial<AppSettings> = {};
        for (const k of VISUAL_EXPORT_KEYS) {
          if (parsed[k] !== undefined) (visualOnly as Record<string, unknown>)[k] = parsed[k];
        }
        await updateSettings(visualOnly);
        showToast('Визуал темы успешно импортирован!');
      } catch {
        showToast('Неверный JSON файл');
      } finally {
        if (importInputRef.current) importInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleCustomFontChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(ttf|otf|woff|woff2)$/i.test(file.name)) {
      showToast('Выберите файл шрифта: .ttf, .otf, .woff или .woff2');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('Шрифт слишком большой (максимум 15 МБ)');
      return;
    }
    setUploadingFont(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result === 'string') {
          await uploadCustomFont(file.name, reader.result);
        }
      } finally {
        setUploadingFont(false);
        if (fontInputRef.current) fontInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setUploadingFont(false);
      showToast('Не удалось прочитать файл шрифта');
    };
    reader.readAsDataURL(file);
  };

  const handleCustomIconFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Выберите картинку (PNG, JPG, WebP)');
      return;
    }
    setUploadingIcon(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          // Render crisp 256x256 rounded squircle PNG for Windows ICO
          const canvas = document.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');
          const r = 52;
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(256 - r, 0);
          ctx.quadraticCurveTo(256, 0, 256, r);
          ctx.lineTo(256, 256 - r);
          ctx.quadraticCurveTo(256, 256, 256 - r, 256);
          ctx.lineTo(r, 256);
          ctx.quadraticCurveTo(0, 256, 0, 256 - r);
          ctx.lineTo(0, r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.closePath();
          ctx.clip();

          // Center-crop cover fit
          const scale = Math.max(256 / img.width, 256 / img.height);
          const sw = img.width * scale;
          const sh = img.height * scale;
          ctx.drawImage(img, (256 - sw) / 2, (256 - sh) / 2, sw, sh);

          const pngDataUrl = canvas.toDataURL('image/png');
          await uploadCustomAppIcon(pngDataUrl);
        } catch {
          showToast('Не удалось обработать картинку иконки');
        } finally {
          setUploadingIcon(false);
          if (appIconInputRef.current) appIconInputRef.current.value = '';
        }
      };
      img.onerror = () => {
        setUploadingIcon(false);
        showToast('Не удалось прочитать картинку');
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const navTabs: { id: SettingsTabId; label: string; icon: React.ReactNode; dot?: boolean }[] = [
    { id: 'layout', label: 'Дизайн (6)', icon: <Layers className="w-4 h-4" /> },
    { id: 'effects', label: 'Эффекты и ярлык', icon: <Wand2 className="w-4 h-4" /> },
    { id: 'market', label: 'Маркет GIF', icon: <Package className="w-4 h-4" /> },
    { id: 'rpc', label: 'Discord RPC', icon: <Gamepad2 className="w-4 h-4" />, dot: Boolean(rpcStatus?.connected) },
    { id: 'fonts', label: `Шрифты (${ALL_FONTS.length + (library.customFonts?.length || 0)})`, icon: <Type className="w-4 h-4" /> },
    { id: 'background', label: 'Фон и блюр', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'audio', label: 'Аудио FX / EQ', icon: <Headphones className="w-4 h-4" /> },
    { id: 'account', label: 'Аккаунт SC', icon: <User className="w-4 h-4" /> },
    { id: 'general', label: 'Общие', icon: <SettingsIcon className="w-4 h-4" /> },
    { id: 'shortcuts', label: 'Клавиши', icon: <Keyboard className="w-4 h-4" /> },
    { id: 'about', label: 'Об авторе', icon: <Info className="w-4 h-4" /> },
  ];

  const allFontChoices = [
    ...(library.customFonts || []).map((cf) => ({
      id: cf.id,
      name: cf.name,
      style: 'Свой шрифт',
      sample: 'АУРА · СВОЙ ШРИФТ 2026',
      family: `'${cf.family}', sans-serif`,
      isCustom: true,
    })),
    ...ALL_FONTS.map((f) => ({ ...f, isCustom: false })),
  ];

  const renderTextColorSelector = () => (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-white/85 font-medium inline-flex items-center gap-1.5">
          <SunMoon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          Цвет текста под фон
        </span>
        <span className="text-[10.5px] text-white/55">
          {s.textColorMode === 'auto'
            ? `Авто: ${detectedTextTone === 'dark' ? 'Светлый фон → Чёрный' : 'Тёмный фон → Белый'}`
            : effectiveTextTone === 'dark'
              ? 'Чёрный текст'
              : 'Белый текст'}
        </span>
      </div>
      <div className="flex gap-1.5">
        {(
          [
            { id: 'auto', label: 'Авто (по фону)' },
            { id: 'light', label: 'Белый текст' },
            { id: 'dark', label: 'Чёрный текст' },
          ] as { id: TextColorMode; label: string }[]
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => updateSettings({ textColorMode: opt.id })}
            className={`flex-1 py-1.5 px-2 ui-radius-btn text-xs border cursor-pointer transition-all ${
              (s.textColorMode || 'auto') === opt.id
                ? 'accent-btn border-transparent font-bold'
                : 'bg-black/25 border-white/12 text-white/75 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="h-full flex min-h-0 overflow-hidden">
      {/* Left Vertical Settings Sub-Navigation */}
      <aside className="w-[62px] sm:w-[168px] shrink-0 border-r border-white/12 p-2.5 flex flex-col gap-1 overflow-y-auto select-none bg-black/20">
        {navTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              title={tab.label}
              className={`relative flex items-center justify-center sm:justify-start gap-2.5 px-2.5 sm:px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-white/16 text-white border border-white/25 glow-active'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.08] border border-transparent'
              }`}
            >
              <span className={`shrink-0 ${active ? 'text-[var(--accent-primary)]' : ''}`}>{tab.icon}</span>
              <FadeText as="span" className="hidden sm:block flex-1 min-w-0 text-left">
                {tab.label}
              </FadeText>
              {tab.dot && (
                <span className="ml-auto w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              )}
            </button>
          );
        })}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 overflow-y-auto p-5 md:p-6">
        {activeTab === 'market' && (
          <Suspense fallback={null}>
            <MarketView />
          </Suspense>
        )}
        {activeTab === 'rpc' && (
          <Suspense fallback={null}>
            <DiscordRpcSettings />
          </Suspense>
        )}

        {/* === TAB: 6 COMPLETELY DIFFERENT UI DESIGNS === */}
        {activeTab === 'layout' && (
          <div className="flex flex-col gap-6 max-w-4xl pb-8">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h1 className="title-dynamic text-2xl font-bold text-white">6 полных дизайнов интерфейса</h1>
                <p className="text-xs text-white/60 mt-1">
                  Каждый дизайн меняет расположение меню, кнопки, рамки, тени, цвета и макет плеера
                </p>
              </div>
              <button
                type="button"
                onClick={() => applyDesignSystem('glass')}
                className="px-3.5 py-2 glass-pill text-xs text-white/85 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Сброс к Glass Pulse
              </button>
            </div>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {UI_DESIGNS.map((d) => {
                  const active = s.uiLayout === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => applyDesignSystem(d.id)}
                      className={`p-4 rounded-2xl border-2 text-left flex flex-col gap-3 transition-all cursor-pointer ${
                        active
                          ? 'bg-white/18 border-[var(--accent-primary)] glow-lg'
                          : 'bg-black/30 border-white/12 hover:bg-white/[0.09] hover:border-white/25'
                      }`}
                    >
                      {/* Authentic Visual Miniature of each Design */}
                      <div
                        className="keep-light-text h-24 w-full p-2 flex gap-1.5 overflow-hidden relative"
                        style={{
                          borderRadius: d.id === 'brutal' ? 2 : d.id === 'cyber' ? 5 : d.id === 'apple' ? 18 : 12,
                          background:
                            d.id === 'apple'
                              ? 'rgba(255,255,255,0.22)'
                              : d.id === 'vinyl'
                                ? 'rgba(26,18,12,0.85)'
                                : 'rgba(8,9,14,0.8)',
                          border:
                            d.id === 'brutal'
                              ? '2px solid #ffffff'
                              : d.id === 'cyber'
                                ? `1px solid ${d.color}`
                                : '1px solid rgba(255,255,255,0.18)',
                          boxShadow: d.id === 'brutal' ? `4px 4px 0px ${d.color}` : 'none',
                        }}
                      >
                        {d.id === 'glass' && (
                          <>
                            <div className="w-3 h-full rounded-md bg-white/25" />
                            <div className="flex-1 flex flex-col gap-1.5">
                              <div className="flex gap-1.5 h-1/2">
                                <div className="w-9 h-full rounded-md bg-white/20" />
                                <div className="flex-1 rounded-md bg-white/10 flex items-center justify-center">
                                  <span className="w-4 h-4 rounded-full" style={{ background: d.color }} />
                                </div>
                              </div>
                              <div className="flex-1 rounded-md bg-white/10" />
                            </div>
                          </>
                        )}
                        {d.id === 'cyber' && (
                          <div className="flex-1 flex flex-col gap-1.5">
                            <div className="h-3 w-full bg-white/15 flex items-center justify-between px-1.5" style={{ borderBottom: `1px solid ${d.color}` }}>
                              <span className="w-4 h-1.5" style={{ background: d.color }} />
                              <span className="w-8 h-1.5 bg-white/40" />
                            </div>
                            <div className="flex-1 grid grid-cols-12 grid-rows-2 gap-1">
                              <div className="col-span-4 row-span-2 bg-white/12 border border-white/15" />
                              <div className="col-span-5 bg-white/12 flex items-center justify-center">
                                <span className="w-3.5 h-3.5 rounded-[2px]" style={{ background: d.color }} />
                              </div>
                              <div className="col-span-3 row-span-2 bg-white/12" style={{ borderLeft: `1px solid ${d.color}` }} />
                              <div className="col-span-5 bg-white/10" />
                            </div>
                          </div>
                        )}
                        {d.id === 'apple' && (
                          <div className="flex-1 flex flex-col justify-between items-center">
                            <div className="flex gap-2 w-full flex-1 items-center px-2">
                              <div className="w-10 h-10 rounded-xl bg-white/35" />
                              <div className="flex-1 flex flex-col gap-1">
                                <div className="h-2.5 w-3/4 rounded-full bg-white/60" />
                                <div className="h-2 w-1/2 rounded-full bg-white/35" />
                              </div>
                            </div>
                            <div className="h-3.5 w-2/3 rounded-full bg-white/45 flex items-center justify-center gap-1">
                              <span className="w-2.5 h-2 rounded-full" style={{ background: d.color }} />
                              <span className="w-2 h-2 rounded-full bg-white/60" />
                              <span className="w-2 h-2 rounded-full bg-white/60" />
                            </div>
                          </div>
                        )}
                        {d.id === 'brutal' && (
                          <>
                            <div className="flex-1 flex flex-col gap-1.5">
                              <div className="h-9 border border-white/80 bg-black/60 flex items-center px-1.5 gap-1.5">
                                <span className="w-6 h-3" style={{ background: d.color }} />
                                <span className="flex-1 h-1.5 bg-white/70" />
                              </div>
                              <div className="flex-1 grid grid-cols-2 gap-1.5">
                                <div className="border border-white/70 bg-black/50" />
                                <div className="border border-white/70 bg-black/50" />
                              </div>
                            </div>
                            <div className="w-6 h-full border border-white/80 bg-black/70 flex flex-col gap-1 p-0.5">
                              <span className="h-2 w-full" style={{ background: d.color }} />
                              <span className="h-2 w-full bg-white/40" />
                              <span className="h-2 w-full bg-white/40" />
                            </div>
                          </>
                        )}
                        {d.id === 'vinyl' && (
                          <div className="flex-1 flex flex-col items-center justify-between">
                            <div className="w-full flex justify-between">
                              <span className="h-2.5 w-10 rounded-full bg-white/20" />
                              <span className="h-2.5 w-10 rounded-full bg-white/20" />
                            </div>
                            <div className="w-12 h-12 rounded-full border-2 flex items-center justify-center bg-black/60" style={{ borderColor: d.color }}>
                              <span className="w-3 h-3 rounded-full" style={{ background: d.color }} />
                            </div>
                            <div className="w-16 h-1.5 rounded-full bg-white/30" />
                          </div>
                        )}
                        {d.id === 'aura' && (
                          <>
                            <div className="w-9 h-full rounded-lg bg-white/18 p-1 flex flex-col gap-1">
                              <span className="h-2 w-full rounded" style={{ background: d.color }} />
                              <span className="h-1.5 w-4/5 rounded bg-white/35" />
                              <span className="h-1.5 w-3/4 rounded bg-white/25" />
                              <span className="h-1.5 w-4/5 rounded bg-white/20 mt-auto" />
                            </div>
                            <div className="flex-1 flex flex-col gap-1.5">
                              <div className="flex-1 rounded-lg bg-white/12 p-1.5 flex items-center gap-1.5">
                                <span className="w-7 h-7 rounded-md bg-white/25 shrink-0" />
                                <div className="flex-1 flex flex-col gap-1">
                                  <span className="h-2 w-3/4 rounded bg-white/55" />
                                  <span className="h-1.5 w-full rounded" style={{ background: `${d.color}88` }} />
                                </div>
                              </div>
                              <div className="h-5 rounded-lg bg-white/10" />
                            </div>
                          </>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">{d.name}</span>
                          {active && <Check className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />}
                        </div>
                        <span
                          className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold"
                          style={{ background: `${d.color}25`, color: d.color }}
                        >
                          {d.badge}
                        </span>
                        <p className="text-[11px] text-white/60 mt-1.5 leading-snug">{d.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Saved Theme Presets */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Save className="w-4 h-4 text-[var(--accent-primary)]" />
                  <h2 className="text-sm font-bold text-white">
                    Мои пресеты тем ({library.themePresets?.length || 0})
                  </h2>
                </div>
                <span className="text-[11px] text-white/55">
                  Сохраняет дизайн, цвет, шрифт, скругления, блюр и свечение
                </span>
              </div>

              {(library.themePresets?.length || 0) > 0 && (
                <div className="flex flex-wrap gap-2">
                  {library.themePresets.map((tp) => (
                    <div
                      key={tp.id}
                      className="inline-flex items-center rounded-xl border border-white/15 bg-black/25 overflow-hidden hover:border-[var(--accent-primary)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => applyThemePreset(tp.id)}
                        className="px-3 py-1.5 text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: tp.settings?.accentColor || 'var(--accent-primary)' }}
                        />
                        {tp.name}
                      </button>
                      <button
                        type="button"
                        title="Удалить пресет темы"
                        onClick={() => deleteThemePreset(tp.id)}
                        className="pr-2.5 pl-1 py-1.5 text-white/50 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!themePresetName.trim() || savingThemePreset) return;
                  setSavingThemePreset(true);
                  try {
                    const ok = await saveThemePreset(themePresetName.trim());
                    if (ok) setThemePresetName('');
                  } finally {
                    setSavingThemePreset(false);
                  }
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={themePresetName}
                  onChange={(e) => setThemePresetName(e.target.value)}
                  placeholder="Название пресета темы (напр. Моя Ночная Aura)..."
                  className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="submit"
                  disabled={!themePresetName.trim() || savingThemePreset}
                  className="px-4 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Save className="w-3.5 h-3.5" />
                  Сохранить пресет темы
                </button>
              </form>
            </section>

            {/* Custom HSV Color Picker */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-bold text-white">Кастомный колорпикер и цвет акцента</h2>
              </div>
              <AuraColorPicker
                value={s.accentColor || '#22e568'}
                onChange={(hex) => updateSettings({ accentColor: hex })}
                presets={ACCENT_PRESETS}
              />
            </section>

            {/* Fine-tune Window Rounding, Panel Rounding, Glow, Text Polarity, Cover Shape, Visualizer */}
            <section className="glass-panel ui-radius-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Outer App Window Corner Rounding */}
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-xs">
                  <span className="text-white/85 font-medium">Скругление углов окна приложения</span>
                  <span className="text-[var(--accent-primary)] font-bold">{s.windowRadius ?? 16}px</span>
                </div>
                <AuraSlider
                  min={0}
                  max={36}
                  value={s.windowRadius ?? 16}
                  onChange={(val) => updateSettings({ windowRadius: val })}
                  ariaLabel="Скругление углов окна приложения"
                />
              </div>

              {/* Inner Glass Panels Corner Rounding */}
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-xs">
                  <span className="text-white/85 font-medium">Скругление внутренних панелей</span>
                  <span className="text-[var(--accent-primary)] font-bold">{s.borderRadius}px</span>
                </div>
                <AuraSlider
                  min={0}
                  max={32}
                  value={s.borderRadius}
                  onChange={(val) => updateSettings({ borderRadius: val })}
                  ariaLabel="Скругление внутренних панелей"
                />
              </div>

              {/* Adaptive Text Color Mode */}
              <div className="sm:col-span-2">{renderTextColorSelector()}</div>

              {/* Global Glow On/Off + Intensity */}
              <div
                onClick={() => updateSettings({ glowEnabled: s.glowEnabled === false })}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/12 cursor-pointer select-none"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    Свечение элементов (Glow)
                  </div>
                  <div className="text-[10.5px] text-white/55 mt-0.5">
                    {s.glowEnabled !== false ? 'Включено везде одинаково' : 'Полностью выключено'}
                  </div>
                </div>
                <AuraSwitch
                  checked={s.glowEnabled !== false}
                  onChange={(checked) => updateSettings({ glowEnabled: checked })}
                />
              </div>

              <div className={`flex flex-col justify-center gap-2 transition-opacity ${s.glowEnabled === false ? 'opacity-40 pointer-events-none' : ''}`}>
                <div className="flex justify-between text-xs">
                  <span className="text-white/80">Сила свечения</span>
                  <span className="text-[var(--accent-primary)] font-bold">{s.glowIntensity ?? 70}%</span>
                </div>
                <AuraSlider
                  min={15}
                  max={100}
                  value={s.glowIntensity ?? 70}
                  onChange={(val) => updateSettings({ glowIntensity: val })}
                  ariaLabel="Сила свечения"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-xs text-white/80">Рамки стёкол</div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'subtle', label: 'Стекло' },
                      { id: 'accent', label: 'Неон' },
                      { id: 'none', label: 'Нет' },
                    ] as { id: BorderStyleId; label: string }[]
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => updateSettings({ borderStyle: b.id })}
                      className={`flex-1 py-1.5 rounded-xl text-xs border cursor-pointer ${
                        s.borderStyle === b.id ? 'accent-btn border-transparent font-bold' : 'bg-black/25 border-white/12 text-white/75'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-xs text-white/80">Форма обложки</div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'rounded', label: 'Скруглённая' },
                      { id: 'square', label: 'Квадрат' },
                      { id: 'vinyl', label: 'Винил' },
                    ] as { id: ArtworkShapeId; label: string }[]
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => updateSettings({ artworkShape: sh.id })}
                      className={`flex-1 py-1.5 rounded-xl text-xs border cursor-pointer ${
                        s.artworkShape === sh.id ? 'accent-btn border-transparent font-bold' : 'bg-black/25 border-white/12 text-white/75'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-xs text-white/80">Визуализатор</div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'bars', label: 'Столбики' },
                      { id: 'mirror', label: 'Зеркало' },
                      { id: 'wave', label: 'Волна' },
                      { id: 'dots', label: 'Точки' },
                      { id: 'off', label: 'Выкл' },
                    ] as { id: VisualizerStyleId; label: string }[]
                  ).map((vs) => (
                    <button
                      key={vs.id}
                      type="button"
                      onClick={() => updateSettings({ visualizerStyle: vs.id, visualizerEnabled: vs.id !== 'off' })}
                      className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer ${
                        s.visualizerStyle === vs.id ? 'accent-btn border-transparent font-bold' : 'bg-black/25 border-white/12 text-white/75'
                      }`}
                    >
                      {vs.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* === TAB: EFFECTS, BEAT REACTIVE, CURSOR TRAILS & APP ICON PICKER === */}
        {activeTab === 'effects' && (
          <div className="flex flex-col gap-6 max-w-4xl pb-8 animate-fade-up">
            <div>
              <h1 className="title-dynamic text-2xl font-bold text-white">Эффекты, бит-фон, курсор и ярлык</h1>
              <p className="text-xs text-white/60 mt-1">
                Фон под бас/бит, следы за курсором, частицы, плавные анимации и смена иконки ярлыка на Рабочем столе
              </p>
            </div>

            {/* 1. Audio-Reactive Beat Background */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[var(--accent-primary)]" />
                  <div>
                    <h2 className="text-sm font-bold text-white">Реакция фона на бит (808 / Бас)</h2>
                    <p className="text-[11px] text-white/55">
                      Работает на любых обоях — фото, GIF, видео и обложке трека
                    </p>
                  </div>
                </div>
                <AuraSwitch
                  checked={s.beatReactiveEnabled !== false}
                  onChange={(checked) => updateSettings({ beatReactiveEnabled: checked })}
                />
              </div>

              <div className={`flex flex-col gap-4 transition-opacity ${s.beatReactiveEnabled === false ? 'opacity-40 pointer-events-none' : ''}`}>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { id: 'pulse', label: 'Пульсация', desc: 'Мягкий зум под бас' },
                      { id: 'shake', label: 'Тряска', desc: 'Ударная тряска кика' },
                      { id: 'flash', label: 'Вспышка', desc: 'Неон-свечение краёв' },
                      { id: 'combo', label: 'Комбо Edit', desc: 'Зум + тряска + вспышка' },
                    ] as { id: BeatReactiveMode; label: string; desc: string }[]
                  ).map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => updateSettings({ beatReactiveMode: bm.id, beatReactiveEnabled: true })}
                      className={`p-3 ui-radius-md border text-left cursor-pointer ${
                        (s.beatReactiveMode || 'pulse') === bm.id
                          ? 'nav-btn-active font-bold'
                          : 'bg-black/25 border-white/12 text-white/80 hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">{bm.label}</div>
                      <div className="text-[10.5px] text-white/55 mt-0.5">{bm.desc}</div>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">Сила реакции на бит</span>
                    <span className="text-[var(--accent-primary)] font-bold">{s.beatReactiveIntensity ?? 55}%</span>
                  </div>
                  <AuraSlider
                    min={10}
                    max={100}
                    value={s.beatReactiveIntensity ?? 55}
                    onChange={(val) => updateSettings({ beatReactiveIntensity: val })}
                    ariaLabel="Сила реакции на бит"
                  />
                </div>
              </div>
            </section>

            {/* 2. App Icon & Desktop Shortcut Picker */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AppWindow className="w-4 h-4 text-[var(--accent-primary)]" />
                  <div>
                    <h2 className="text-sm font-bold text-white">Ярлык приложения на выбор</h2>
                    <p className="text-[11px] text-white/55">
                      Меняет иконку окна, панели задач и ярлыка «SoundCloud Aura» на Рабочем столе
                    </p>
                  </div>
                </div>
                <div>
                  <input
                    ref={appIconInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleCustomIconFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingIcon}
                    onClick={() => appIconInputRef.current?.click()}
                    className="px-3.5 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingIcon ? 'Создаём .ICO...' : 'Своя картинка на ярлык'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                {APP_ICON_OPTIONS.map((ic) => {
                  const active = (s.appIcon || 'anime') === ic.id;
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => selectAppIcon(ic.id)}
                      className={`p-3 ui-radius-md border flex flex-col items-center gap-2 text-center cursor-pointer ${
                        active
                          ? 'nav-btn-active font-bold'
                          : 'bg-black/25 border-white/12 text-white/80 hover:bg-white/[0.09]'
                      }`}
                    >
                      <img
                        src={`/app-icons/${ic.id}.png`}
                        alt={ic.name}
                        className="w-14 h-14 rounded-2xl object-contain shadow-lg"
                      />
                      <div className="w-full min-w-0">
                        <FadeText className="text-xs font-bold text-white text-center">{ic.name}</FadeText>
                        <FadeText className="text-[10px] text-white/55 text-center">{ic.desc}</FadeText>
                      </div>
                    </button>
                  );
                })}

                {s.appIcon === 'custom' && (
                  <button
                    type="button"
                    onClick={() => selectAppIcon('custom')}
                    className="p-3 ui-radius-md border nav-btn-active flex flex-col items-center gap-2 text-center cursor-pointer"
                  >
                    <img
                      src={apiUrl(`/api/app-icon/custom.png?v=${appIconVersion}`)}
                      alt="Custom Icon"
                      className="w-14 h-14 rounded-2xl object-cover shadow-lg"
                    />
                    <div className="w-full min-w-0">
                      <FadeText className="text-xs font-bold text-white text-center">Свой ярлык</FadeText>
                      <FadeText className="text-[10px] text-[var(--accent-primary)] text-center">Активен</FadeText>
                    </div>
                  </button>
                )}
              </div>
            </section>

            {/* 3. Cursor Trails */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <MousePointer2 className="w-4 h-4 text-[var(--accent-primary)]" />
                <div>
                  <h2 className="text-sm font-bold text-white">След за курсором</h2>
                  <p className="text-[11px] text-white/55">
                    Автоматически перекрашивается под цвет акцента твоей темы
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {(
                  [
                    { id: 'none', label: 'Выкл' },
                    { id: 'ribbon', label: 'Неон-лента' },
                    { id: 'sparkles', label: 'Искры / Звёзды' },
                    { id: 'bubbles', label: 'Пузырьки' },
                    { id: 'pixels', label: 'Пиксели' },
                    { id: 'rings', label: 'Аура-кольца' },
                  ] as { id: CursorTrailMode; label: string }[]
                ).map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => updateSettings({ cursorTrail: tr.id })}
                    className={`py-2.5 px-2 ui-radius-btn border text-xs cursor-pointer ${
                      (s.cursorTrail || 'none') === tr.id
                        ? 'accent-btn border-transparent font-bold'
                        : 'bg-black/25 border-white/12 text-white/80 hover:text-white'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 4. Ambient Particles + Click Ripple + UI Animations */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-bold text-white">Частицы на фоне и микро-анимации</h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'none', label: 'Без частиц' },
                    { id: 'dust', label: 'Неон-пыль' },
                    { id: 'snow', label: 'Снег' },
                    { id: 'stars', label: 'Мерцание звёзд' },
                    { id: 'rain', label: 'Кибер-дождь' },
                  ] as { id: AmbientParticlesMode; label: string }[]
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => updateSettings({ ambientParticles: pm.id })}
                    className={`px-3.5 py-2 ui-radius-btn border text-xs cursor-pointer ${
                      (s.ambientParticles || 'none') === pm.id
                        ? 'accent-btn border-transparent font-bold'
                        : 'bg-black/25 border-white/12 text-white/80 hover:text-white'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              <div className="pt-1">
                <div
                  onClick={() => updateSettings({ animationsEnabled: s.animationsEnabled === false })}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/12 cursor-pointer select-none"
                >
                  <div>
                    <div className="text-xs font-bold text-white">Плавные анимации кнопок и слайдеров</div>
                    <div className="text-[10.5px] text-white/55">Пружинные переходы и плавное скольжение по всему интерфейсу</div>
                  </div>
                  <AuraSwitch
                    checked={s.animationsEnabled !== false}
                    onChange={(checked) => updateSettings({ animationsEnabled: checked })}
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* === TAB: BACKGROUND (REAL PHOTO / GIF / MP4 VIDEO) === */}
        {activeTab === 'background' && (
          <div className="flex flex-col gap-6 max-w-4xl pb-8">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h1 className="title-dynamic text-2xl font-bold text-white">Фон, GIF-обои и блюр</h1>
                <p className="text-xs text-white/60 mt-1">
                  Загрузи свою фотку, GIF или MP4-видео — или выбери готовые HD GIF в Маркете!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('market')}
                className="px-4 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" />
                Открыть Маркет GIF
              </button>
            </div>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-5">
              <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-black/35 border border-white/12 w-fit">
                {(
                  [
                    { id: 'custom', label: 'Свой фон / GIF / Видео' },
                    { id: 'artwork', label: 'Обложка трека' },
                    { id: 'gradient', label: 'Градиент' },
                  ] as { id: BackgroundMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.id === 'custom' && !hasCustomFile) fileInputRef.current?.click();
                      else updateSettings({ backgroundMode: m.id });
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      s.backgroundMode === m.id ? 'accent-btn font-bold' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-black/25 border border-white/14">
                <div className="w-44 h-[104px] rounded-xl overflow-hidden shrink-0 border border-white/20 bg-black/40 flex items-center justify-center">
                  {wallpaperPreview ? (
                    isVideoWp ? (
                      <video src={wallpaperPreview} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                    ) : (
                      <img src={wallpaperPreview} alt="" className="w-full h-full object-cover" />
                    )
                  ) : (
                    <ImageIcon className="w-7 h-7 text-white/30" />
                  )}
                </div>
                <div className="flex-1 text-center sm:text-left">
                  <div className="text-sm font-bold text-white">
                    {hasCustomFile ? 'Ваш фон / живой GIF активен' : 'Загрузите фото, GIF или MP4-видео с ПК'}
                  </div>
                  <p className="text-xs text-white/60 mt-1">
                    Поддерживаются JPG, PNG, WebP, GIF, MP4 и WebM до 28 МБ.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 justify-center sm:justify-start">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'Загрузка...' : hasCustomFile ? 'Заменить файл' : 'Выбрать файл'}
                    </button>
                    {hasCustomFile && (
                      <button
                        type="button"
                        onClick={() => deleteWallpaper()}
                        className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/25 text-xs text-white/85 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Удалить
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
                {[
                  { label: 'Размытие фона', key: 'backgroundBlur' as const, min: 0, max: 48, unit: 'px' },
                  { label: 'Затемнение фона', key: 'backgroundDim' as const, min: 0, max: 80, unit: '%' },
                  { label: 'Насыщенность фона', key: 'backgroundSaturate' as const, min: 40, max: 200, unit: '%' },
                  { label: 'Непрозрачность стёкол', key: 'glassOpacity' as const, min: 4, max: 72, unit: '%' },
                  { label: 'Сила блюра стёкол', key: 'blurIntensity' as const, min: 0, max: 100, unit: '%' },
                ].map((sl) => (
                  <div key={sl.key} className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/85">{sl.label}</span>
                      <span className="text-[var(--accent-primary)] font-bold">
                        {s[sl.key]}{sl.unit}
                      </span>
                    </div>
                    <AuraSlider
                      min={sl.min}
                      max={sl.max}
                      value={s[sl.key]}
                      onChange={(val) => updateSettings({ [sl.key]: val })}
                      ariaLabel={sl.label}
                    />
                  </div>
                ))}

                <div
                  onClick={() => updateSettings({ glowEnabled: s.glowEnabled === false })}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/12 cursor-pointer select-none"
                >
                  <span className="text-xs font-medium text-white/90 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    Свечение элементов (Glow)
                  </span>
                  <AuraSwitch
                    checked={s.glowEnabled !== false}
                    onChange={(checked) => updateSettings({ glowEnabled: checked })}
                  />
                </div>

                <div className="sm:col-span-2 pt-1">{renderTextColorSelector()}</div>
              </div>
            </section>
          </div>
        )}

        {/* === TAB: 20 VERIFIED CYRILLIC FONTS + CUSTOM USER FONT UPLOAD === */}
        {activeTab === 'fonts' && (
          <div className="flex flex-col gap-6 max-w-4xl pb-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="title-dynamic text-2xl font-bold text-white">Шрифты</h1>
                <p className="text-xs text-white/60 mt-1">
                  Один набор шрифтов для треков, заголовков, текста и меню — плюс загрузка своих (.ttf, .otf, .woff2)
                </p>
              </div>
              <div>
                <input
                  ref={fontInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  onChange={handleCustomFontChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingFont}
                  onClick={() => fontInputRef.current?.click()}
                  className="px-4 py-2 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingFont ? 'Загрузка...' : 'Загрузить свой шрифт'}
                </button>
              </div>
            </div>

            {(library.customFonts?.length || 0) > 0 && (
              <section className="glass-panel ui-radius-lg p-4 flex flex-col gap-2.5">
                <div className="text-xs font-bold text-white">
                  Ваши загруженные шрифты ({library.customFonts.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {library.customFonts.map((cf) => {
                    const active = s.fontDisplay === cf.id;
                    return (
                      <div
                        key={cf.id}
                        className={`inline-flex items-center rounded-xl border overflow-hidden transition-all ${
                          active
                            ? 'accent-btn border-transparent'
                            : 'bg-black/25 border-white/15 text-white/85 hover:border-[var(--accent-primary)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings(
                              s.globalFontOverride !== false
                                ? { fontDisplay: cf.id, fontUi: cf.id }
                                : { fontDisplay: cf.id }
                            )
                          }
                          className="px-3 py-1.5 text-xs font-medium cursor-pointer"
                        >
                          <span className="font-preview-sample" style={{ fontFamily: `'${cf.family}', sans-serif` }}>
                            {cf.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          title="Удалить кастомный шрифт"
                          onClick={() => deleteCustomFont(cf.id)}
                          className="pr-2 pl-1 py-1.5 opacity-65 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="glass-panel ui-radius-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                onClick={() => updateSettings({ globalFontOverride: s.globalFontOverride === false })}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15 cursor-pointer select-none"
              >
                <span className="text-xs font-bold text-white">Один шрифт для всего приложения</span>
                <AuraSwitch
                  checked={s.globalFontOverride !== false}
                  onChange={(checked) => updateSettings({ globalFontOverride: checked })}
                />
              </div>

              <div
                onClick={() => updateSettings({ uppercaseTitles: !s.uppercaseTitles })}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15 cursor-pointer select-none"
              >
                <span className="text-xs text-white/85">ЗАГЛАВНЫЕ ЗАГОЛОВКИ (КАПС)</span>
                <AuraSwitch
                  checked={s.uppercaseTitles}
                  onChange={(checked) => updateSettings({ uppercaseTitles: checked })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-white/80">Масштаб текста</span>
                  <span className="text-[var(--accent-primary)] font-bold">{s.fontScale}%</span>
                </div>
                <AuraSlider
                  min={85}
                  max={120}
                  value={s.fontScale}
                  onChange={(val) => updateSettings({ fontScale: val })}
                  ariaLabel="Масштаб текста"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-white/80">Межбуквенный интервал</span>
                  <span className="text-[var(--accent-primary)] font-bold">{s.letterSpacing}</span>
                </div>
                <AuraSlider
                  min={0}
                  max={16}
                  value={s.letterSpacing}
                  onChange={(val) => updateSettings({ letterSpacing: val })}
                  ariaLabel="Межбуквенный интервал"
                />
              </div>
            </section>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  {s.globalFontOverride !== false
                    ? `Общий шрифт (треки, заголовки, текст и меню · ${allFontChoices.length})`
                    : `Шрифт треков и заголовков (${allFontChoices.length})`}
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allFontChoices.map((f) => {
                  const active = s.fontDisplay === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        updateSettings(
                          s.globalFontOverride !== false
                            ? { fontDisplay: f.id, fontUi: f.id }
                            : { fontDisplay: f.id }
                        )
                      }
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer min-w-0 ${
                        active
                          ? 'bg-white/18 border-[var(--accent-primary)] glow-active'
                          : 'bg-black/25 border-white/12 hover:bg-white/[0.09]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-white/60 mb-1.5">
                        <FadeText as="span" className="min-w-0 flex-1">{f.name}</FadeText>
                        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-white/10 text-white/75 shrink-0">
                          {f.style}
                        </span>
                      </div>
                      <FadeText className="text-base font-bold text-white leading-snug">
                        <span className="font-preview-sample" style={{ fontFamily: f.family }}>
                          {f.sample}
                        </span>
                      </FadeText>
                    </button>
                  );
                })}
              </div>
            </section>

            {s.globalFontOverride === false && (
              <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3.5">
                <h2 className="text-sm font-bold text-white">
                  Шрифт текста и меню (те же {allFontChoices.length} шрифтов)
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {allFontChoices.map((f) => {
                    const active = s.fontUi === f.id;
                    return (
                      <button
                        key={`ui-${f.id}`}
                        type="button"
                        onClick={() => updateSettings({ fontUi: f.id })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer min-w-0 ${
                          active
                            ? 'bg-white/18 border-[var(--accent-primary)] glow-active'
                            : 'bg-black/25 border-white/12 hover:bg-white/[0.09]'
                        }`}
                      >
                        <div className="text-[10px] text-white/55 mb-1">{f.style}</div>
                        <FadeText className="text-xs font-bold text-white">
                          <span className="font-preview-sample" style={{ fontFamily: f.family }}>
                            {f.name}
                          </span>
                        </FadeText>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* === TAB: AUDIO FX & 10-BAND EQ === */}
        {activeTab === 'audio' && (
          <div className="flex flex-col gap-6 max-w-4xl pb-8">
            <div>
              <h1 className="title-dynamic text-2xl font-bold text-white">Аудио FX и 10-полосный EQ</h1>
              <p className="text-xs text-white/60 mt-1">
                Живой Slowed + Reverb, Speed Up / Nightcore, 10-полосный эквалайзер и защита от записи на видео
              </p>
            </div>

            {/* Built-In Audio Capture Privacy (Self-Contained Native WASAPI Bridge — zero external apps!) */}
            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4 border border-[var(--accent-primary)]/25">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <VideoOff className="w-4 h-4 text-[var(--accent-primary)] mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-sm font-bold text-white">Не записывать аудио на видео (NVIDIA / OBS)</h2>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-relaxed">
                      AuraCloud сам создаёт встроенный WASAPI-канал без сторонних программ: игры пишутся на видео, музыка играет тебе в наушники, а на записи тишина
                    </p>
                  </div>
                </div>
                <AuraSwitch
                  checked={Boolean(s.excludeAudioFromCapture)}
                  disabled={audioPrivacyLoading}
                  onChange={(checked) => void toggleAudioCapturePrivacy(checked)}
                />
              </div>

              {s.excludeAudioFromCapture && (
                <div className="flex flex-col gap-3 pt-2 border-t border-white/12">
                  {/* Live Built-in Bridge Diagnostics */}
                  <div
                    className={`p-3 rounded-xl border text-xs flex flex-col gap-1.5 ${
                      audioPrivacy?.isolationActive
                        ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-100'
                        : 'bg-amber-500/12 border-amber-400/35 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold">
                        {audioPrivacy?.bridgeRunning
                          ? 'Встроенный канал AuraCloud активен — музыка НЕ попадает в записи!'
                          : audioPrivacy?.isolationActive
                            ? `Изоляция активна (через ${audioPrivacy.virtualMixerName}) — музыка НЕ попадает в записи!`
                            : 'Встроенный канал готов к запуску'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void refreshAudioPrivacy()}
                        className="px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${audioPrivacyLoading ? 'animate-spin' : ''}`} />
                        Проверить
                      </button>
                    </div>

                    {audioPrivacy?.bridgeRunning ? (
                      <div className="text-[11px] opacity-85 leading-relaxed">
                        Встроенный WASAPI-мост AuraCloud пускает игры и Discord через тихий канал <b>{audioPrivacy.virtualMixerName}</b> (его записывают NVIDIA / OBS) прямо в твои наушники, а музыка идёт мимо записи напрямую в <b>{activeAudioSinkLabel}</b>. При выключении или выходе всё вернётся обратно само.
                      </div>
                    ) : audioPrivacy?.isolationActive ? (
                      <div className="text-[11px] opacity-85 leading-relaxed">
                        Сейчас на ПК уже работает твой виртуальный канал <b>{audioPrivacy.virtualMixerName}</b> — NVIDIA / OBS записывают его, а AuraCloud выводит музыку мимо него напрямую в <b>{activeAudioSinkLabel}</b> (без двойного эха). Если закроешь {audioPrivacy.virtualMixerName}, AuraCloud сможет сам поднять свой встроенный канал.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 text-[11px] opacity-90 leading-relaxed">
                        <div>
                          Нажми кнопку ниже — AuraCloud сам поднимет встроенный канал через <b>{audioPrivacy?.carrierDevice || 'системный цифровой канал'}</b> без установки сторонних программ и направит музыку прямо в твои наушники.
                        </div>
                        <button
                          type="button"
                          disabled={audioPrivacyLoading}
                          onClick={() => void activateAudioIsolationHelper()}
                          className="w-fit px-3.5 py-1.5 accent-btn text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {audioPrivacyLoading ? 'Создаём канал...' : 'Создать встроенный канал AuraCloud'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Manual Physical Output Selector */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-white/85">Куда выводить музыку (твои наушники)</div>
                      <div className="text-[10.5px] text-white/50">Сейчас играет через: {activeAudioSinkLabel}</div>
                    </div>
                    <select
                      value={s.audioOutputDeviceId || ''}
                      onChange={(e) => void setAudioOutputDevice(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)] max-w-[280px]"
                    >
                      <option value="" className="bg-[#16161e] text-white">
                        Авто ({audioPrivacy?.recommendedPhysicalDevice || 'физические наушники'})
                      </option>
                      {audioOutputDevices.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId} className="bg-[#16161e] text-white">
                          {dev.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* ShadowPlay-Safe Window Hiding (System Tray / Taskbar — NEVER uses DRM flag that kills NVIDIA recording!) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/10">
                <div className="flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <div className="text-xs font-medium text-white/90">Скрыть окно в трей (Alt+H · безопасно для NVIDIA)</div>
                    <div className="text-[10.5px] text-white/50">
                      Полностью убирает окно с рабочего стола без DRM-флага — запись NVIDIA ShadowPlay не выключается
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => window.electronAPI?.hideToTray?.()}
                    className="px-3 py-1.5 glass-pill text-[11px] font-bold text-white cursor-pointer"
                  >
                    Свернуть в трей
                  </button>
                  <AuraSwitch
                    checked={Boolean(s.hideWindowFromCapture)}
                    onChange={(checked) => void setHideWindowFromCapture(checked)}
                  />
                </div>
              </div>
            </section>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-bold text-white">SoundCloud Режимы</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => applyAudioFxPreset('normal')}
                  className={`p-4 rounded-2xl border text-left cursor-pointer ${
                    Math.abs(s.playbackRate - 1) < 0.02 && s.reverbAmount === 0
                      ? 'bg-white/16 border-[var(--accent-primary)]'
                      : 'bg-black/25 border-white/12 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="text-sm font-bold text-white">Оригинал (1.0x)</div>
                  <div className="text-[11px] text-white/55 mt-1">Чистое звучание без эффектов</div>
                </button>
                <button
                  type="button"
                  onClick={() => applyAudioFxPreset('slowed')}
                  className={`p-4 rounded-2xl border text-left cursor-pointer ${
                    s.playbackRate < 0.92 && s.reverbAmount > 20
                      ? 'bg-white/16 border-[var(--accent-primary)]'
                      : 'bg-black/25 border-white/12 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="text-sm font-bold text-white">Slowed + Reverb</div>
                  <div className="text-[11px] text-white/55 mt-1">0.84x · глубокий питч + зал</div>
                </button>
                <button
                  type="button"
                  onClick={() => applyAudioFxPreset('speedup')}
                  className={`p-4 rounded-2xl border text-left cursor-pointer ${
                    s.playbackRate > 1.12
                      ? 'bg-white/16 border-[var(--accent-primary)]'
                      : 'bg-black/25 border-white/12 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="text-sm font-bold text-white">Speed Up / Nightcore</div>
                  <div className="text-[11px] text-white/55 mt-1">1.22x · ускорение и высокий питч</div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2 items-center">
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">Скорость</span>
                    <span className="text-[var(--accent-primary)] font-bold">{s.playbackRate.toFixed(2)}x</span>
                  </div>
                  <AuraSlider
                    min={0.6}
                    max={1.5}
                    step={0.02}
                    value={s.playbackRate}
                    onChange={(val) => updateSettings({ playbackRate: val })}
                    ariaLabel="Скорость"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/80">Реверберация</span>
                    <span className="text-[var(--accent-primary)] font-bold">{s.reverbAmount}%</span>
                  </div>
                  <AuraSlider
                    min={0}
                    max={100}
                    value={s.reverbAmount}
                    onChange={(val) => updateSettings({ reverbAmount: val })}
                    ariaLabel="Реверберация"
                  />
                </div>
                <div
                  onClick={() => updateSettings({ preservesPitch: !s.preservesPitch })}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/12 cursor-pointer select-none"
                >
                  <span className="text-xs text-white/85">Сохранять тональность</span>
                  <AuraSwitch
                    checked={s.preservesPitch}
                    onChange={(checked) => updateSettings({ preservesPitch: checked })}
                  />
                </div>
              </div>
            </section>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">10-полосный эквалайзер</h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => updateSettings({ eqPreset: 'flat', eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] text-white/75 hover:text-white cursor-pointer"
                  >
                    Сброс в 0
                  </button>
                  <div
                    onClick={() => updateSettings({ eqEnabled: !s.eqEnabled })}
                    className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer select-none"
                  >
                    <span>{s.eqEnabled ? 'Включён' : 'Выключен'}</span>
                    <AuraSwitch
                      checked={s.eqEnabled}
                      onChange={(checked) => updateSettings({ eqEnabled: checked })}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {Object.entries(EQ_PRESETS).map(([id, preset]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      updateSettings({ eqEnabled: id !== 'flat', eqPreset: id, eqBands: [...preset.bands] })
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer transition-all ${
                      s.eqPreset === id ? 'accent-btn border-transparent font-bold' : 'bg-black/25 border-white/12 text-white/75 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Custom User EQ Presets */}
              <div className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-black/25 border border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white/90">
                    Мои пресеты EQ ({library.customEqPresets?.length || 0})
                  </span>
                </div>

                {(library.customEqPresets?.length || 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {library.customEqPresets.map((cp) => {
                      const isActive = s.eqPreset === cp.id;
                      return (
                        <div
                          key={cp.id}
                          className={`inline-flex items-center rounded-xl border overflow-hidden transition-all ${
                            isActive
                              ? 'accent-btn border-transparent'
                              : 'bg-white/[0.08] border-white/15 text-white/85 hover:bg-white/[0.14]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({ eqEnabled: true, eqPreset: cp.id, eqBands: [...cp.bands] })
                            }
                            className="px-3 py-1.5 text-xs font-medium cursor-pointer"
                          >
                            {cp.name}
                          </button>
                          <button
                            type="button"
                            title="Удалить пресет"
                            onClick={() => deleteCustomEqPreset(cp.id)}
                            className="pr-2 pl-1 py-1.5 opacity-65 hover:opacity-100 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!customEqName.trim() || savingEq) return;
                    setSavingEq(true);
                    try {
                      const ok = await saveCustomEqPreset(customEqName.trim(), s.eqBands);
                      if (ok) setCustomEqName('');
                    } finally {
                      setSavingEq(false);
                    }
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={customEqName}
                    onChange={(e) => setCustomEqName(e.target.value)}
                    placeholder="Название своего пресета (напр. Phonk Bass)..."
                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={!customEqName.trim() || savingEq}
                    className="px-3.5 py-1.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Сохранить пресет
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-3 px-2 py-4 rounded-2xl bg-black/30 border border-white/10">
                {EQ_FREQUENCIES.map((freq, idx) => {
                  const val = s.eqBands?.[idx] ?? 0;
                  return (
                    <div key={freq} className="flex flex-col items-center gap-2">
                      <span className="text-[10px] font-bold text-[var(--accent-primary)] font-mono-tech">
                        {val > 0 ? `+${val}` : val}
                      </span>
                      <AuraVerticalSlider
                        min={-12}
                        max={12}
                        step={1}
                        value={val}
                        onChange={(nextVal) => {
                          const next = [...(s.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])];
                          next[idx] = nextVal;
                          updateSettings({ eqEnabled: true, eqPreset: 'custom', eqBands: next });
                        }}
                        ariaLabel={`${freq} Hz`}
                      />
                      <span className="text-[10px] text-white/55 font-mono-tech">
                        {freq >= 1000 ? `${freq / 1000}k` : freq}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* === TAB: ACCOUNT === */}
        {activeTab === 'account' && (
          <div className="flex flex-col gap-6 max-w-3xl pb-8">
            <h1 className="title-dynamic text-2xl font-bold text-white">Аккаунт SoundCloud</h1>
            <section className="glass-panel ui-radius-lg p-6 flex flex-col gap-4">
              {scUser ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-black/25 border border-white/15">
                  <div className="flex items-center gap-3.5">
                    {scUser.avatar ? (
                      <img src={scUser.avatar} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-[var(--accent-primary)]" />
                    ) : (
                      <div className="w-16 h-16 rounded-full accent-btn flex items-center justify-center font-bold text-xl">
                        {scUser.username.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="text-lg font-bold text-white">{scUser.username}</div>
                      <div className="text-xs text-white/60 mt-0.5">
                        {formatCount(scUser.followersCount)} подп. · {library.likedTracks.length} лайков ·{' '}
                        {library.repostedTrackIds.length} репостов
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => syncAccount()}
                      className="px-3.5 py-2 glass-pill text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${authLoading ? 'animate-spin' : ''}`} />
                      Синхр.
                    </button>
                    <button
                      type="button"
                      onClick={() => logoutSoundCloud()}
                      className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/35 text-xs text-rose-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Выйти
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-xs text-white/75">
                    Войдите в свой аккаунт SoundCloud для настоящих лайков, репостов, комментариев и Моей волны.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => loginWithSoundCloud()}
                      className="h-10 px-5 accent-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      {authLoading ? 'Открываем...' : 'Войти через окно SoundCloud'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualToken((v) => !v)}
                      className="h-10 px-4 glass-pill text-xs text-white/85 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Через OAuth-токен
                    </button>
                  </div>

                  {showManualToken && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (tokenInput.trim()) await loginWithToken(tokenInput.trim());
                      }}
                      className="flex gap-2 mt-1"
                    >
                      <input
                        type="password"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="Значение cookie oauth_token..."
                        className="flex-1 px-4 py-2 rounded-xl bg-black/35 border border-white/18 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                      <button type="submit" className="px-4 py-2 accent-btn text-xs font-bold cursor-pointer">
                        Войти
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Isolated On-Disk Encrypted Session Notice */}
              <div className="pt-3 border-t border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    Аккаунт хранится отдельно на диске (Windows DPAPI) — НЕ внутри .exe
                  </div>
                  <p className="text-[11px] text-white/60 mt-0.5 leading-relaxed break-all">
                    Токен и cookies зашифрованы ключом вашей учётной записи Windows в{' '}
                    <span className="font-mono-tech text-white/80">
                      {library.authStoragePath || '%LOCALAPPDATA%\\SoundCloudAura\\auth.dpapi'}
                    </span>
                    . При передаче <span className="font-mono-tech text-white/80">.exe</span> ваш аккаунт и данные никогда не передаются.
                  </p>
                </div>
                {window.electronAPI?.openDataDir && (
                  <button
                    type="button"
                    onClick={() => window.electronAPI?.openDataDir?.()}
                    className="px-3.5 py-2 glass-pill text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    Открыть папку данных
                  </button>
                )}
              </div>

              {/* SoundCloud CAPTCHA / Security Check Helper */}
              <div className="pt-3 border-t border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" />
                    Проверка безопасности SoundCloud (CAPTCHA)
                  </div>
                  <p className="text-[11px] text-white/55 mt-0.5">
                    Если SoundCloud временно ограничивает запросы или просит капчу — откройте окно проверки здесь.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSoundCloudCaptcha('https://soundcloud.com/discover')}
                  className="px-4 py-2 glass-pill text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Пройти CAPTCHA SC
                </button>
              </div>
            </section>
          </div>
        )}

        {/* === TAB: GENERAL === */}
        {activeTab === 'general' && (
          <div className="flex flex-col gap-6 max-w-3xl pb-8">
            <h1 className="title-dynamic text-2xl font-bold text-white">Общие функции</h1>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Clock className="w-4 h-4 text-[var(--accent-primary)]" />
                  Таймер сна
                </div>
                {sleepTimerRemainingSec !== null && (
                  <span className="text-xs px-2.5 py-0.5 accent-btn font-bold">
                    {Math.floor(sleepTimerRemainingSec / 60)}:{String(sleepTimerRemainingSec % 60).padStart(2, '0')}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {[15, 30, 45, 60, 90].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setSleepTimer(min)}
                    className="px-4 py-2 rounded-xl bg-black/25 hover:bg-white/15 border border-white/15 text-xs text-white cursor-pointer"
                  >
                    {min} мин
                  </button>
                ))}
                {sleepTimerRemainingSec !== null && (
                  <button
                    type="button"
                    onClick={() => setSleepTimer(null)}
                    className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-400/35 text-xs text-rose-200 cursor-pointer"
                  >
                    Отменить
                  </button>
                )}
              </div>
            </section>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3">
              <div
                onClick={() => void toggleAudioCapturePrivacy(!s.excludeAudioFromCapture)}
                className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <VideoOff className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white/90">Не записывать аудио на видео (NVIDIA / OBS)</div>
                    <div className="text-[10.5px] text-white/50">
                      {s.excludeAudioFromCapture
                        ? audioPrivacy?.isolationActive
                          ? `Встроенный канал активен · музыка идёт напрямую в ${activeAudioSinkLabel}`
                          : 'Включено · создаём встроенный аудиоканал AuraCloud...'
                        : 'Встроенный WASAPI-канал без сторонних программ'}
                    </div>
                  </div>
                </div>
                <AuraSwitch
                  checked={Boolean(s.excludeAudioFromCapture)}
                  disabled={audioPrivacyLoading}
                  onChange={(checked) => void toggleAudioCapturePrivacy(checked)}
                />
              </div>

              <div
                onClick={() => void setHideWindowFromCapture(!s.hideWindowFromCapture)}
                className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none"
              >
                <span className="flex items-center gap-2 text-xs text-white/85">
                  <EyeOff className="w-4 h-4 text-[var(--accent-primary)]" />
                  Скрывать из панели задач (Alt+H — в трей, безопасно для NVIDIA)
                </span>
                <AuraSwitch
                  checked={Boolean(s.hideWindowFromCapture)}
                  onChange={(checked) => void setHideWindowFromCapture(checked)}
                />
              </div>

              <div
                onClick={() => updateSettings({ autoplayRelated: !s.autoplayRelated })}
                className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none"
              >
                <span className="flex items-center gap-2 text-xs text-white/85">
                  <Radio className="w-4 h-4 text-[var(--accent-primary)]" />
                  Авто-радио похожих треков
                </span>
                <AuraSwitch
                  checked={s.autoplayRelated}
                  onChange={(checked) => updateSettings({ autoplayRelated: checked })}
                />
              </div>

              <div
                onClick={() => updateSettings({ compactMode: !s.compactMode })}
                className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none"
              >
                <span className="flex items-center gap-2 text-xs text-white/85">
                  <Sliders className="w-4 h-4 text-[var(--accent-primary)]" />
                  Компактные списки треков
                </span>
                <AuraSwitch
                  checked={s.compactMode}
                  onChange={(checked) => updateSettings({ compactMode: checked })}
                />
              </div>

              <div
                onClick={() => updateSettings({ glowEnabled: s.glowEnabled === false })}
                className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none"
              >
                <span className="flex items-center gap-2 text-xs text-white/85">
                  <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                  Свечение элементов (Glow)
                </span>
                <AuraSwitch
                  checked={s.glowEnabled !== false}
                  onChange={(checked) => updateSettings({ glowEnabled: checked })}
                />
              </div>
            </section>

            <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3">
              <h2 className="text-sm font-bold text-white">Экспорт / Импорт конфига темы (JSON)</h2>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleExportTheme}
                  className="px-4 py-2 accent-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Экспортировать JSON
                </button>
                <input ref={importInputRef} type="file" accept="application/json" onChange={handleImportTheme} className="hidden" />
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="px-4 py-2 glass-pill text-xs text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Импортировать JSON
                </button>
              </div>
            </section>
          </div>
        )}

        {/* === TAB: SHORTCUTS === */}
        {activeTab === 'shortcuts' && (
          <div className="flex flex-col gap-5 max-w-3xl pb-8">
            <h1 className="title-dynamic text-2xl font-bold text-white">Горячие клавиши</h1>
            <div className="glass-panel ui-radius-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                ['Space', 'Воспроизвести / Пауза'],
                ['← / →', 'Перемотка ±5 секунд'],
                ['↑ / ↓', 'Громкость + / −'],
                ['M', 'Без звука'],
                ['L', 'Лайк треку'],
                ['T', 'Открыть / закрыть текст песни (караоке)'],
                ['F', 'На весь экран'],
                ['/', 'Поиск или ссылка SoundCloud'],
                ['Esc', 'Закрыть окно'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/10">
                  <span className="text-white/80">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-white/15 text-[11px] text-white">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* === TAB: ABOUT AUTHOR === */}
        {activeTab === 'about' && (() => {
          const dsUser = rpcStatus?.discordUser || {
            id: '1467284103760969811',
            username: '! экстази',
            tag: 'bloodm3m0ry',
            avatar: 'https://cdn.discordapp.com/avatars/1467284103760969811/52a279de9c58ef6e1ca7d6e63d162c53.png?size=256',
          };
          const handleCopyTag = () => {
            navigator.clipboard?.writeText(dsUser.tag).catch(() => {});
            showToast(`Discord тег скопирован: @${dsUser.tag}`);
          };
          return (
            <div className="flex flex-col gap-6 max-w-3xl pb-8">
              <div>
                <h1 className="title-dynamic text-2xl font-bold text-white">Об авторе</h1>
                <p className="text-xs text-white/60 mt-1">
                  Создатель и разработчик AuraCloud
                </p>
              </div>

              {/* Author Main Profile Card */}
              <section className="relative glass-panel ui-radius-lg p-6 overflow-hidden flex flex-col gap-5">
                <div
                  className="glow-backdrop absolute -right-14 -top-14 w-56 h-56 rounded-full blur-3xl opacity-35 pointer-events-none"
                  style={{ background: 'var(--accent-primary)' }}
                />

                <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-5">
                  <div className="relative shrink-0">
                    <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[var(--accent-primary)] glow-active bg-black/40">
                      {dsUser.avatar ? (
                        <img src={dsUser.avatar} alt="whylol" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full accent-btn flex items-center justify-center text-2xl font-bold">
                          W
                        </div>
                      )}
                    </div>
                    <span
                      title={rpcStatus?.connected ? 'В сети (Discord подключён)' : 'Discord'}
                      className={`absolute bottom-1 right-1 w-4 h-4 rounded-full border-2 border-[#0b0c12] ${
                        rpcStatus?.connected ? 'bg-emerald-400' : 'bg-[var(--accent-primary)]'
                      }`}
                    />
                  </div>

                  <div className="flex-1 min-w-0 text-center sm:text-left flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                      <h2 className="title-dynamic text-2xl sm:text-3xl font-bold text-white leading-none">
                        whylol
                      </h2>
                      <span className="px-2.5 py-1 accent-btn text-[10.5px] font-bold leading-none inline-flex items-center gap-1">
                        <Code2 className="w-3 h-3" />
                        Developer
                      </span>
                    </div>

                    <p className="text-sm text-white/85 font-medium">
                      c++, kotlin/java developer, 16 y.o
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1">
                      {['C++', 'Kotlin', 'Java', '16 y.o'].map((badge) => (
                        <span
                          key={badge}
                          className="px-2.5 py-1 glass-pill text-[11px] font-medium text-white/90 inline-flex items-center gap-1"
                        >
                          <Code2 className="w-3 h-3 text-[var(--accent-primary)]" />
                          {badge}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Discord Info Card */}
                <div className="relative z-10 p-4 ui-radius-md bg-black/30 border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 ui-radius-btn bg-[#5865F2]/25 border border-[#5865F2]/50 flex items-center justify-center shrink-0">
                      <Gamepad2 className="w-5 h-5 text-[#8ea1ff]" />
                    </div>
                    <div className="min-w-0 flex flex-col justify-center gap-[2px]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{dsUser.username}</span>
                        <span className="text-[11px] text-white/55 font-mono-tech">@{dsUser.tag}</span>
                      </div>
                      <div className="text-[11px] text-white/55 font-mono-tech">
                        Discord ID: {dsUser.id} · {rpcStatus?.connected ? 'RPC активен' : 'Профиль Discord'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyTag}
                    className="h-9 px-3.5 accent-btn text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    @{dsUser.tag}
                  </button>
                </div>

                {/* App Build Footer */}
                <div className="relative z-10 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/55">
                  <span>AuraCloud · Native Rust Desktop Client</span>
                  <span className="font-mono-tech">by whylol · Rust Engine v2.5</span>
                </div>
              </section>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
