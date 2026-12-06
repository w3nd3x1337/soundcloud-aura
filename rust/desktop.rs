use crate::app_icon::{load_ico_rgba, resolve_startup_icon_path};
use crate::server::AppState;
use crate::storage::{clear_auth_session, data_dir, webview_profile_dir};
use global_hotkey::hotkey::{Code, HotKey, Modifiers};
use global_hotkey::{GlobalHotKeyEvent, GlobalHotKeyManager, HotKeyState};
use muda::{Menu, MenuEvent, MenuId, MenuItem, PredefinedMenuItem};
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy, EventLoopWindowTarget};
use tao::window::{Icon as TaoIcon, Window, WindowBuilder, WindowId};
use tray_icon::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use wry::{
    MemoryUsageLevel, NewWindowResponse, PageLoadEvent, WebContext, WebView, WebViewBuilder,
};

#[cfg(windows)]
use tao::platform::windows::{WindowBuilderExtWindows, WindowExtWindows};
#[cfg(windows)]
use wry::{Theme, WebViewBuilderExtWindows, WebViewExtWindows};

static ALLOWED_VERIFY_URL_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)^https://([a-z0-9-]+\.)?(soundcloud\.com|captcha-delivery\.com)").unwrap()
});

#[derive(Debug)]
enum UserEvent {
    Ipc(String),
    ToggleVisibility,
    MediaKey(&'static str),
    OpenDataFolder,
    Quit,
    PollAuthCookies,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum AuthPopupKind {
    Login,
    Verify,
}

struct ActiveAuthPopup {
    kind: AuthPopupKind,
    req_id: u64,
    window: Window,
    webview: WebView,
    stop_poller: Arc<AtomicBool>,
}

const INIT_BRIDGE_JS: &str = r#"
(function () {
  if (window.__auraRustBridgeInstalled) return;
  window.__auraRustBridgeInstalled = true;

  // Transparent outer canvas so rounded frameless window corners stay crisp
  try {
    document.documentElement.style.background = 'transparent';
    if (document.body) document.body.style.background = 'transparent';
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.background = 'transparent';
      if (document.body) document.body.style.background = 'transparent';
    });
  } catch {}

  let nextReqId = 1;
  const pending = new Map();
  const maxListeners = new Set();
  const mediaListeners = new Set();

  function post(payload) {
    try {
      window.ipc.postMessage(JSON.stringify(payload));
    } catch {}
  }

  function invoke(cmd, args) {
    return new Promise((resolve) => {
      const id = nextReqId++;
      pending.set(id, resolve);
      post({ cmd, id, args: args || {} });
    });
  }

  window.__auraNativeResolve = function (id, result) {
    const fn = pending.get(id);
    if (fn) {
      pending.delete(id);
      fn(result);
    }
  };

  window.__auraNativeEvent = function (type, payload) {
    if (type === 'window-maximized') {
      const isMax = Boolean(payload);
      maxListeners.forEach((cb) => {
        try { cb(isMax); } catch {}
      });
    } else if (type === 'media-key') {
      mediaListeners.forEach((cb) => {
        try { cb(String(payload || '')); } catch {}
      });
    }
  };

  const api = {
    isElectron: true,
    isRustNative: true,
    minimize: () => post({ cmd: 'minimize' }),
    maximize: () => post({ cmd: 'maximize' }),
    close: () => post({ cmd: 'close' }),
    hideToTray: () => post({ cmd: 'hide-to-tray' }),
    openDataDir: () => post({ cmd: 'open-data-dir' }),
    soundcloudLogin: () => invoke('soundcloud-login', {}),
    soundcloudVerify: (targetUrl) => invoke('soundcloud-verify', { targetUrl: targetUrl || '' }),
    soundcloudLogout: () => invoke('soundcloud-logout', {}),
    setAppIcon: (icoPath) => invoke('set-app-icon', { icoPath: icoPath || '' }),
    setContentProtection: (enabled) => invoke('set-content-protection', { enabled: Boolean(enabled) }),
    onWindowMaximized: (cb) => {
      if (typeof cb === 'function') maxListeners.add(cb);
      return () => maxListeners.delete(cb);
    },
    onMediaKey: (cb) => {
      if (typeof cb === 'function') mediaListeners.add(cb);
      return () => mediaListeners.delete(cb);
    },
  };

  window.electronAPI = api;
  window.auraNative = api;

  // Native frameless window dragging for elements inside `.app-drag` (excluding `.app-no-drag` & controls)
  function isDraggableTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    if (!target.closest('.app-drag')) return false;
    if (target.closest('.app-no-drag, button, a, input, textarea, select, [role="button"]')) {
      return false;
    }
    return true;
  }

  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (isDraggableTarget(e.target)) {
      if (e.detail >= 2) {
        post({ cmd: 'maximize' });
      } else {
        post({ cmd: 'drag-window' });
      }
    }
  }, true);
})();
"#;

