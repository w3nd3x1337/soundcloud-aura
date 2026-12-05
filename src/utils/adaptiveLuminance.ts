/**
 * Samples average perceived brightness (0..1) of an image or video wallpaper URL
 * adjusted for the user's backgroundDim slider, returning 'dark' text for bright
 * backgrounds and 'light' text for dark backgrounds.
 */
export async function detectImageLuminance(
  src: string,
  isVideo: boolean
): Promise<number | null> {
  if (!src) return null;

  const sampleCanvas = (source: CanvasImageSource): number | null => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 24;
      canvas.height = 24;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(source, 0, 0, 24, 24);
      const data = ctx.getImageData(0, 0, 24, 24).data;
      let sum = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        sum += lum;
      }
      return pixels > 0 ? sum / pixels : null;
    } catch {
      return null;
    }
  };

  if (isVideo) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.src = src;
      const done = (val: number | null) => {
        video.src = '';
        resolve(val);
      };
      const timer = window.setTimeout(() => done(null), 3000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        done(sampleCanvas(video));
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        done(null);
      };
    });
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(sampleCanvas(img));
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

export function resolveTextTone(
  rawLuminance: number | null,
  backgroundDimPercent: number
): 'light' | 'dark' {
  if (rawLuminance === null) return 'light';
  const dimFactor = 1 - Math.min(0.85, Math.max(0, backgroundDimPercent / 100));
  const effectiveBrightness = rawLuminance * dimFactor;
  // If effective background brightness is light (> 0.56), use dark/black text
  return effectiveBrightness > 0.56 ? 'dark' : 'light';
}
