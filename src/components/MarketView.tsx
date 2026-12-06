import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Code2,
  Download,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, apiUrl, formatCount } from '../api';
import { usePlayer } from '../context/PlayerContext';
import type { AppSettings, OnlineGifItem, OnlineWallpaperItem } from '../types';
import { FadeText } from './ui/FadeText';

export interface CuratedGifTheme {
  id: string;
  title: string;
  author: string;
  authorBadge?: string;
  pinned?: boolean;
  mediaLabel?: string;
  description: string;
  gifUrl: string;
  tag: 'anime' | 'cyber' | 'lofi' | 'dark' | 'cars';
  likes: number;
  downloads: number;
  colors: string[];
  extraSettings?: Partial<AppSettings>;
}

// Curated Developer Pick + 18 REAL VERIFIED HIGH-QUALITY INTERNET GIFS
export const CURATED_INTERNET_GIFS: CuratedGifTheme[] = [
  {
    id: 'dev-whylol-sakura',
    title: 'Sakura Helmet · Official',
    author: 'whylol',
    authorBadge: 'DEVELOPER',
    pinned: true,
    mediaLabel: 'DEVELOPER PICK',
    description: 'Официальная дефолтная тема от whylol · Unbounded · #f472b6 · Blur 7px · Sat 200%',
    gifUrl: '/market/whylol-anime.jpg',
    tag: 'anime',
    likes: 1337,
    downloads: 9999,
    colors: ['#f472b6', '#fbcfe8', '#1f1a24'],
    extraSettings: {
      uiLayout: 'glass',
      fontDisplay: 'unbounded',
      fontUi: 'unbounded',
      globalFontOverride: true,
      letterSpacing: 0,
      uppercaseTitles: false,
      accentColor: '#f472b6',
      textColorMode: 'light',
      backgroundBlur: 7,
      backgroundDim: 22,
      backgroundSaturate: 200,
      glassOpacity: 24,
      blurIntensity: 66,
      glowEnabled: false,
    },
  },
  {
    id: 'gif-tokyo-ghoul-haise',
    title: 'tokyo ghoul | by: drugs.',
    author: 'drugs',
    description: 'Токийский гуль · ч/б эстетика · HD GIF',
    gifUrl: 'https://media1.tenor.com/m/xUffCy7HLnoAAAAd/haise.gif',
    tag: 'dark',
    likes: 454,
    downloads: 1890,
    colors: ['#ffffff', '#ef233c', '#141418'],
    extraSettings: { accentColor: '#ef233c', backgroundBlur: 0, backgroundDim: 22 },
  },
  {
    id: 'gif-tokyo-ghoul-lilies',
    title: 'Spider Lilies · Kaneki',
    author: 'swaga',
    description: 'Красные лилии Токийский Гуль · HD GIF',
    gifUrl: 'https://media1.tenor.com/m/tj3gHJeMG9IAAAAd/tokyo-ghoul.gif',
    tag: 'dark',
    likes: 512,
    downloads: 2140,
    colors: ['#ef233c', '#ffffff', '#09090d'],
    extraSettings: { accentColor: '#ef233c', backgroundBlur: 0, backgroundDim: 20 },
  },
  {
    id: 'gif-asuka-eva',
    title: 'Аска · Евангелион',
    author: 'syboxz',
    description: 'Аниме Евангелион · классический гиф-фон',
    gifUrl: 'https://media1.tenor.com/m/rO3ey79B9jEAAAAC/asuka-asuka-langley.gif',
    tag: 'anime',
    likes: 245,
    downloads: 940,
    colors: ['#ff5500', '#38bdf8', '#ffffff'],
    extraSettings: { accentColor: '#ff5500', backgroundBlur: 2, backgroundDim: 26 },
  },
  {
    id: 'gif-lofi-girl',
    title: 'Lo-Fi Study Room',
    author: 'chill_fm',
    description: 'Уютная лоу-фай комната у окна · HD GIF',
    gifUrl: 'https://media1.tenor.com/m/adho7VbkF1wAAAAd/lofi-girl.gif',
    tag: 'lofi',
    likes: 682,
    downloads: 3120,
    colors: ['#f59e0b', '#fb7185', '#3b2459'],
    extraSettings: { accentColor: '#f59e0b', backgroundBlur: 2, backgroundDim: 24 },
  },
  {
    id: 'gif-your-name',
    title: 'Твоё Имя · Комета',
    author: 'kimi_no',
    description: 'Ночное небо и комета из «Твоё Имя» · GIF',
    gifUrl: 'https://media1.tenor.com/m/j3qtEE4AdXoAAAAC/your-name.gif',
    tag: 'anime',
    likes: 734,
    downloads: 2980,
    colors: ['#38bdf8', '#a855f7', '#ffffff'],
    extraSettings: { accentColor: '#38bdf8', backgroundBlur: 0, backgroundDim: 18 },
  },
  {
    id: 'gif-edgerunners',
    title: 'Cyberpunk Edgerunners',
    author: 'nightcity',
    description: 'Киберпанк · ночной город и неон · GIF',
    gifUrl: 'https://media1.tenor.com/m/XPRX9O390SoAAAAC/goodnight-edgerunners.gif',
    tag: 'cyber',
    likes: 498,
    downloads: 1750,
    colors: ['#ffdd00', '#ff2e63', '#00d2ff'],
    extraSettings: { accentColor: '#ffdd00', backgroundBlur: 0, backgroundDim: 22 },
  },
  {
    id: 'gif-anime-rain-street',
    title: 'Ночной дождь · Токио',
    author: 'rain.wav',
    description: 'Атмосферная дождливая улица Японии · GIF',
    gifUrl: 'https://media1.tenor.com/m/y2H8Xwo60S4AAAAC/rain-street.gif',
    tag: 'lofi',
    likes: 421,
    downloads: 1620,
    colors: ['#22e568', '#38bdf8', '#0f172a'],
    extraSettings: { accentColor: '#22e568', backgroundBlur: 2, backgroundDim: 22 },
  },
  {
    id: 'gif-silvia-drift',
    title: 'JDM Silvia · Night Drift',
    author: 'phonk_808',
    description: 'Ночной дрифт под фонк · GIF',
    gifUrl: 'https://media1.tenor.com/m/AEql7rL3GMIAAAAC/drift-silvia.gif',
    tag: 'cars',
    likes: 389,
    downloads: 1410,
    colors: ['#ec4899', '#a855f7', '#090512'],
    extraSettings: { accentColor: '#ec4899', backgroundBlur: 2, backgroundDim: 24 },
  },
  {
    id: 'gif-initial-d',
    title: 'Initial D · Deja Vu',
    author: 'akina',
    description: 'Тогэ дрифт AE86 · культовая сцена · GIF',
    gifUrl: 'https://media1.tenor.com/m/EWtsHbq-EUAAAAAC/deja-vu.gif',
    tag: 'cars',
    likes: 356,
    downloads: 1290,
    colors: ['#ffffff', '#ff5500', '#111116'],
    extraSettings: { accentColor: '#ff5500', backgroundBlur: 2, backgroundDim: 24 },
  },
  {
    id: 'gif-berserk-guts',
    title: 'Berserk · Dark Guts',
    author: 'eclipse',
    description: 'Мрачная эстетика Берсерка · GIF',
    gifUrl: 'https://media1.tenor.com/m/oz5i7M6c4qQAAAAC/guts-berserk.gif',
    tag: 'dark',
    likes: 579,
    downloads: 2310,
    colors: ['#ef233c', '#e5e7eb', '#08080c'],
    extraSettings: { accentColor: '#ef233c', backgroundBlur: 0, backgroundDim: 24 },
  },
  {
    id: 'gif-sakura-wind',
    title: 'Sakura Aesthetic',
    author: 'hana.mp3',
    description: 'Цветение сакуры на ветру · аниме GIF',
    gifUrl: 'https://media1.tenor.com/m/5UX1gVJ0ZpAAAAAC/sakura.gif',
    tag: 'anime',
    likes: 312,
    downloads: 1090,
    colors: ['#f472b6', '#fbcfe8', '#1e1326'],
    extraSettings: { accentColor: '#f472b6', backgroundBlur: 2, backgroundDim: 22 },
  },
  {
    id: 'gif-gojo-satoru',
    title: 'Gojo Satoru · Infinite',
    author: 'jjk_aura',
    description: 'Магическая битва · неоновый взгляд · GIF',
    gifUrl: 'https://media1.tenor.com/m/1N_4Uw5kaJEAAAAC/gojo-kittkat.gif',
    tag: 'anime',
    likes: 467,
    downloads: 1840,
    colors: ['#38bdf8', '#818cf8', '#090b18'],
    extraSettings: { accentColor: '#38bdf8', backgroundBlur: 0, backgroundDim: 22 },
  },
  {
    id: 'gif-synthwave-loop',
    title: 'Synthwave Horizon',
    author: 'retro84',
    description: 'Бесконечный ретровейв закат · GIF',
    gifUrl: 'https://media1.tenor.com/m/GiO4XNKti44AAAAC/retrowave-synthwave.gif',
    tag: 'cyber',
    likes: 344,
    downloads: 1210,
    colors: ['#ff4d8d', '#a855f7', '#38bdf8'],
    extraSettings: { accentColor: '#ff4d8d', backgroundBlur: 0, backgroundDim: 18 },
  },
  {
    id: 'gif-rain-window',
    title: 'Rain Aesthetic Night',
    author: 'midnight',
    description: 'Капли ночного дождя · чилл GIF',
    gifUrl: 'https://media1.tenor.com/m/N_HSAkMojIQAAAAC/rain-aesthetic.gif',
    tag: 'lofi',
    likes: 289,
    downloads: 980,
    colors: ['#22d3ee', '#22e568', '#0b1220'],
    extraSettings: { accentColor: '#22d3ee', backgroundBlur: 2, backgroundDim: 22 },
  },
  {
    id: 'gif-monochrome-dark',
    title: 'Monochrome Eyes · HD',
    author: 'noir_sc',
    description: 'Стильный ч/б аниме арт · HD GIF',
    gifUrl: 'https://media1.tenor.com/m/34fkkNhVb9cAAAAd/oshi-no-ko-onk.gif',
    tag: 'dark',
    likes: 405,
    downloads: 1520,
    colors: ['#ffffff', '#a1a1aa', '#09090b'],
    extraSettings: { accentColor: '#ffffff', backgroundBlur: 0, backgroundDim: 22 },
  },
  {
    id: 'gif-hello-kitty',
    title: 'Hello Kitty · Pink Vibe',
    author: 'kawaii',
    description: 'Нежный розовый вайб Hello Kitty · GIF',
    gifUrl: 'https://media1.tenor.com/m/VJgv5TNwoqoAAAAC/hello-kitty-pink.gif',
    tag: 'anime',
    likes: 368,
    downloads: 1340,
    colors: ['#f472b6', '#ffffff', '#fda4af'],
    extraSettings: { accentColor: '#f472b6', backgroundBlur: 2, backgroundDim: 24 },
  },
  {
    id: 'gif-purple-glitch',
    title: 'Purple Glitch · Phonk',
    author: 'vhs_tape',
    description: 'Фиолетовый VHS глитч-луп · GIF',
    gifUrl: 'https://media1.tenor.com/m/Zqa0RcW8ZQ4AAAAC/glitch-purple.gif',
    tag: 'cyber',
    likes: 298,
    downloads: 1030,
    colors: ['#a855f7', '#ec4899', '#090612'],
    extraSettings: { accentColor: '#a855f7', backgroundBlur: 0, backgroundDim: 20 },
  },
  {
    id: 'gif-chainsaw-dark',
    title: 'Dark Anime · Chainsaw',
    author: 'denji_x',
    description: 'Мрачный вайб и тёмный стиль · GIF',
    gifUrl: 'https://media1.tenor.com/m/RuPmHfeQlV4AAAAC/jizzrei-jxzreii.gif',
    tag: 'dark',
    likes: 332,
    downloads: 1180,
    colors: ['#22e568', '#ffffff', '#0b0c10'],
    extraSettings: { accentColor: '#22e568', backgroundBlur: 0, backgroundDim: 22 },
  },
];