fn load_tao_icon(path: &Path) -> Option<TaoIcon> {
    let (rgba, w, h) = load_ico_rgba(path)?;
    TaoIcon::from_rgba(rgba, w, h).ok()
}

fn load_tray_icon(path: &Path) -> Option<tray_icon::Icon> {
    let (rgba, w, h) = load_ico_rgba(path)?;
    tray_icon::Icon::from_rgba(rgba, w, h).ok()
}

#[cfg(windows)]
fn open_external_url(url: &str) {
    let owned = url.to_string();
    std::thread::spawn(move || {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        use windows_core::PCWSTR;

        let op: Vec<u16> = "open\0".encode_utf16().collect();
        let target: Vec<u16> = owned.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let _ = ShellExecuteW(
                None,
                PCWSTR(op.as_ptr()),
                PCWSTR(target.as_ptr()),
                PCWSTR::null(),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            );
        }
    });
}

#[cfg(windows)]
fn is_left_mouse_button_down() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 }
}

#[cfg(not(windows))]
fn is_left_mouse_button_down() -> bool {
    true
}

#[cfg(not(windows))]
fn open_external_url(_url: &str) {}

#[cfg(windows)]
fn configure_windows_window(window: &Window) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmEnableBlurBehindWindow, DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE,
        DWMWCP_DONOTROUND, DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND,
    };
    use windows::Win32::Graphics::Gdi::{CreateRectRgn, DeleteObject};
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowDisplayAffinity, WDA_NONE};

    let hwnd = HWND(window.hwnd() as *mut core::ffi::c_void);
    unsafe {
        // Keep WDA_NONE so NVIDIA ShadowPlay / GeForce Experience recording is NEVER disabled!
        let _ = SetWindowDisplayAffinity(hwnd, WDA_NONE);

        // Disable Windows 11 DWM rectangular/8px frame rounding so per-pixel WebView2 alpha
        // renders the exact CSS --window-radius corners with ZERO white artifacts!
        let pref = DWMWCP_DONOTROUND;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &pref as *const _ as *const core::ffi::c_void,
            std::mem::size_of_val(&pref) as u32,
        );

        // Ensure pure per-pixel alpha transparency (empty blur region)
        let region = CreateRectRgn(0, 0, -1, -1);
        let bb = DWM_BLURBEHIND {
            dwFlags: DWM_BB_ENABLE | DWM_BB_BLURREGION,
            fEnable: true.into(),
            hRgnBlur: region,
            fTransitionOnMaximized: false.into(),
        };
        let _ = DwmEnableBlurBehindWindow(hwnd, &bb);
        let _ = DeleteObject(region.into());
    }
}

#[cfg(not(windows))]
fn configure_windows_window(_window: &Window) {}

