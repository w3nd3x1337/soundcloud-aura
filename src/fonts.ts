import type { FontDisplayId } from './types';

export interface FontOption {
  id: FontDisplayId;
  name: string;
  style: string;
  sample: string;
  family: string;
}

const GOOGLE_FONT_SPECS: Record<string, string> = {
  cormorant: 'Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500',
  dela: 'Dela+Gothic+One',
  exo2: 'Exo+2:wght@400;500;600;700;800',
  geologica: 'Geologica:wght@400;500;600;700',
  golos: 'Golos+Text:wght@400;500;600;700',
  jetbrains: 'JetBrains+Mono:wght@400;500;600;700',
  jura: 'Jura:wght@400;600;700',
  manrope: 'Manrope:wght@400;500;600;700;800',
  onest: 'Onest:wght@300;400;500;600;700',
  philosopher: 'Philosopher:wght@400;700',
  pixelify: 'Pixelify+Sans:wght@400;500;600;700',
  'press-start': 'Press+Start+2P',
  'rubik-dirt': 'Rubik+Dirt',
  'rubik-glitch': 'Rubik+Glitch',
  russo: 'Russo+One',
  shantell: 'Shantell+Sans:wght@400;600;700',
  stalinist: 'Stalinist+One',
  tektur: 'Tektur:wght@500;600;700;800',
  unbounded: 'Unbounded:wght@400;500;600;700;800',
};

const loadedFonts = new Set<string>();
let allLoaded = false;

/** Loads only the active Google Font on-demand so Chromium doesn't keep 19 unused font families in RAM. */
export function ensureGoogleFontLoaded(fontId?: string) {
  if (!fontId || typeof document === 'undefined') return;
  if (allLoaded || loadedFonts.has(fontId)) return;
  const spec = GOOGLE_FONT_SPECS[fontId];
  if (!spec) return;
  loadedFonts.add(fontId);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
  link.dataset.auraFont = fontId;
  document.head.appendChild(link);
}

/** Loads remaining Google Fonts when user opens the Fonts picker so every preview tile renders accurately. */
export function loadAllGoogleFonts() {
  if (allLoaded || typeof document === 'undefined') return;
  allLoaded = true;
  const missing = Object.entries(GOOGLE_FONT_SPECS)
    .filter(([id]) => !loadedFonts.has(id))
    .map(([id, spec]) => {
      loadedFonts.add(id);
      return `family=${spec}`;
    });
  if (missing.length === 0) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${missing.join('&')}&display=swap`;
  link.dataset.auraFont = 'all';
  document.head.appendChild(link);
}

// 20 Verified Native Cyrillic + Latin Fonts (used for BOTH titles AND UI/menu!)
export const ALL_FONTS: FontOption[] = [
  { id: 'minecraft', name: 'Minecraft', style: 'Майнкрафт', sample: 'МАЙНКРАФТ · ТРЕК 2026', family: "'Minecraft', monospace" },
  { id: 'tektur', name: 'Tektur', style: 'Техно-геометрия', sample: 'ПОРШЕ · BABY MELO', family: "'Tektur', sans-serif" },
  { id: 'unbounded', name: 'Unbounded', style: 'Широкий неон', sample: 'АУРА ЗВУКА · 2026', family: "'Unbounded', sans-serif" },
  { id: 'pixelify', name: 'Pixelify Sans', style: 'HD Пиксель', sample: 'ПИКСЕЛЬНЫЙ ВАЙБ', family: "'Pixelify Sans', monospace" },
  { id: 'press-start', name: 'Press Start 2P', style: '8-Bit Аркада', sample: 'RETRO PLAY', family: "'Press Start 2P', monospace" },
  { id: 'dela', name: 'Dela Gothic One', style: 'Японский стрит', sample: 'ТОКИЙСКИЙ ГУЛЬ', family: "'Dela Gothic One', sans-serif" },
  { id: 'rubik-glitch', name: 'Rubik Glitch', style: 'Глитч / Phonk', sample: 'PHONK DRIFT 808', family: "'Rubik Glitch', sans-serif" },
  { id: 'rubik-dirt', name: 'Rubik Dirt', style: 'Гранж / Стрит', sample: 'АНДЕРГРАУНД СК', family: "'Rubik Dirt', sans-serif" },
  { id: 'russo', name: 'Russo One', style: 'Мощный гротеск', sample: 'МОЯ ВОЛНА · СК', family: "'Russo One', sans-serif" },
  { id: 'stalinist', name: 'Stalinist One', style: 'Ультра-широкий', sample: 'CYBER BASS', family: "'Stalinist One', sans-serif" },
  { id: 'exo2', name: 'Exo 2', style: 'Футуризм', sample: 'Ночной дрифт · 160K', family: "'Exo 2', sans-serif" },
  { id: 'jura', name: 'Jura', style: 'Кибер-техно', sample: 'Чистый звук 2026', family: "'Jura', sans-serif" },
  { id: 'golos', name: 'Golos Text', style: 'Нео-гротеск', sample: 'Современный плеер', family: "'Golos Text', sans-serif" },
  { id: 'onest', name: 'Onest', style: 'Идеальный UI', sample: 'Минимализм и стекло', family: "'Onest', sans-serif" },
  { id: 'manrope', name: 'Manrope', style: 'Геометрия', sample: 'Лёгкий интерфейс', family: "'Manrope', sans-serif" },
  { id: 'geologica', name: 'Geologica', style: 'Архитектура', sample: 'Премиальный стиль', family: "'Geologica', sans-serif" },
  { id: 'shantell', name: 'Shantell Sans', style: 'Живой маркер', sample: 'Уютный вечерний сет', family: "'Shantell Sans', cursive" },
  { id: 'philosopher', name: 'Philosopher', style: 'Острая антиква', sample: 'Ночная эстетика', family: "'Philosopher', serif" },
  { id: 'cormorant', name: 'Cormorant', style: 'Люкс-классика', sample: 'Эстетика винила', family: "'Cormorant Garamond', serif" },
  { id: 'jetbrains', name: 'JetBrains Mono', style: 'Терминал', sample: '01:42 // STREAM', family: "'JetBrains Mono', monospace" },
];