const GIF_QUICK_TAGS = [
  'anime aesthetic rain',
  'tokyo ghoul',
  'evangelion',
  'lofi room',
  'your name anime',
  'cyberpunk city neon',
  'jdm drift night',
  'berserk dark',
  'chainsaw man',
  'hello kitty',
  'phonk car',
  'sakura night',
];

const WALLPAPER_QUICK_TAGS = [
  { label: 'Аниме Топ', q: 'anime dark aesthetic', cat: '010' },
  { label: 'Токийский Гуль', q: 'tokyo ghoul', cat: '010' },
  { label: 'Евангелион', q: 'evangelion', cat: '010' },
  { label: 'Ночной Токио', q: 'tokyo night rain', cat: '110' },
  { label: 'Киберпанк', q: 'cyberpunk neon', cat: '110' },
  { label: 'Lo-Fi', q: 'lofi room sunset', cat: '010' },
  { label: 'JDM / Машины', q: 'jdm night car', cat: '100' },
  { label: 'Ч/Б Аниме', q: 'monochrome dark anime', cat: '010' },
];

const VisibleVideo: React.FC<{ src: string; className?: string }> = React.memo(({ src, className }) => {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !document.hidden) {
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(el);
    const onVis = () => {
      if (document.hidden) el.pause();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      el.pause();
    };
  }, [src]);

  return (
    <video
      ref={ref}
      src={src}
      loop
      muted
      playsInline
      preload="metadata"
      className={className}
    />
  );
});

