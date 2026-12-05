import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Headphones, Music2, Sparkles, X } from 'lucide-react';
import { formatDuration } from '../api';
import { EQ_PRESETS, usePlayer } from '../context/PlayerContext';
import { downloadTrackAudio } from '../utils/audioExport';
import { FadeText } from './ui/FadeText';

export const DownloadModal: React.FC = () => {
  const {
    downloadModalTrack,
    setDownloadModalTrack,
    library,
    applyAudioFxPreset,
    showToast,
  } = usePlayer();

  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [pct, setPct] = useState(0);

  if (!downloadModalTrack) return null;

  const s = library.settings;
  const isSlowed = s.playbackRate < 0.92 && s.reverbAmount > 20;
  const isSpeedUp = s.playbackRate > 1.12;
  const hasAnyFx = s.eqEnabled || Math.abs(s.playbackRate - 1) > 0.02 || s.reverbAmount > 0;

  const customEqLabel = library.customEqPresets?.find((p) => p.id === s.eqPreset)?.name;
  const fxParts = [
    Math.abs(s.playbackRate - 1) > 0.02 ? `Скорость ${s.playbackRate.toFixed(2)}x` : null,
    s.reverbAmount > 0 ? `Reverb ${s.reverbAmount}%` : null,
    s.eqEnabled ? `EQ: ${EQ_PRESETS[s.eqPreset]?.label || customEqLabel || 'Кастом'}` : null,
  ].filter(Boolean);
  const fxSummary = hasAnyFx ? fxParts.join(' · ') : 'Эффекты выключены';

  const handleDownload = async (withFx: boolean) => {
    if (busy) return;
    setBusy(true);
    setPct(10);
    setStage('Подготовка...');
    try {
      await downloadTrackAudio({
        trackId: downloadModalTrack.id,
        title: downloadModalTrack.title,
        artist: downloadModalTrack.artist,
        withFx,
        fx: {
          eqEnabled: s.eqEnabled,
          eqBands: s.eqBands,
          playbackRate: s.playbackRate,
          preservesPitch: s.preservesPitch,
          reverbAmount: s.reverbAmount,
        },
        onProgress: (st, p) => {
          setStage(st);
          setPct(p);
        },
      });
      showToast(
        withFx
          ? `Скачано с Аудио FX: ${downloadModalTrack.title}`
          : `Скачан оригинал: ${downloadModalTrack.title}`
      );
      setTimeout(() => {
        setBusy(false);
        setDownloadModalTrack(null);
      }, 400);
    } catch (err) {
      setBusy(false);
      showToast(err instanceof Error ? err.message : 'Ошибка скачивания');
    }
  };

  return createPortal(
    <div
      onClick={() => !busy && setDownloadModalTrack(null)}
      className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] glass-panel ui-radius-lg p-5 flex flex-col gap-4 animate-pop-in shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 ui-radius-btn accent-btn flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-white leading-tight">
                Скачать трек
              </h3>
              <div className="text-[11px] text-white/55 leading-tight mt-0.5">
                Оригинал или рендер с твоими Аудио FX
              </div>
            </div>
          </div>

          {!busy && (
            <button
              type="button"
              onClick={() => setDownloadModalTrack(null)}
              title="Закрыть"
              className="w-8 h-8 ui-radius-btn bg-white/10 hover:bg-white/20 border border-white/12 flex items-center justify-center text-white/80 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Track Preview Card (harmonized with ALL 6 designs & light/dark text modes!) */}
        <div className="flex items-center gap-3 p-3 ui-radius-md bg-white/[0.07] border border-white/14">
          <img
            src={downloadModalTrack.artworkSmall || downloadModalTrack.artwork}
            alt=""
            className="w-12 h-12 ui-radius-btn object-cover bg-white/10 border border-white/15 shrink-0"
          />
          <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
            <FadeText className="text-sm font-bold text-white leading-snug">
              {downloadModalTrack.title}
            </FadeText>
            <FadeText className="text-xs text-white/60 leading-snug">
              {downloadModalTrack.artist} · {formatDuration(downloadModalTrack.duration)}
            </FadeText>
          </div>
        </div>

        {/* Quick FX Selector */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[11px] text-white/70 min-w-0">
            <Headphones className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
            <FadeText as="span" className="min-w-0 flex-1">
              Аудио FX: {fxSummary}
            </FadeText>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'normal' as const, label: 'Оригинал 1.0x', active: !isSlowed && !isSpeedUp },
                { id: 'slowed' as const, label: 'Slowed + Reverb', active: isSlowed },
                { id: 'speedup' as const, label: 'Speed Up', active: isSpeedUp },
              ]
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                onClick={() => applyAudioFxPreset(preset.id)}
                className={`h-9 px-2 ui-radius-btn text-[11px] font-medium border flex items-center justify-center text-center leading-tight cursor-pointer transition-all ${
                  preset.active
                    ? 'accent-btn border-transparent font-bold'
                    : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/14 text-white/80 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Progress Bar OR Two Clean Equal-Height Download Cards (NO giant pill capsules!) */}
        {busy ? (
          <div className="flex flex-col gap-2.5 p-3.5 ui-radius-md bg-white/[0.06] border border-white/12">
            <div className="flex items-center justify-between gap-2 text-xs">
              <FadeText as="span" className="text-white/85 min-w-0 flex-1">
                {stage}
              </FadeText>
              <span className="text-[var(--accent-primary)] font-bold font-mono-tech shrink-0">
                {pct}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, background: 'var(--accent-primary)' }}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pt-0.5">
            <button
              type="button"
              onClick={() => handleDownload(false)}
              className="p-3.5 ui-radius-md bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 hover:border-white/30 text-left flex flex-col justify-between gap-2.5 cursor-pointer transition-all"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Music2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  Без FX
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[9.5px] font-mono-tech font-bold text-white/75">
                  M4A
                </span>
              </div>
              <span className="text-[11px] text-white/60 leading-snug">
                Чистый оригинал прямо с SoundCloud
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload(true)}
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--accent-contrast)',
                borderColor: 'var(--btn-border)',
                boxShadow: 'var(--btn-shadow)',
              }}
              className="p-3.5 ui-radius-md border text-left flex flex-col justify-between gap-2.5 cursor-pointer hover:brightness-105 transition-all"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  С Аудио FX
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-black/15 text-[9.5px] font-mono-tech font-bold">
                  WAV
                </span>
              </div>
              <span className="text-[11px] opacity-85 leading-snug">
                С EQ, Slowed+Reverb или Speed Up
              </span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