#[cfg(windows)]
fn configure_main_webview(webview: &WebView) -> u32 {
    use webview2_com::PermissionRequestedEventHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2, ICoreWebView2PermissionRequestedEventArgs, ICoreWebView2Settings4,
        ICoreWebView2Settings5, ICoreWebView2Settings6, ICoreWebView2Settings9,
        COREWEBVIEW2_PERMISSION_STATE_ALLOW,
    };
    use windows_core::Interface;

    let mut browser_pid: u32 = 0;
    unsafe {
        let controller = webview.controller();
        if let Ok(core) = controller.CoreWebView2() {
            let _ = core.BrowserProcessId(&mut browser_pid);

            let mut token = 0i64;
            let handler = PermissionRequestedEventHandler::create(Box::new(
                move |_sender: Option<ICoreWebView2>,
                      args: Option<ICoreWebView2PermissionRequestedEventArgs>| {
                    if let Some(args) = args {
                        let _ = args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW);
                    }
                    Ok(())
                },
            ));
            let _ = core.add_PermissionRequested(&handler, &mut token);

            // Disable unused browser chrome / autofill features to cut memory & overhead
            if let Ok(settings) = core.Settings() {
                let _ = settings.SetIsStatusBarEnabled(false);
                let _ = settings.SetIsBuiltInErrorPageEnabled(false);
                let _ = settings.SetAreDefaultContextMenusEnabled(false);
                if let Ok(s4) = settings.cast::<ICoreWebView2Settings4>() {
                    let _ = s4.SetIsGeneralAutofillEnabled(false);
                    let _ = s4.SetIsPasswordAutosaveEnabled(false);
                }
                if let Ok(s5) = settings.cast::<ICoreWebView2Settings5>() {
                    let _ = s5.SetIsPinchZoomEnabled(false);
                }
                if let Ok(s6) = settings.cast::<ICoreWebView2Settings6>() {
                    let _ = s6.SetIsSwipeNavigationEnabled(false);
                }
                // CRITICAL: Disable WebView2's buggy non-client drag-region tracker!
                // Otherwise every animation frame (beat-reactive / visualizer @ 180Hz) spams
                // UpdateDraggableRegions IPC into the Rust main Win32 thread -> 65% kernel CPU & AppHang!
                // Window dragging is handled cleanly via INIT_BRIDGE_JS -> `drag-window` IPC.
                if let Ok(s9) = settings.cast::<ICoreWebView2Settings9>() {
                    let _ = s9.SetIsNonClientRegionSupportEnabled(false);
                }
            }
        }
    }
    // Start at Normal while window is active & visible (zero GC jank on cursor trail / heavy views);
    // automatically switches to MemoryUsageLevel::Low when hidden, minimized, or unfocused!
    let _ = webview.set_memory_usage_level(MemoryUsageLevel::Normal);
    browser_pid
}

#[cfg(not(windows))]
fn configure_main_webview(_webview: &WebView) -> u32 {
    0
}

/// Gently trims cold working-set pages OFF the Win32 UI thread so Task Manager Memory stays ultra-low
/// without EVER blocking the Win32 message loop or freezing playback/UI!
#[cfg(windows)]
fn trim_app_memory_now(wv_browser_pid: u32) {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::ProcessStatus::K32EmptyWorkingSet;
    use windows::Win32::System::Threading::{
        GetCurrentProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA,
    };

    unsafe {
        let _ = K32EmptyWorkingSet(GetCurrentProcess());
        if wv_browser_pid == 0 {
            return;
        }
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut target_pids = vec![wv_browser_pid];
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                if entry.th32ParentProcessID == wv_browser_pid {
                    target_pids.push(entry.th32ProcessID);
                }
                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);

        for pid in target_pids {
            if let Ok(handle) = OpenProcess(
                PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                false,
                pid,
            ) {
                let _ = K32EmptyWorkingSet(handle);
                let _ = CloseHandle(handle);
            }
        }
    }
}

#[cfg(not(windows))]
fn trim_app_memory_now(_wv_browser_pid: u32) {}

fn trim_app_memory_async(wv_browser_pid: u32) {
    std::thread::spawn(move || {
        trim_app_memory_now(wv_browser_pid);
    });
}

fn collect_soundcloud_cookies(webview: &WebView) -> (String, String, bool) {
    let Ok(cookies) = webview.cookies_for_url("https://soundcloud.com") else {
        return (String::new(), String::new(), false);
    };

    let mut pairs = Vec::new();
    let mut oauth_token = String::new();
    let mut has_datadome = false;

    for c in cookies {
        let name = c.name();
        let val = c.value();
        if name.is_empty() || val.is_empty() {
            continue;
        }
        if name == "oauth_token" && val.len() > 10 {
            oauth_token = val.to_string();
        }
        if name == "datadome" && val.len() > 5 {
            has_datadome = true;
        }
        pairs.push(format!("{name}={val}"));
    }

    (pairs.join("; "), oauth_token, has_datadome)
}

fn eval_resolve_promise(main_wv: &WebView, req_id: u64, value: Value) {
    let script = format!(
        "window.__auraNativeResolve && window.__auraNativeResolve({}, {});",
        req_id,
        value
    );
    let _ = main_wv.evaluate_script(&script);
}

fn eval_native_event(main_wv: &WebView, event_type: &str, payload: Value) {
    let script = format!(
        "window.__auraNativeEvent && window.__auraNativeEvent({}, {});",
        json!(event_type),
        payload
    );
    let _ = main_wv.evaluate_script(&script);
}