export const MarketView: React.FC = () => {
  const {
    library,
    scUser,
    applyWallpaperFromUrl,
    publishPreset,
    applyUserPreset,
    deleteUserPreset,
    toggleMarketReaction,
  } = usePlayer();

  const [sourceTab, setSourceTab] = useState<'gifs' | 'search-gifs' | 'wallpapers' | 'mine' | 'favs'>('gifs');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'likes' | 'new'>('popular');
  const [applyingId, setApplyingId] = useState<string | null>(null);

  // Live internet GIF search (Tenor + Giphy)
  const [liveGifs, setLiveGifs] = useState<OnlineGifItem[]>([]);
  const [liveGifsLoading, setLiveGifsLoading] = useState(false);
  const [gifQuery, setGifQuery] = useState('anime aesthetic rain');

  // Online HD Wallhaven static wallpapers
  const [onlineWallpapers, setOnlineWallpapers] = useState<OnlineWallpaperItem[]>([]);
  const [wallpapersLoading, setWallpapersLoading] = useState(false);
  const [wpPage, setWpPage] = useState(1);
  const [wpQuery, setWpQuery] = useState('anime dark aesthetic');
  const [wpCat, setWpCat] = useState('110');

  // Lightbox preview modal
  const [previewItem, setPreviewItem] = useState<{
    title: string;
    author: string;
    mediaUrl: string;
    isVideo?: boolean;
    onApply: () => void;
  } | null>(null);

  // Publish user preset modal
  const [publishOpen, setPublishOpen] = useState(false);
  const [pubName, setPubName] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubTag, setPubTag] = useState('Живой фон');

  const fetchOnlineGifs = async (q: string) => {
    setLiveGifsLoading(true);
    try {
      const res = await api.marketGifs(q, 24);
      setLiveGifs(res.items || []);
    } catch {
      setLiveGifs([]);
    } finally {
      setLiveGifsLoading(false);
    }
  };

  const fetchOnlineWallpapers = async (q: string, cat = wpCat, page = 1, append = false) => {
    setWallpapersLoading(true);
    try {
      const sorting = sortBy === 'new' ? 'date_added' : sortBy === 'likes' ? 'favorites' : 'toplist';
      const res = await api.marketWallpapers({ q, categories: cat, sorting, page });
      setOnlineWallpapers((prev) => (append ? [...prev, ...res.items] : res.items));
      setWpPage(page);
    } catch {
      if (!append) setOnlineWallpapers([]);
    } finally {
      setWallpapersLoading(false);
    }
  };

  useEffect(() => {
    if (sourceTab === 'search-gifs' && liveGifs.length === 0) {
      fetchOnlineGifs(gifQuery);
    }
    if (sourceTab === 'wallpapers' && onlineWallpapers.length === 0) {
      fetchOnlineWallpapers(wpQuery, wpCat, 1, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceTab]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    if (sourceTab === 'wallpapers') {
      setWpQuery(q);
      fetchOnlineWallpapers(q, '110', 1, false);
    } else {
      setSourceTab('search-gifs');
      setGifQuery(q);
      fetchOnlineGifs(q);
    }
  };

  const applyUrl = async (id: string, url: string, extra?: Partial<AppSettings>) => {
    setApplyingId(id);
    try {
      await applyWallpaperFromUrl(url, extra);
    } finally {
      setApplyingId(null);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubName.trim()) return;
    const ok = await publishPreset({
      name: pubName.trim(),
      author: scUser?.username || 'Вы',
      description: pubDesc.trim() || 'Моя сборка',
      tag: pubTag,
    });
    if (ok) {
      setPubName('');
      setPubDesc('');
      setPublishOpen(false);
      setSourceTab('mine');
    }
  };

  const likedSet = useMemo(() => new Set(library.marketLikes || []), [library.marketLikes]);
  const favSet = useMemo(() => new Set(library.marketFavorites || []), [library.marketFavorites]);

  const filteredCurated = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    let list = CURATED_INTERNET_GIFS.filter((item) => {
      if (sourceTab === 'favs' && !favSet.has(item.id)) return false;
      if (q && !`${item.title} ${item.author} ${item.description} ${item.tag}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    if (sortBy === 'likes') list = [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.likes - a.likes);
    else if (sortBy === 'popular') list = [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.downloads - a.downloads);
    else list = [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    return list;
  }, [searchText, sortBy, sourceTab, favSet]);

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Market Header Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setPublishOpen(true)}
          className="h-9 px-3.5 rounded-xl bg-white/[0.10] hover:bg-white/[0.18] border border-white/15 text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <Upload className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          Опубликовать
        </button>

        <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[210px]">
          <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Поиск живых GIF в интернете (Enter: tokyo ghoul, berserk, lofi...)"
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </form>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black/35 border border-white/12">
          {(
            [
              { id: 'gifs', label: `Топ (${CURATED_INTERNET_GIFS.length})`, icon: <Sparkles className="w-3 h-3" /> },
              { id: 'search-gifs', label: 'Поиск GIF онлайн', icon: <Film className="w-3 h-3" /> },
              { id: 'wallpapers', label: 'HD Фото 4K', icon: <ImageIcon className="w-3 h-3" /> },
              { id: 'mine', label: `Мои (${library.userPresets?.length || 0})`, icon: null },
              { id: 'favs', label: '★', icon: null },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceTab(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                sourceTab === tab.id ? 'accent-btn font-bold' : 'text-white/65 hover:text-white'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="h-9 px-3 rounded-xl bg-black/40 border border-white/15 text-xs text-white/85 focus:outline-none cursor-pointer"
        >
          <option value="popular" className="bg-[#11121a]">Популярные</option>
          <option value="likes" className="bg-[#11121a]">По лайкам</option>
          <option value="new" className="bg-[#11121a]">Сначала новые</option>
        </select>
      </div>

      {/* === TAB 1: CURATED 18 REAL INTERNET GIF THEMES === */}
      {(sourceTab === 'gifs' || sourceTab === 'favs') && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-white/55 inline-flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              Подборка реальных живых GIF-фонов из интернета ({filteredCurated.length})
            </span>
            <button
              type="button"
              onClick={() => setSourceTab('search-gifs')}
              className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Искать любые другие GIF →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCurated.map((item) => {
              const liked = likedSet.has(item.id);
              const faved = favSet.has(item.id);
              const busy = applyingId === item.id;

              return (
                <div
                  key={item.id}
                  className="perf-card rounded-2xl overflow-hidden bg-black/55 border border-white/15 hover:border-white/30 transition-colors flex flex-col group"
                >
                  <div className="keep-light-text relative aspect-[16/9] w-full overflow-hidden bg-black">
                    <img
                      src={item.gifUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/25 pointer-events-none" />

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md backdrop-blur-md text-[10px] font-bold inline-flex items-center gap-1 ${
                          item.authorBadge
                            ? 'accent-btn'
                            : 'bg-black/60 border border-white/15 text-[var(--accent-primary)]'
                        }`}
                      >
                        {item.authorBadge && <Code2 className="w-3 h-3" />}
                        {item.mediaLabel || 'LIVE GIF'}
                      </span>
                    </div>

                    <div className="absolute top-2.5 right-2.5 flex items-center gap-2.5 px-2 py-1 rounded-lg bg-black/60 backdrop-blur-md text-[10.5px] text-white/85">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3 h-3" />
                        {item.likes + (liked ? 1 : 0)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Download className="w-3 h-3" />
                        {formatCount(item.downloads)}
                      </span>
                    </div>

                    <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <FadeText className="text-sm font-bold text-white">{item.title}</FadeText>
                        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                          <FadeText as="span" className="text-[11px] text-white/75">{item.author}</FadeText>
                          {item.authorBadge && (
                            <span className="px-1.5 py-[1px] rounded bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[9px] font-extrabold tracking-wider shrink-0">
                              {item.authorBadge}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pb-0.5">
                        {item.colors.map((c, idx) => (
                          <span
                            key={idx}
                            className="w-2.5 h-2.5 rounded-full border border-white/30"
                            style={{ background: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <FadeText className="px-3 pt-2 text-[11px] text-white/55">{item.description}</FadeText>

                  <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => applyUrl(item.id, item.gifUrl, item.extraSettings)}
                      className="h-8 px-3.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {busy ? (
                        <div className="w-3 h-3 rounded-full border-2 border-current/30 border-t-current animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 fill-current" />
                      )}
                      {busy ? 'Скачиваем...' : 'Применить'}
                    </button>

                    <div className="flex items-center gap-1 text-white/55">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewItem({
                            title: item.title,
                            author: item.author,
                            mediaUrl: item.gifUrl,
                            onApply: () => applyUrl(item.id, item.gifUrl, item.extraSettings),
                          })
                        }
                        title="Предпросмотр"
                        className="p-1.5 rounded-lg hover:bg-white/12 hover:text-white cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMarketReaction(item.id, 'like')}
                        className={`p-1.5 rounded-lg hover:bg-white/12 cursor-pointer ${liked ? 'text-rose-400' : 'hover:text-white'}`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMarketReaction(item.id, 'favorite')}
                        className={`p-1.5 rounded-lg hover:bg-white/12 cursor-pointer ${faved ? 'text-amber-400' : 'hover:text-white'}`}
                      >
                        <Star className={`w-3.5 h-3.5 ${faved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* === TAB 2: LIVE INTERNET GIF + HD MP4 LOOP SEARCH (Tenor + Giphy) === */}
      {sourceTab === 'search-gifs' && (
        <section className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wider text-white/60">
              Живой поиск GIF / HD-лупов в интернете: «{gifQuery}»
            </span>
            <button
              type="button"
              onClick={() => fetchOnlineGifs(gifQuery)}
              className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] text-white/80 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${liveGifsLoading ? 'animate-spin' : ''}`} />
              Обновить
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GIF_QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setGifQuery(tag);
                  setSearchText(tag);
                  fetchOnlineGifs(tag);
                }}
                className={`px-3 py-1 rounded-full text-[11px] border transition-all cursor-pointer ${
                  gifQuery === tag
                    ? 'accent-btn border-transparent font-bold'
                    : 'bg-white/[0.07] border-white/12 text-white/75 hover:text-white hover:bg-white/[0.14]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {liveGifsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-[16/10] rounded-2xl bg-white/[0.08]" />
              ))}
            </div>
          ) : liveGifs.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-xs text-white/60">
              Ничего не найдено по запросу «{gifQuery}». Попробуйте английский запрос (например: anime night, cyberpunk, lofi).
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {liveGifs.map((item) => {
                const liked = likedSet.has(item.id);
                const faved = favSet.has(item.id);
                const busy = applyingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="perf-card rounded-2xl overflow-hidden bg-black/55 border border-white/15 hover:border-white/30 transition-colors flex flex-col group"
                  >
                    <div className="keep-light-text relative aspect-[16/9] w-full overflow-hidden bg-black">
                      {item.previewMp4 ? (
                        <VisibleVideo
                          src={item.previewMp4}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.thumb}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/25 pointer-events-none" />
                      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/60 border border-white/15 text-[10px] font-bold text-[var(--accent-primary)]">
                        {item.quality}
                      </div>
                      <div className="absolute bottom-2.5 left-3 right-3 min-w-0">
                        <FadeText className="text-xs font-bold text-white">{item.title}</FadeText>
                        <FadeText className="text-[10.5px] text-white/60">{item.author}</FadeText>
                      </div>
                    </div>

                    <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => applyUrl(item.id, item.fullUrl, { backgroundBlur: 0, backgroundDim: 22 })}
                        className="h-8 px-3.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {busy ? (
                          <div className="w-3 h-3 rounded-full border-2 border-current/30 border-t-current animate-spin" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        {busy ? 'Скачиваем...' : 'Применить'}
                      </button>

                      <div className="flex items-center gap-1 text-white/55">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              title: item.title,
                              author: item.author,
                              mediaUrl: item.previewMp4 || item.gifUrl,
                              isVideo: Boolean(item.previewMp4),
                              onApply: () => applyUrl(item.id, item.fullUrl, { backgroundBlur: 0, backgroundDim: 22 }),
                            })
                          }
                          className="p-1.5 rounded-lg hover:bg-white/12 hover:text-white cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMarketReaction(item.id, 'like')}
                          className={`p-1.5 rounded-lg hover:bg-white/12 cursor-pointer ${liked ? 'text-rose-400' : 'hover:text-white'}`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMarketReaction(item.id, 'favorite')}
                          className={`p-1.5 rounded-lg hover:bg-white/12 cursor-pointer ${faved ? 'text-amber-400' : 'hover:text-white'}`}
                        >
                          <Star className={`w-3.5 h-3.5 ${faved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* === TAB 3: WALLHAVEN 4K HD STATIC WALLPAPERS === */}
      {sourceTab === 'wallpapers' && (
        <section className="flex flex-col gap-3.5">
          <div className="flex flex-wrap gap-1.5">
            {WALLPAPER_QUICK_TAGS.map((tag) => (
              <button
                key={tag.label}
                type="button"
                onClick={() => {
                  setWpQuery(tag.q);
                  setWpCat(tag.cat);
                  setSearchText(tag.q);
                  fetchOnlineWallpapers(tag.q, tag.cat, 1, false);
                }}
                className={`px-3 py-1 rounded-full text-[11px] border cursor-pointer ${
                  wpQuery === tag.q
                    ? 'accent-btn border-transparent font-bold'
                    : 'bg-white/[0.07] border-white/12 text-white/75 hover:text-white'
                }`}
              >
                {tag.label}
              </button>
            ))}
          </div>

          {wallpapersLoading && onlineWallpapers.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-[16/10] rounded-2xl bg-white/[0.08]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {onlineWallpapers.map((item) => {
                const liked = likedSet.has(item.id);
                const faved = favSet.has(item.id);
                const busy = applyingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="perf-card rounded-2xl overflow-hidden bg-black/55 border border-white/15 hover:border-white/30 transition-colors flex flex-col group"
                  >
                    <div className="keep-light-text relative aspect-[16/9] w-full overflow-hidden bg-black">
                      <img
                        src={item.thumb}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/25 pointer-events-none" />
                      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/60 text-[10px] text-white/85">
                        {item.resolution}
                      </div>
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between">
                        <div>
                          <div className="text-xs font-bold text-white">{item.title}</div>
                          <div className="text-[10.5px] text-white/60">{item.author}</div>
                        </div>
                        <div className="flex gap-1">
                          {item.colors.slice(0, 4).map((c, idx) => (
                            <span key={idx} className="w-2 h-2 rounded-full border border-white/30" style={{ background: c }} />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => applyUrl(item.id, item.fullUrl, { backgroundBlur: 0, backgroundDim: 22 })}
                        className="h-8 px-3.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        {busy ? 'Скачиваем...' : 'Применить'}
                      </button>
                      <div className="flex items-center gap-1 text-white/55">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              title: item.title,
                              author: item.resolution,
                              mediaUrl: item.fullUrl,
                              onApply: () => applyUrl(item.id, item.fullUrl, { backgroundBlur: 0, backgroundDim: 22 }),
                            })
                          }
                          className="p-1.5 rounded-lg hover:bg-white/12 hover:text-white cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMarketReaction(item.id, 'like')}
                          className={`p-1.5 rounded-lg hover:bg-white/12 cursor-pointer ${liked ? 'text-rose-400' : ''}`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMarketReaction(item.id, 'favorite')}
                          className={`p-1.5 rounded-lg hover:bg-white/12 cursor-pointer ${faved ? 'text-amber-400' : ''}`}
                        >
                          <Star className={`w-3.5 h-3.5 ${faved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {onlineWallpapers.length > 0 && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={wallpapersLoading}
                onClick={() => fetchOnlineWallpapers(wpQuery, wpCat, wpPage + 1, true)}
                className="px-5 py-2 rounded-xl glass-pill text-xs text-white cursor-pointer"
              >
                {wallpapersLoading ? 'Загрузка...' : 'Загрузить ещё 4K обои'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* === TAB 4: MY PUBLISHED PRESETS === */}
      {sourceTab === 'mine' && (
        <section className="flex flex-col gap-3">
          {(library.userPresets || []).length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-xs text-white/60">
              Вы ещё не публиковали свои сборки. Нажмите «Опубликовать» сверху, чтобы сохранить текущий фон + шрифт + дизайн.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {(library.userPresets || []).map((preset) => {
                const isVid = /\.(mp4|webm)$/i.test(preset.wallpaperThumb || '');
                return (
                  <div
                    key={preset.id}
                    className="perf-card rounded-2xl overflow-hidden bg-black/55 border border-white/15 flex flex-col"
                  >
                    <div className="keep-light-text relative aspect-[16/9] w-full overflow-hidden bg-black">
                      {preset.wallpaperThumb ? (
                        isVid ? (
                          <VisibleVideo
                            src={apiUrl(`/api/preset-thumb/${encodeURIComponent(preset.wallpaperThumb)}`)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={apiUrl(`/api/preset-thumb/${encodeURIComponent(preset.wallpaperThumb)}`)}
                            alt={preset.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        )
                      ) : (
                        <div
                          className="w-full h-full"
                          style={{ background: `radial-gradient(circle, ${preset.settings.accentColor || '#22e568'}55, #090a10)` }}
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 min-w-0">
                        <FadeText className="text-sm font-bold text-white">{preset.name}</FadeText>
                        <FadeText className="text-[11px] text-white/65">{preset.description}</FadeText>
                      </div>
                    </div>
                    <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => applyUserPreset(preset.id)}
                        className="h-8 px-3.5 accent-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Применить
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteUserPreset(preset.id)}
                        className="p-1.5 rounded-lg text-white/55 hover:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Fullscreen Lightbox Preview (Portaled to body) */}
      {previewItem &&
        createPortal(
          <div
            onClick={() => setPreviewItem(null)}
            className="keep-light-text fixed inset-0 z-[70] bg-black/80 backdrop-blur-xl flex items-center justify-center p-6"
          >
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl ui-radius-lg overflow-hidden glass-dock flex flex-col">
              <div className="relative aspect-[16/9] w-full bg-black">
                {previewItem.isVideo ? (
                  <video src={previewItem.mediaUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                ) : (
                  <img src={previewItem.mediaUrl} alt={previewItem.title} className="w-full h-full object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <FadeText className="text-base font-bold text-white">{previewItem.title}</FadeText>
                  <FadeText className="text-xs text-white/55">{previewItem.author}</FadeText>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    previewItem.onApply();
                    setPreviewItem(null);
                  }}
                  className="h-10 px-5 accent-btn font-bold text-xs inline-flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Применить на фон
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Publish Current Theme Modal (Portaled to body) */}
      {publishOpen &&
        createPortal(
          <div
            onClick={() => setPublishOpen(false)}
            className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          >
            <form
              onSubmit={handlePublish}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md glass-dock ui-radius-lg p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Опубликовать текущую тему</h3>
                <button
                  type="button"
                  onClick={() => setPublishOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-white/75 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                value={pubName}
                onChange={(e) => setPubName(e.target.value)}
                placeholder="Название темы..."
                className="px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/18 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <input
                type="text"
                value={pubDesc}
                onChange={(e) => setPubDesc(e.target.value)}
                placeholder="Описание..."
                className="px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/18 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <input
                type="text"
                value={pubTag}
                onChange={(e) => setPubTag(e.target.value)}
                placeholder="Тег (Аниме, GIF, Неон...)"
                className="px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/18 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <button type="submit" className="h-10 accent-btn text-xs font-bold cursor-pointer">
                Сохранить в Маркет
              </button>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
