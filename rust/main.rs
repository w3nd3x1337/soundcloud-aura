#![recursion_limit = "256"]
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app_icon;
mod audio_privacy;
mod desktop;
mod discord_rpc;
mod lyrics;
mod market;
mod server;
mod soundcloud;
mod storage;

use crate::server::{build_router, AppState};
use std::net::SocketAddr;

const PREFERRED_PORT: u16 = 3847;

/// Ensures only one desktop instance of SoundCloud Aura runs at a time.
/// On second launch, restores and focuses the existing window cleanly.
#[cfg(windows)]
fn acquire_single_instance_lock() -> Option<isize> {
    use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows::Win32::System::Threading::CreateMutexW;
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
    };
    use windows_core::PCWSTR;

    let mutex_name: Vec<u16> = "Local\\SoundCloudAuraRustSingleInstance\0"
        .encode_utf16()
        .collect();
    unsafe {
        let handle = CreateMutexW(None, true, PCWSTR(mutex_name.as_ptr())).ok()?;
        if GetLastError() == ERROR_ALREADY_EXISTS {
            let title: Vec<u16> = "SoundCloud Aura\0".encode_utf16().collect();
            if let Ok(hwnd) = FindWindowW(PCWSTR::null(), PCWSTR(title.as_ptr())) {
                if !hwnd.0.is_null() {
                    let _ = ShowWindow(hwnd, SW_SHOW);
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                    let _ = SetForegroundWindow(hwnd);
                }
            }
            return None;
        }
        Some(handle.0 as isize)
    }
}

#[cfg(not(windows))]
fn acquire_single_instance_lock() -> Option<isize> {
    Some(1)
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let server_only = args.iter().any(|a| a == "--server-only");

    if !server_only {
        if acquire_single_instance_lock().is_none() {
            return;
        }
    }

    let is_dev = std::env::var("AURACLOUD_DEV").as_deref() == Ok("1");
    let preferred_port = std::env::var("PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(PREFERRED_PORT);

    let rt = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(4)
        .max_blocking_threads(16)
        .enable_all()
        .build()
        .expect("Failed to initialize Tokio runtime");

    let state = AppState::new();
    let router = build_router(state.clone());

    let bound_port: u16 = rt.block_on(async move {
        let primary = SocketAddr::from(([127, 0, 0, 1], preferred_port));
        let listener = match tokio::net::TcpListener::bind(primary).await {
            Ok(l) => l,
            Err(_) => tokio::net::TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 0)))
                .await
                .expect("Failed to bind local API server"),
        };
        let port = listener
            .local_addr()
            .map(|a| a.port())
            .unwrap_or(preferred_port);

        tokio::spawn(async move {
            let _ = axum::serve(listener, router).await;
        });

        port
    });

    if server_only {
        println!("[SoundCloud Aura Rust API] Listening on http://127.0.0.1:{bound_port}");
        println!(
            "[SoundCloud Aura] Data dir: {}",
            storage::data_dir().to_string_lossy()
        );
        println!(
            "[SoundCloud Aura] Auth session (DPAPI): {}",
            storage::auth_session_file_path().to_string_lossy()
        );
        loop {
            std::thread::sleep(std::time::Duration::from_secs(3600));
        }
    }

    let app_url = if is_dev {
        "http://localhost:5173".to_string()
    } else {
        format!("http://127.0.0.1:{bound_port}")
    };

    desktop::run_desktop_app(app_url, state);
}
