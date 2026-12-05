# SoundCloud Aura (Rust Edition)

Нативный десктопный клиент SoundCloud на **Rust** (WebView2 + Axum + нативный WASAPI-мост + Discord RPC + шифрование сессии Windows DPAPI) с glassmorphic-интерфейсом.

## Архитектура

- **Ядро и бэкенд (100% Rust)**:
  - `rust/desktop.rs` — нативное безрамочное прозрачное окно (`tao` + `wry` WebView2), системный трей, глобальные медиа-клавиши и `Alt+H`, встроенное окно входа и CAPTCHA SoundCloud.
  - `rust/server.rs` — встроенный `axum` API-сервер, HLS-прокси с Range-запросами, параллельная загрузка треков и вшитый статический фронтенд (`rust-embed`).
  - `rust/soundcloud.rs` — клиент SoundCloud API v2, авто-получение `client_id`, движок рекомендаций «Моя волна», профили, плейлисты и waveform.
  - `rust/storage.rs` — хранение всех данных **отдельно на диске** в `%LOCALAPPDATA%\SoundCloudAura\` (ничего не сохраняется внутри `.exe`). Токен и cookies аккаунта хранятся в отдельном файле `auth.dpapi`, зашифрованном ключом текущего пользователя Windows (**Windows DPAPI**), и никогда не попадают в `library.json` или `.exe`.
  - `rust/audio_privacy.rs` — нативный WASAPI Loopback-мост на Rust (изоляция музыки от записи NVIDIA ShadowPlay / OBS без сторонних программ и без внешнего helper-exe).
  - `rust/discord_rpc.rs` — нативный клиент Discord Rich Presence через Windows Named Pipe (`\\.\pipe\discord-ipc-*`).
  - `rust/lyrics.rs` — синхронизированные тексты песен (LRCLIB / Spotify) и верифицированные фото/видео артистов (SoundCloud + Deezer).
  - `rust/market.rs` — поиск живых HD GIF/MP4 (Tenor + Giphy) и обоев (Wallhaven).
  - `rust/app_icon.rs` — встроенные иконки приложения, конвертер PNG→ICO и обновление ярлыка Windows через COM (`IShellLinkW`).

## Сборка портативного `.exe`

```powershell
npm install
npm run build
cargo +stable-x86_64-pc-windows-msvc build --release
```

anusaaa

Готовый автономный `.exe` находится в `target/release/soundcloud-aura.exe` (копируется как `release/SoundCloud Aura.exe`). При передаче `.exe` на другой ПК передаётся чистое приложение без вашего аккаунта, лайков и настроек.