fn open_auth_popup(
    elwt: &EventLoopWindowTarget<UserEvent>,
    proxy: &EventLoopProxy<UserEvent>,
    auth_ctx: &mut WebContext,
    kind: AuthPopupKind,
    req_id: u64,
    start_url: &str,
) -> Option<ActiveAuthPopup> {
    let (w, h, title) = match kind {
        AuthPopupKind::Login => (540.0, 720.0, "Вход в SoundCloud — AuraCloud"),
        AuthPopupKind::Verify => (
            720.0,
            780.0,
            "Проверка SoundCloud (CAPTCHA) — Пройдите проверку и закройте окно",
        ),
    };

    let icon = load_tao_icon(&resolve_startup_icon_path());
    let window = WindowBuilder::new()
        .with_title(title)
        .with_inner_size(LogicalSize::new(w, h))
        .with_window_icon(icon)
        .build(elwt)
        .ok()?;

    let proxy_load = proxy.clone();
    let mut builder = WebViewBuilder::new_with_web_context(auth_ctx)
        .with_url(start_url)
        // Standard Chrome desktop User-Agent so Google/Apple/SoundCloud OAuth never rejects WebView
        .with_user_agent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        )
        // Allow SoundCloud / Google / Apple / Facebook OAuth popup windows inside the same cookie session!
        .with_new_window_req_handler(|_url, _features| NewWindowResponse::Allow)
        .with_on_page_load_handler(move |event, _url| {
            if matches!(event, PageLoadEvent::Finished) && kind == AuthPopupKind::Login {
                let _ = proxy_load.send_event(UserEvent::PollAuthCookies);
            }
        });

    #[cfg(windows)]
    {
        builder = builder
            .with_additional_browser_args("--disable-popup-blocking")
            .with_theme(Theme::Dark);
    }

    let webview = builder.build(&window).ok()?;

    let stop_poller = Arc::new(AtomicBool::new(false));
    if kind == AuthPopupKind::Login {
        let stop_clone = Arc::clone(&stop_poller);
        let proxy_poll = proxy.clone();
        std::thread::spawn(move || {
            while !stop_clone.load(Ordering::SeqCst) {
                std::thread::sleep(Duration::from_millis(1200));
                if stop_clone.load(Ordering::SeqCst) {
                    break;
                }
                if proxy_poll.send_event(UserEvent::PollAuthCookies).is_err() {
                    break;
                }
            }
        });
    }

    Some(ActiveAuthPopup {
        kind,
        req_id,
        window,
        webview,
        stop_poller,
    })
}

