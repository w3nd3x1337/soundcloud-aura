import React, { useState } from 'react';
import { ExternalLink, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

export const CaptchaModal: React.FC = () => {
  const { captchaChallenge, dismissCaptcha, openSoundCloudCaptcha } = usePlayer();
  const [verifying, setVerifying] = useState(false);

  if (!captchaChallenge) return null;

  const handleOpenVerify = async () => {
    setVerifying(true);
    try {
      await openSoundCloudCaptcha(captchaChallenge.url);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      onClick={() => !verifying && dismissCaptcha()}
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md glass-dock ui-radius-lg p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            Проверка безопасности SoundCloud
          </div>
          {!verifying && (
            <button
              type="button"
              onClick={dismissCaptcha}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-white/75 leading-relaxed">
          {captchaChallenge.message ||
            'SoundCloud временно запросил прохождение CAPTCHA (проверки «Я не робот»).'}
        </p>

        <div className="p-3 rounded-2xl bg-black/25 border border-white/12 text-[11.5px] text-white/70 leading-relaxed">
          Нажмите кнопку ниже — откроется официальное окно SoundCloud. Пройдите капчу вручную и
          просто закройте это окно: сессия автоматически сохранится в приложении.
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={verifying}
            onClick={dismissCaptcha}
            className="h-9 px-4 glass-pill text-xs text-white/80 hover:text-white cursor-pointer disabled:opacity-40"
          >
            Позже
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={handleOpenVerify}
            className="h-9 px-5 accent-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {verifying ? (
              <>
                <div className="w-3.5 h-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" />
                Ожидание проверки...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                Пройти проверку SoundCloud
                <ExternalLink className="w-3 h-3 opacity-80" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
