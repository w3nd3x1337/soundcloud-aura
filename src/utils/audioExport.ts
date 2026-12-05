import { apiUrl } from '../api';
import { EQ_FREQUENCIES } from '../context/PlayerContext';

export interface ExportFxOptions {
  eqEnabled: boolean;
  eqBands: number[];
  playbackRate: number;
  preservesPitch: boolean;
  reverbAmount: number;
}

function createHallImpulse(ctx: BaseAudioContext, seconds = 2.6, decay = 2.4): AudioBuffer {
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

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuf);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuf], { type: 'audio/wav' });
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 110) || 'track';
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadTrackAudio(params: {
  trackId: number;
  title: string;
  artist: string;
  withFx: boolean;
  fx: ExportFxOptions;
  onProgress?: (stage: string, pct: number) => void;
}) {
  const { trackId, title, artist, withFx, fx, onProgress } = params;
  const baseName = sanitizeFileName(`${artist} - ${title}`);

  onProgress?.('Скачиваем аудиопоток с SoundCloud...', 20);
  const res = await fetch(
    apiUrl(`/api/tracks/${trackId}/download?name=${encodeURIComponent(baseName)}`)
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Ошибка загрузки' }));
    throw new Error(err.error || `Ошибка ${res.status}`);
  }

  const ext = res.headers.get('X-Track-Ext') || 'm4a';
  const rawBuffer = await res.arrayBuffer();

  if (!withFx) {
    onProgress?.('Сохраняем оригинал...', 100);
    const mime = ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
    triggerBlobDownload(new Blob([rawBuffer], { type: mime }), `${baseName}.${ext}`);
    return;
  }

  // Render full Audio FX (Speed/Pitch + 10-band EQ + Stereo Hall Reverb) via OfflineAudioContext!
  onProgress?.('Декодируем аудио...', 45);
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(rawBuffer.slice(0));
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  onProgress?.('Применяем Аудио FX (EQ / Speed / Reverb)...', 68);
  const rate = Math.min(1.5, Math.max(0.6, fx.playbackRate || 1.0));
  const tailSeconds = fx.reverbAmount > 0 ? 2.8 : 0.2;
  const outDuration = decoded.duration / rate + tailSeconds;
  const outLength = Math.ceil(outDuration * decoded.sampleRate);

  const offline = new OfflineAudioContext(
    Math.min(2, decoded.numberOfChannels),
    outLength,
    decoded.sampleRate
  );

  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = rate;

  // 10-band EQ chain
  let lastNode: AudioNode = source;
  EQ_FREQUENCIES.forEach((freq, idx) => {
    const filter = offline.createBiquadFilter();
    filter.type = idx === 0 ? 'lowshelf' : idx === 9 ? 'highshelf' : 'peaking';
    filter.frequency.value = freq;
    filter.Q.value = 1.25;
    filter.gain.value = fx.eqEnabled ? fx.eqBands?.[idx] || 0 : 0;
    lastNode.connect(filter);
    lastNode = filter;
  });

  // Dry / Wet Stereo Hall Reverb
  const wet = Math.min(1, Math.max(0, (fx.reverbAmount || 0) / 100));
  const dryGain = offline.createGain();
  const wetGain = offline.createGain();
  dryGain.gain.value = 1 - wet * 0.35;
  wetGain.gain.value = wet * 0.78;

  lastNode.connect(dryGain);
  dryGain.connect(offline.destination);

  if (wet > 0.01) {
    const convolver = offline.createConvolver();
    convolver.buffer = createHallImpulse(offline, 2.7, 2.3);
    lastNode.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(offline.destination);
  }

  source.start(0);
  const rendered = await offline.startRendering();

  onProgress?.('Кодируем итоговый WAV...', 92);
  const wavBlob = audioBufferToWavBlob(rendered);

  const fxTags: string[] = [];
  if (rate < 0.94 && wet > 0.15) fxTags.push('Slowed + Reverb');
  else if (rate > 1.08) fxTags.push('Speed Up');
  else if (Math.abs(rate - 1) > 0.02) fxTags.push(`${rate.toFixed(2)}x`);
  if (wet > 0.15 && !fxTags.includes('Slowed + Reverb')) fxTags.push('Reverb');
  if (fx.eqEnabled) fxTags.push('EQ');
  const suffix = fxTags.length > 0 ? ` (${fxTags.join(', ')})` : ' (FX)';

  onProgress?.('Готово!', 100);
  triggerBlobDownload(wavBlob, `${baseName}${suffix}.wav`);
}