pub fn run_desktop_app(app_url: String, state: AppState) {
    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();

    let startup_icon_path = resolve_startup_icon_path();
    let mut win_builder = WindowBuilder::new()
        .with_title("SoundCloud Aura")
        .with_inner_size(LogicalSize::new(1360.0, 840.0))
        .with_min_inner_size(LogicalSize::new(940.0, 620.0))
        .with_resizable(true)
        .with_decorations(false)
        .with_transparent(true)
        .with_window_icon(load_tao_icon(&startup_icon_path));

    #[cfg(windows)]
    {
        // Crucial for transparent frameless windows on Windows: disables opaque DWM non-client frame/corners!
        win_builder = win_builder.with_undecorated_shadow(false);
    }

    let main_window = win_builder
        .build(&event_loop)
        .expect("Failed to create main AuraCloud window");

    configure_windows_window(&main_window);

    let main_window_id: WindowId = main_window.id();

    let main_profile = webview_profile_dir("main");
    let auth_profile = webview_profile_dir("soundcloud-auth");
    let _ = std::fs::create_dir_all(&main_profile);
    let _ = std::fs::create_dir_all(&auth_profile);

    let mut main_web_ctx = WebContext::new(Some(main_profile));
    let mut auth_web_ctx = WebContext::new(Some(auth_profile.clone()));

    let proxy_ipc = proxy.clone();
    let mut wv_builder = WebViewBuilder::new_with_web_context(&mut main_web_ctx)
        .with_url(&app_url)
        .with_transparent(true)
        .with_autoplay(true)
        .with_devtools(cfg!(debug_assertions))
        .with_initialization_script(INIT_BRIDGE_JS)
        .with_ipc_handler(move |req| {
            let _ = proxy_ipc.send_event(UserEvent::Ipc(req.into_body()));
        })
        .with_new_window_req_handler(|url, _features| {
            if url.starts_with("http://") || url.starts_with("https://") {
                open_external_url(&url);
            }
            NewWindowResponse::Deny
        });

    #[cfg(windows)]
    {
        // Ultra-lean, rock-solid WebView2 flags: smooth GPU glassmorphism, compact GPU/JS/disk caches,
        // autoplay enabled, zero D3D11 zero-copy stalls, and all unused Edge services disabled.
        wv_builder = wv_builder
            .with_additional_browser_args(concat!(
                "--autoplay-policy=no-user-gesture-required ",
                "--enable-gpu-rasterization --force-gpu-mem-available-mb=48 ",
                "--num-raster-threads=1 --disable-gpu-shader-disk-cache ",
                "--disable-background-networking --disable-component-update ",
                "--disable-domain-reliability --disable-sync --disable-extensions ",
                "--disable-default-apps --disable-speech-api --disable-print-preview ",
                "--disable-breakpad --renderer-process-limit=1 ",
                "--disk-cache-size=8388608 --media-cache-size=8388608 ",
                "--js-flags=--max-old-space-size=128 ",
                "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,",
                "msEdgeOnDeviceTranslation,msEdgeSidebarV2,msEdgeDiscover,msEdgeShopping,",
                "Translate,MediaRouter,OptimizationHints,InterestFeedContentSuggestions"
            ))
            .with_theme(Theme::Dark);
    }

    let main_webview = wv_builder
        .build(&main_window)
        .expect("Failed to initialize WebView2");

    let _ = main_webview.set_background_color((0, 0, 0, 0));
    let wv_browser_pid = configure_main_webview(&main_webview);

    // Pure background working-set trimmer (NEVER touches the Win32 UI thread!):
    // trims cold pages after boot settles (5s) and every 15s so RAM stays ultra-low even after scrolling covers!
    let stop_trimmer = Arc::new(AtomicBool::new(false));
    {
        let stop_t = Arc::clone(&stop_trimmer);
        std::thread::spawn(move || {
            for _ in 0..5 {
                std::thread::sleep(Duration::from_secs(1));
                if stop_t.load(Ordering::SeqCst) {
                    return;
                }
            }
            trim_app_memory_now(wv_browser_pid);
            while !stop_t.load(Ordering::SeqCst) {
                for _ in 0..15 {
                    std::thread::sleep(Duration::from_secs(1));
                    if stop_t.load(Ordering::SeqCst) {
                        return;
                    }
                }
                if !stop_t.load(Ordering::SeqCst) {
                    trim_app_memory_now(wv_browser_pid);
                }
            }
        });
    }

    // =========================================================================
    // System Tray & Context Menu (muda + tray-icon)
    // =========================================================================
    let menu = Menu::new();
    let item_toggle = MenuItem::new("Показать / Скрыть окно (Alt+H)", true, None);
    let item_play = MenuItem::new("Пауза / Плей", true, None);
    let item_next = MenuItem::new("Следующий трек", true, None);
    let item_prev = MenuItem::new("Предыдущий трек", true, None);
    let item_data = MenuItem::new("Открыть папку данных на диске", true, None);
    let item_quit = MenuItem::new("Выйти из AuraCloud", true, None);

    let id_toggle: MenuId = item_toggle.id().clone();
    let id_play: MenuId = item_play.id().clone();
    let id_next: MenuId = item_next.id().clone();
    let id_prev: MenuId = item_prev.id().clone();
    let id_data: MenuId = item_data.id().clone();
    let id_quit: MenuId = item_quit.id().clone();

    let _ = menu.append(&item_toggle);
    let _ = menu.append(&PredefinedMenuItem::separator());
    let _ = menu.append(&item_play);
    let _ = menu.append(&item_next);
    let _ = menu.append(&item_prev);
    let _ = menu.append(&PredefinedMenuItem::separator());
    let _ = menu.append(&item_data);
    let _ = menu.append(&item_quit);

    let mut tray_icon: Option<TrayIcon> = load_tray_icon(&startup_icon_path).and_then(|icon| {
        TrayIconBuilder::new()
            .with_menu(Box::new(menu))
            .with_tooltip("SoundCloud Aura (Alt+H — скрыть/показать)")
            .with_icon(icon)
            .build()
            .ok()
    });

    let proxy_menu = proxy.clone();
    MenuEvent::set_event_handler(Some(Arc::new(move |event: MenuEvent| {
        if event.id == id_toggle {
            let _ = proxy_menu.send_event(UserEvent::ToggleVisibility);
        } else if event.id == id_play {
            let _ = proxy_menu.send_event(UserEvent::MediaKey("play-pause"));
        } else if event.id == id_next {
            let _ = proxy_menu.send_event(UserEvent::MediaKey("next"));
        } else if event.id == id_prev {
            let _ = proxy_menu.send_event(UserEvent::MediaKey("prev"));
        } else if event.id == id_data {
            let _ = proxy_menu.send_event(UserEvent::OpenDataFolder);
        } else if event.id == id_quit {
            let _ = proxy_menu.send_event(UserEvent::Quit);
        }
    })));

    let proxy_tray = proxy.clone();
    TrayIconEvent::set_event_handler(Some(move |event: TrayIconEvent| {
        if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
        } = event
        {
            let _ = proxy_tray.send_event(UserEvent::ToggleVisibility);
        }
    }));

    // =========================================================================
    // Global Shortcuts (Alt+H + Hardware Media Keys)
    // =========================================================================
    let hotkey_manager = GlobalHotKeyManager::new().ok();
    let hk_hide = HotKey::new(Some(Modifiers::ALT), Code::KeyH);
    let hk_play = HotKey::new(None, Code::MediaPlayPause);
    let hk_next = HotKey::new(None, Code::MediaTrackNext);
    let hk_prev = HotKey::new(None, Code::MediaTrackPrevious);

    if let Some(ref mgr) = hotkey_manager {
        let _ = mgr.register(hk_hide);
        let _ = mgr.register(hk_play);
        let _ = mgr.register(hk_next);
        let _ = mgr.register(hk_prev);
    }

    let id_hk_hide = hk_hide.id();
    let id_hk_play = hk_play.id();
    let id_hk_next = hk_next.id();
    let id_hk_prev = hk_prev.id();

    let proxy_hk = proxy.clone();
    GlobalHotKeyEvent::set_event_handler(Some(move |event: GlobalHotKeyEvent| {
        if event.state != HotKeyState::Pressed {
            return;
        }
        if event.id == id_hk_hide {
            let _ = proxy_hk.send_event(UserEvent::ToggleVisibility);
        } else if event.id == id_hk_play {
            let _ = proxy_hk.send_event(UserEvent::MediaKey("play-pause"));
        } else if event.id == id_hk_next {
            let _ = proxy_hk.send_event(UserEvent::MediaKey("next"));
        } else if event.id == id_hk_prev {
            let _ = proxy_hk.send_event(UserEvent::MediaKey("prev"));
        }
    }));

    // =========================================================================
    // Main Event Loop
    // =========================================================================
    let mut auth_popup: Option<ActiveAuthPopup> = None;
    let mut last_maximized = main_window.is_maximized();
    let mut is_low_memory = false;

    event_loop.run(move |event, elwt, control_flow| {
        *control_flow = ControlFlow::Wait;

        let shutdown_cleanup = |tray: &mut Option<TrayIcon>, popup: &mut Option<ActiveAuthPopup>| {
            stop_trimmer.store(true, Ordering::SeqCst);
            if let Some(p) = popup.take() {
                p.stop_poller.store(true, Ordering::SeqCst);
            }
            if let Some(ref mgr) = hotkey_manager {
                let _ = mgr.unregister(hk_hide);
                let _ = mgr.unregister(hk_play);
                let _ = mgr.unregister(hk_next);
                let _ = mgr.unregister(hk_prev);
            }
            state.rpc.disconnect();
            let _ = state.audio_privacy.stop_builtin_isolation();
            *tray = None;
        };

        match event {
            Event::WindowEvent {
                window_id,
                event: win_event,
                ..
            } => {
                if window_id == main_window_id {
                    match win_event {
                        WindowEvent::CloseRequested => {
                            shutdown_cleanup(&mut tray_icon, &mut auth_popup);
                            *control_flow = ControlFlow::Exit;
                        }
                        WindowEvent::Focused(true) => {
                            if is_low_memory {
                                is_low_memory = false;
                                let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Normal);
                            }
                        }
                        WindowEvent::Resized(_) => {
                            let is_max = main_window.is_maximized();
                            if is_max != last_maximized {
                                last_maximized = is_max;
                                eval_native_event(
                                    &main_webview,
                                    "window-maximized",
                                    Value::Bool(is_max),
                                );
                            }
                            if main_window.is_minimized() {
                                if !is_low_memory {
                                    is_low_memory = true;
                                    let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Low);
                                    trim_app_memory_async(wv_browser_pid);
                                }
                            } else if is_low_memory && main_window.is_visible() {
                                is_low_memory = false;
                                let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Normal);
                            }
                        }
                        _ => {}
                    }
                } else if let Some(ref popup) = auth_popup {
                    if window_id == popup.window.id() {
                        if let WindowEvent::CloseRequested = win_event {
                            if let Some(p) = auth_popup.take() {
                                p.stop_poller.store(true, Ordering::SeqCst);
                                match p.kind {
                                    AuthPopupKind::Login => {
                                        let (cookie_header, oauth_token, _) =
                                            collect_soundcloud_cookies(&p.webview);
                                        if !oauth_token.is_empty() {
                                            eval_resolve_promise(
                                                &main_webview,
                                                p.req_id,
                                                json!({
                                                    "ok": true,
                                                    "oauthToken": oauth_token,
                                                    "cookieHeader": cookie_header
                                                }),
                                            );
                                        } else {
                                            eval_resolve_promise(
                                                &main_webview,
                                                p.req_id,
                                                json!({ "ok": false, "cancelled": true }),
                                            );
                                        }
                                    }
                                    AuthPopupKind::Verify => {
                                        let (cookie_header, oauth_token, has_datadome) =
                                            collect_soundcloud_cookies(&p.webview);
                                        eval_resolve_promise(
                                            &main_webview,
                                            p.req_id,
                                            json!({
                                                "ok": true,
                                                "cookieHeader": cookie_header,
                                                "oauthToken": oauth_token,
                                                "hasDatadome": has_datadome
                                            }),
                                        );
                                    }
                                }
                                drop(p);
                            }
                        }
                    }
                }
            }

            Event::UserEvent(user_event) => match user_event {
                UserEvent::ToggleVisibility => {
                    if main_window.is_visible() {
                        main_window.set_visible(false);
                        if !is_low_memory {
                            is_low_memory = true;
                            let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Low);
                            trim_app_memory_async(wv_browser_pid);
                        }
                    } else {
                        main_window.set_visible(true);
                        main_window.set_minimized(false);
                        main_window.set_focus();
                        if is_low_memory {
                            is_low_memory = false;
                            let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Normal);
                        }
                    }
                }

                UserEvent::MediaKey(action) => {
                    eval_native_event(&main_webview, "media-key", json!(action));
                }

                UserEvent::OpenDataFolder => {
                    open_external_url(&data_dir().to_string_lossy());
                }

                UserEvent::Quit => {
                    shutdown_cleanup(&mut tray_icon, &mut auth_popup);
                    *control_flow = ControlFlow::Exit;
                }

                UserEvent::PollAuthCookies => {
                    let found = auth_popup.as_ref().and_then(|p| {
                        if p.kind != AuthPopupKind::Login {
                            return None;
                        }
                        let (cookie_header, oauth_token, _) = collect_soundcloud_cookies(&p.webview);
                        if !oauth_token.is_empty() {
                            Some((p.req_id, oauth_token, cookie_header))
                        } else {
                            None
                        }
                    });

                    if let Some((req_id, oauth_token, cookie_header)) = found {
                        if let Some(p) = auth_popup.take() {
                            p.stop_poller.store(true, Ordering::SeqCst);
                            drop(p);
                        }
                        eval_resolve_promise(
                            &main_webview,
                            req_id,
                            json!({
                                "ok": true,
                                "oauthToken": oauth_token,
                                "cookieHeader": cookie_header
                            }),
                        );
                    }
                }

                UserEvent::Ipc(raw) => {
                    let Ok(msg) = serde_json::from_str::<Value>(&raw) else {
                        return;
                    };
                    let cmd = msg.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
                    let req_id = msg.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
                    let args = msg.get("args").cloned().unwrap_or_else(|| json!({}));

                    match cmd {
                        "drag-window" => {
                            if is_left_mouse_button_down() {
                                let _ = main_window.drag_window();
                            }
                        }
                        "minimize" => {
                            main_window.set_minimized(true);
                            if !is_low_memory {
                                is_low_memory = true;
                                let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Low);
                                trim_app_memory_async(wv_browser_pid);
                            }
                        }
                        "maximize" => {
                            let next = !main_window.is_maximized();
                            main_window.set_maximized(next);
                            last_maximized = next;
                            eval_native_event(
                                &main_webview,
                                "window-maximized",
                                Value::Bool(next),
                            );
                        }
                        "close" => {
                            shutdown_cleanup(&mut tray_icon, &mut auth_popup);
                            *control_flow = ControlFlow::Exit;
                        }
                        "hide-to-tray" => {
                            main_window.set_visible(false);
                            if !is_low_memory {
                                is_low_memory = true;
                                let _ = main_webview.set_memory_usage_level(MemoryUsageLevel::Low);
                                trim_app_memory_async(wv_browser_pid);
                            }
                        }
                        "open-data-dir" => {
                            open_external_url(&data_dir().to_string_lossy());
                        }
                        "set-content-protection" => {
                            let enabled = args
                                .get("enabled")
                                .and_then(|v| v.as_bool())
                                .unwrap_or(false);
                            // ShadowPlay-safe: NEVER sets WDA_EXCLUDEFROMCAPTURE; only toggles taskbar!
                            #[cfg(windows)]
                            let _ = main_window.set_skip_taskbar(enabled);
                            eval_resolve_promise(
                                &main_webview,
                                req_id,
                                json!({ "ok": true, "enabled": enabled }),
                            );
                        }
                        "set-app-icon" => {
                            let ico_str = args
                                .get("icoPath")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            let p = Path::new(ico_str);
                            let mut ok = false;
                            if p.exists() {
                                if let Some(win_ico) = load_tao_icon(p) {
                                    main_window.set_window_icon(Some(win_ico));
                                    ok = true;
                                }
                                if let (Some(ref tray), Some(t_ico)) =
                                    (&tray_icon, load_tray_icon(p))
                                {
                                    let _ = tray.set_icon(Some(t_ico));
                                }
                            }
                            eval_resolve_promise(&main_webview, req_id, json!({ "ok": ok }));
                        }
                        "soundcloud-login" => {
                            if let Some(old) = auth_popup.take() {
                                old.stop_poller.store(true, Ordering::SeqCst);
                                eval_resolve_promise(
                                    &main_webview,
                                    old.req_id,
                                    json!({ "ok": false, "cancelled": true }),
                                );
                            }
                            auth_popup = open_auth_popup(
                                elwt,
                                &proxy,
                                &mut auth_web_ctx,
                                AuthPopupKind::Login,
                                req_id,
                                "https://soundcloud.com/signin",
                            );
                            if auth_popup.is_none() {
                                eval_resolve_promise(
                                    &main_webview,
                                    req_id,
                                    json!({ "ok": false, "cancelled": true }),
                                );
                            }
                        }
                        "soundcloud-verify" => {
                            if let Some(old) = auth_popup.take() {
                                old.stop_poller.store(true, Ordering::SeqCst);
                                eval_resolve_promise(
                                    &main_webview,
                                    old.req_id,
                                    json!({ "ok": false }),
                                );
                            }
                            let raw_url = args
                                .get("targetUrl")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            let start_url = if ALLOWED_VERIFY_URL_RE.is_match(raw_url) {
                                raw_url
                            } else {
                                "https://soundcloud.com/you/likes"
                            };
                            auth_popup = open_auth_popup(
                                elwt,
                                &proxy,
                                &mut auth_web_ctx,
                                AuthPopupKind::Verify,
                                req_id,
                                start_url,
                            );
                            if auth_popup.is_none() {
                                eval_resolve_promise(
                                    &main_webview,
                                    req_id,
                                    json!({ "ok": false }),
                                );
                            }
                        }
                        "soundcloud-logout" => {
                            if let Some(p) = auth_popup.take() {
                                p.stop_poller.store(true, Ordering::SeqCst);
                                let _ = p.webview.clear_all_browsing_data();
                                drop(p);
                            } else {
                                // Clear auth WebView2 profile directory on disk when no popup is open
                                let _ = std::fs::remove_dir_all(&auth_profile);
                                let _ = std::fs::create_dir_all(&auth_profile);
                            }
                            clear_auth_session();
                            state.sc.set_session_cookies("");
                            eval_resolve_promise(&main_webview, req_id, json!({ "ok": true }));
                        }
                        _ => {}
                    }
                }
            },

            _ => {}
        }
    });
}
