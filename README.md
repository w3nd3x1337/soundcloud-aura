<div align="center">

# SoundCloud Aura (Rust Edition)

**Лёгкий нативный десктопный клиент SoundCloud для Windows с glassmorphic-интерфейсом, изоляцией звука от OBS/ShadowPlay, синхронизированными текстами и «Моей волной».**

[![GitHub release](https://shields.io)](https://github.com/w3nd3x1337/soundcloud-aura/releases)
[![Built with Rust](https://shields.io)](https://rust-lang.org)

### [Скачать последнюю версию (.exe)]([https://github.com/w3nd3x1337/soundcloud-aura/releases](https://github.com/w3nd3x1337/soundcloud-aura/releases/tag/Hotfix))

</div>

---

## О проекте

**SoundCloud Aura** — быстрый и компактный десктопный клиент для **SoundCloud**, написанный на **Rust** и **WebView2** с минимальным потреблением ресурсов.

> [!TIP]
> **Совет:** Интерфейс поддерживает добавление скриншотов и демонстраций непосредственно через редактор репозитория.

---

## Основные возможности

* **Нативный Rust + WebView2** — минимальное потребление ресурсов и быстрый запуск.
* **Glassmorphic-интерфейс** — полупрозрачное окно с треем и скрытием по клавише <kbd>Alt</kbd> + <kbd>H</kbd>.
* **Изоляция звука (`WASAPI Loopback`)** — защита от записи музыки в **OBS Studio** и **NVIDIA ShadowPlay**.
* **«Моя волна» и API v2** — персональные рекомендации и получение `client_id`.
* **Синхронизированные тексты** — караоке-строки из **LRCLIB** и **Spotify**.
* **Кастомизация** — поиск GIF/MP4 анимаций (**Tenor + Giphy**) и обоев (**Wallhaven**).
* **Discord Rich Presence** — интеграция статуса прослушивания.
* **Безопасность** — глобальные клавиши, защита капчей и шифрование сессий через **Windows DPAPI**.

---

## Установка и запуск

1. Перейдите в раздел **[Releases](https://github.com/w3nd3x1337/soundcloud-aura/releases)**.
2. Скачайте файл **`SoundCloud Aura.exe`** и запустите его.

> [!NOTE]
> При первом запуске **Windows SmartScreen** может выдать предупреждение из-за отсутствия цифровой подписи: выберите **«Подробнее»** → **«Выполнить в любом случае»**.

---

## Горячие клавиши

| Комбинация | Действие |
| :--- | :--- |
| <kbd>Alt</kbd> + <kbd>H</kbd> | Быстро свернуть / развернуть окно |
| <kbd>Play/Pause</kbd> <kbd>Next</kbd> <kbd>Prev</kbd> | Глобальное управление воспроизведением |

---

<details>
<summary><b>Архитектура и сборка</b></summary>
<br>

Проект включает модули для управления окном (`tao` / `wry`), API-сервером (`axum`), интеграциями SoundCloud, Discord RPC и шифрованием (`storage.rs`).

Для сборки портативного `.exe` (требуются Windows 10/11, Node.js v18+ и Rust):

```bash
git clone https://github.com
cd soundcloud-aura
npm install && npm run build
cargo +stable-x86_64-pc-windows-msvc build --release
```

</details>

---

<div align="center">

Понравился проект? Поставьте **Star** репозиторию.

</div>
