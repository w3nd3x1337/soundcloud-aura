import React from 'react';
import {
  Check,
  ExternalLink,
  Gamepad2,
  Link2,
  Radio,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { AuraSwitch } from './ui/AuraSwitch';
import { FadeText } from './ui/FadeText';

const RPC_ICON_OPTIONS: { id: string; label: string; url?: string }[] = [
  { id: 'artwork', label: 'Обложка трека' },
  { id: 'soundcloud', label: 'SoundCloud', url: 'https://cdn-icons-png.flaticon.com/512/145/145809.png' },
  { id: 'aura', label: 'Музыка / Aura', url: 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png' },
  { id: 'vinyl', label: 'Винил', url: 'https://cdn-icons-png.flaticon.com/512/1029/1029183.png' },
  { id: 'headphones', label: 'Наушники', url: 'https://cdn-icons-png.flaticon.com/512/27/27130.png' },
  { id: 'fire', label: 'Огонь', url: 'https://cdn-icons-png.flaticon.com/512/785/785116.png' },
  { id: 'moon', label: 'Луна', url: 'https://cdn-icons-png.flaticon.com/512/1823/1823397.png' },
  { id: 'star', label: 'Звезда', url: 'https://cdn-icons-png.flaticon.com/512/1828/1828884.png' },
  { id: 'crown', label: 'Корона', url: 'https://cdn-icons-png.flaticon.com/512/6941/6941697.png' },
  { id: 'skull', label: 'Phonk Череп', url: 'https://cdn-icons-png.flaticon.com/512/2377/2377810.png' },
  { id: 'wave', label: 'Волна', url: 'https://cdn-icons-png.flaticon.com/512/651/651717.png' },
  { id: 'custom', label: 'Свой URL' },
  { id: 'none', label: 'Скрыть' },
];

const SMALL_ICON_OPTIONS = [
  { id: 'status', label: 'Play / Pause авто', url: 'https://cdn-icons-png.flaticon.com/512/727/727245.png' },
  ...RPC_ICON_OPTIONS.filter((i) => i.id !== 'artwork'),
];

const VARS = ['{title}', '{artist}', '{genre}', '{quality}', '{fx}'];

export const DiscordRpcSettings: React.FC = () => {
  const { library, currentTrack, isPlaying, streamQuality, rpcStatus, updateRpcConfig, reconnectRpc } =
    usePlayer();
  const rpc = library.settings.rpc;

  const previewTitle = currentTrack?.title || 'ПОРШЕ';
  const previewArtist = currentTrack?.artist || 'Baby Melo';
  const previewFx =
    library.settings.playbackRate < 0.92 && library.settings.reverbAmount > 20
      ? 'Slowed + Reverb'
      : library.settings.playbackRate > 1.12
        ? 'Speed Up'
        : 'Original';

  const formatPreview = (tpl: string) =>
    (tpl || '')
      .replace(/\{title\}/gi, previewTitle)
      .replace(/\{artist\}/gi, previewArtist)
      .replace(/\{genre\}/gi, currentTrack?.genre || 'Hip-Hop')
      .replace(/\{quality\}/gi, streamQuality || 'AAC 160K')
      .replace(/\{fx\}/gi, previewFx);

  const resolvedLargeImg =
    rpc.largeIcon === 'artwork'
      ? currentTrack?.artwork || RPC_ICON_OPTIONS[1].url
      : rpc.largeIcon === 'custom'
        ? rpc.customLargeIconUrl
        : RPC_ICON_OPTIONS.find((x) => x.id === rpc.largeIcon)?.url;

  const resolvedSmallImg =
    rpc.smallIcon === 'status'
      ? isPlaying
        ? 'https://cdn-icons-png.flaticon.com/512/727/727245.png'
        : 'https://cdn-icons-png.flaticon.com/512/2920/2920686.png'
      : rpc.smallIcon === 'custom'
        ? rpc.customSmallIconUrl
        : SMALL_ICON_OPTIONS.find((x) => x.id === rpc.smallIcon)?.url;

  const activityLabel =
    rpc.activityType === 2
      ? 'СЛУШАЕТ'
      : rpc.activityType === 3
        ? 'СМОТРИТ'
        : 'ИГРАЕТ В';

  return (
    <div className="flex flex-col gap-6 max-w-4xl pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="title-dynamic text-2xl font-bold text-white">Кастомный Discord RPC</h1>
          <p className="text-xs text-white/60 mt-1">
            Показывай играющий трек, кастомный текст, иконки, прогресс-бар и кнопки в своём профиле Discord
          </p>
        </div>

        <div
          onClick={() => updateRpcConfig({ enabled: !rpc.enabled })}
          className="inline-flex items-center gap-3 px-4 py-2 rounded-xl glass-panel cursor-pointer select-none"
        >
          <span className="text-xs font-bold text-white">
            {rpc.enabled ? 'RPC Включён' : 'RPC Выключен'}
          </span>
          <AuraSwitch
            checked={rpc.enabled}
            onChange={(checked) => updateRpcConfig({ enabled: checked })}
          />
        </div>
      </div>

      {/* Live Discord Profile Card Preview + Connection Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Authentic Discord Mini Profile Card Preview */}
        <div className="keep-light-text lg:col-span-7 rounded-2xl bg-[#111214] border border-white/15 p-4 flex flex-col gap-3 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold tracking-wider text-white/60 uppercase">
              {activityLabel} · ПРЕДПРОСМОТР DISCORD
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              {rpcStatus?.connected ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400 font-semibold">
                    {rpcStatus.discordUser?.username || 'Подключено'}
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-white/40" />
                  <span className="text-white/50">
                    {rpc.enabled ? rpcStatus?.lastError || 'Ожидание Discord...' : 'Выключено'}
                  </span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="relative w-[72px] h-[72px] shrink-0">
              {rpc.largeIcon !== 'none' && resolvedLargeImg ? (
                <img
                  src={resolvedLargeImg}
                  alt=""
                  className="w-full h-full rounded-xl object-cover bg-white/10 border border-white/10"
                />
              ) : (
                <div className="w-full h-full rounded-xl bg-white/10 flex items-center justify-center">
                  <Radio className="w-7 h-7 text-white/40" />
                </div>
              )}

              {rpc.smallIcon !== 'none' && resolvedSmallImg && (
                <div className="absolute -right-1.5 -bottom-1.5 w-6 h-6 rounded-full bg-[#111214] p-0.5 border border-white/15">
                  <img
                    src={resolvedSmallImg}
                    alt=""
                    className="w-full h-full rounded-full object-cover bg-white/15"
                  />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <FadeText className="text-sm font-bold text-white">
                {formatPreview(rpc.detailsTemplate || '{title}')}
              </FadeText>
              <FadeText className="text-xs text-white/75 mt-0.5">
                {formatPreview(rpc.stateTemplate || '{artist}')}
              </FadeText>
              {rpc.largeTextTemplate && (
                <FadeText className="text-[11px] text-white/50 mt-0.5">
                  {formatPreview(rpc.largeTextTemplate)}
                </FadeText>
              )}
              {rpc.showTimestamps && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[10px] text-white/60">01:14</span>
                  <div className="flex-1 h-1 rounded-full bg-white/15 overflow-hidden">
                    <div className="w-[46%] h-full bg-white rounded-full" />
                  </div>
                  <span className="text-[10px] text-white/60">02:41</span>
                </div>
              )}
            </div>
          </div>

          {(rpc.button1Enabled || rpc.button2Enabled) && (
            <div className="flex flex-col gap-1.5 pt-1">
              {rpc.button1Enabled && (
                <div className="h-8 rounded-md bg-[#2b2d31] text-white/90 text-xs font-medium flex items-center justify-center gap-1.5">
                  {rpc.button1Label || 'Слушать на SoundCloud'}
                </div>
              )}
              {rpc.button2Enabled && rpc.button2Label && (
                <div className="h-8 rounded-md bg-[#2b2d31] text-white/90 text-xs font-medium flex items-center justify-center gap-1.5">
                  {rpc.button2Label}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Connection & Discord Application ID */}
        <div className="lg:col-span-5 glass-panel ui-radius-lg p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Gamepad2 className="w-4 h-4 text-[var(--accent-primary)]" />
              Discord Application ID
            </div>
            <input
              type="text"
              value={rpc.clientId}
              onChange={(e) => updateRpcConfig({ clientId: e.target.value })}
              placeholder="802958833214423081"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <p className="text-[11px] text-white/55 leading-relaxed">
              По умолчанию используется официальный ID <b>SoundCloud</b> (<b>802958833214423081</b>). Чтобы задать{' '}
              <b>своё имя приложения</b>, создай приложение на{' '}
              <a
                href="https://discord.com/developers/applications"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--accent-primary)] hover:underline inline-flex items-center gap-0.5"
              >
                Discord Portal <ExternalLink className="w-2.5 h-2.5" />
              </a>{' '}
              и вставь его Application ID сюда.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => reconnectRpc()}
              className="h-9 accent-btn text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Переподключить Discord RPC
            </button>
            {rpc.clientId !== '802958833214423081' && (
              <button
                type="button"
                onClick={async () => {
                  await updateRpcConfig({ clientId: '802958833214423081', enabled: true });
                  await reconnectRpc();
                }}
                className="h-8 glass-pill text-[11px] text-white/80 hover:text-white cursor-pointer"
              >
                Сбросить ID на SoundCloud (802958833214423081)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Activity Type & Custom Text Templates */}
      <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white">Текст и тип активности</h2>
          <div className="flex gap-1.5">
            {(
              [
                { id: 2, label: 'Слушает (Listening)' },
                { id: 0, label: 'Играет (Playing)' },
                { id: 3, label: 'Смотрит (Watching)' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => updateRpcConfig({ activityType: t.id })}
                className={`px-3 py-1 rounded-lg text-xs border cursor-pointer ${
                  rpc.activityType === t.id
                    ? 'accent-btn border-transparent font-bold'
                    : 'bg-black/25 border-white/12 text-white/75'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-white/55">
          <span>Переменные:</span>
          {VARS.map((v) => (
            <span key={v} className="px-2 py-0.5 rounded bg-white/10 text-[var(--accent-primary)]">
              {v}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-white/70">Строка 1 (Details)</span>
            <input
              type="text"
              value={rpc.detailsTemplate}
              onChange={(e) => updateRpcConfig({ detailsTemplate: e.target.value })}
              className="px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-white/70">Строка 2 (State)</span>
            <input
              type="text"
              value={rpc.stateTemplate}
              onChange={(e) => updateRpcConfig({ stateTemplate: e.target.value })}
              className="px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-white/70">Подсказка большой иконки</span>
            <input
              type="text"
              value={rpc.largeTextTemplate}
              onChange={(e) => updateRpcConfig({ largeTextTemplate: e.target.value })}
              className="px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-white/70">Подсказка малой иконки</span>
            <input
              type="text"
              value={rpc.smallTextTemplate}
              onChange={(e) => updateRpcConfig({ smallTextTemplate: e.target.value })}
              className="px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {[
            { key: 'showTimestamps' as const, label: 'Прогресс-бар времени' },
            { key: 'showWhenPaused' as const, label: 'Показывать на паузе' },
            { key: 'showWhenIdle' as const, label: 'Показывать без трека' },
          ].map((item) => (
            <div
              key={item.key}
              onClick={() => updateRpcConfig({ [item.key]: !rpc[item.key] })}
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-black/25 border border-white/10 text-xs text-white/85 cursor-pointer select-none"
            >
              <FadeText as="span" className="flex-1 min-w-0">{item.label}</FadeText>
              <AuraSwitch
                size="sm"
                checked={rpc[item.key]}
                onChange={(checked) => updateRpcConfig({ [item.key]: checked })}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Large & Small Icon Pickers */}
      <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-5">
        <div>
          <h2 className="text-sm font-bold text-white mb-2.5">Большая иконка (Large Image)</h2>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2">
            {RPC_ICON_OPTIONS.map((opt) => {
              const active = rpc.largeIcon === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateRpcConfig({ largeIcon: opt.id })}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 text-[10.5px] cursor-pointer transition-all ${
                    active
                      ? 'bg-white/18 border-[var(--accent-primary)] text-white font-bold glow-active'
                      : 'bg-black/25 border-white/10 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center overflow-hidden">
                    {opt.url ? (
                      <img src={opt.url} alt="" className="w-6 h-6 object-contain" />
                    ) : opt.id === 'artwork' && currentTrack?.artworkSmall ? (
                      <img src={currentTrack.artworkSmall} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-white/60" />
                    )}
                  </div>
                  <FadeText as="span" className="w-full text-center">{opt.label}</FadeText>
                </button>
              );
            })}
          </div>
          {rpc.largeIcon === 'custom' && (
            <input
              type="url"
              value={rpc.customLargeIconUrl}
              onChange={(e) => updateRpcConfig({ customLargeIconUrl: e.target.value })}
              placeholder="https://... (прямая ссылка на картинку или GIF)"
              className="mt-2.5 w-full px-3 py-2 rounded-xl bg-black/40 border border-white/18 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
          )}
        </div>

        <div>
          <h2 className="text-sm font-bold text-white mb-2.5">Малая иконка-значок (Small Image)</h2>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2">
            {SMALL_ICON_OPTIONS.map((opt) => {
              const active = rpc.smallIcon === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateRpcConfig({ smallIcon: opt.id })}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 text-[10.5px] cursor-pointer transition-all ${
                    active
                      ? 'bg-white/18 border-[var(--accent-primary)] text-white font-bold glow-active'
                      : 'bg-black/25 border-white/10 text-white/70 hover:bg-white/10'
                  }`}
                >
                  <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center overflow-hidden">
                    {opt.url ? (
                      <img src={opt.url} alt="" className="w-5 h-5 object-contain" />
                    ) : (
                      <Check className="w-3 h-3 text-white/60" />
                    )}
                  </div>
                  <FadeText as="span" className="w-full text-center">{opt.label}</FadeText>
                </button>
              );
            })}
          </div>
          {rpc.smallIcon === 'custom' && (
            <input
              type="url"
              value={rpc.customSmallIconUrl}
              onChange={(e) => updateRpcConfig({ customSmallIconUrl: e.target.value })}
              placeholder="https://... (ссылка на маленькую иконку)"
              className="mt-2.5 w-full px-3 py-2 rounded-xl bg-black/40 border border-white/18 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
            />
          )}
        </div>
      </section>

      {/* Custom Profile Buttons */}
      <section className="glass-panel ui-radius-lg p-5 flex flex-col gap-3.5">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Link2 className="w-4 h-4 text-[var(--accent-primary)]" />
          Кнопки в профиле Discord (до 2 шт.)
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 items-center">
          <div
            onClick={() => updateRpcConfig({ button1Enabled: !rpc.button1Enabled })}
            className="inline-flex items-center gap-2.5 text-xs text-white/85 shrink-0 cursor-pointer select-none"
          >
            <AuraSwitch
              size="sm"
              checked={rpc.button1Enabled}
              onChange={(checked) => updateRpcConfig({ button1Enabled: checked })}
            />
            <span>Кнопка 1 (ссылка на трек)</span>
          </div>
          <input
            type="text"
            value={rpc.button1Label}
            onChange={(e) => updateRpcConfig({ button1Label: e.target.value })}
            placeholder="Слушать на SoundCloud"
            className="flex-1 w-full px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div
            onClick={() => updateRpcConfig({ button2Enabled: !rpc.button2Enabled })}
            className="sm:col-span-3 inline-flex items-center gap-2.5 text-xs text-white/85 cursor-pointer select-none"
          >
            <AuraSwitch
              size="sm"
              checked={rpc.button2Enabled}
              onChange={(checked) => updateRpcConfig({ button2Enabled: checked })}
            />
            <span>Кнопка 2 (своя)</span>
          </div>
          <input
            type="text"
            value={rpc.button2Label}
            onChange={(e) => updateRpcConfig({ button2Label: e.target.value })}
            placeholder="Текст кнопки (напр. Мой ТГ)"
            className="sm:col-span-4 px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
          />
          <input
            type="url"
            value={rpc.button2Url}
            onChange={(e) => updateRpcConfig({ button2Url: e.target.value })}
            placeholder="https://t.me/..."
            className="sm:col-span-5 px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
      </section>
    </div>
  );
};
