use crate::storage::{data_dir, ensure_data_dirs, icons_cache_dir, read_library};
use base64::Engine;
use std::fs;
use std::path::{Path, PathBuf};

pub const BUILTIN_ICON_IDS: &[&str] = &[
    "anime",
    "sc-orange",
    "sc-pink",
    "sc-black",
    "sc-white",
    "sc-purple",
    "sc-cyan",
    "sc-green",
    "sc-red",
];

fn builtin_icon_bytes(icon_id: &str) -> &'static [u8] {
    match icon_id {
        "sc-orange" => include_bytes!("../assets/icons/sc-orange.ico"),
        "sc-pink" => include_bytes!("../assets/icons/sc-pink.ico"),
        "sc-black" => include_bytes!("../assets/icons/sc-black.ico"),
        "sc-white" => include_bytes!("../assets/icons/sc-white.ico"),
        "sc-purple" => include_bytes!("../assets/icons/sc-purple.ico"),
        "sc-cyan" => include_bytes!("../assets/icons/sc-cyan.ico"),
        "sc-green" => include_bytes!("../assets/icons/sc-green.ico"),
        "sc-red" => include_bytes!("../assets/icons/sc-red.ico"),
        _ => include_bytes!("../assets/icons/anime.ico"),
    }
}

pub fn resolve_icon_ico_path(icon_id: &str) -> PathBuf {
    ensure_data_dirs();
    if icon_id == "custom" {
        let custom_ico = data_dir().join("custom-icon.ico");
        if custom_ico.exists() {
            return custom_ico;
        }
    }
    let safe_id = if BUILTIN_ICON_IDS.contains(&icon_id) {
        icon_id
    } else {
        "anime"
    };
    let cached = icons_cache_dir().join(format!("{safe_id}.ico"));
    if !cached.exists() {
        let _ = fs::write(&cached, builtin_icon_bytes(safe_id));
    }
    cached
}

pub fn resolve_startup_icon_path() -> PathBuf {
    let lib = read_library();
    let icon_id = lib
        .get("settings")
        .and_then(|s| s.get("appIcon"))
        .and_then(|v| v.as_str())
        .unwrap_or("anime");
    resolve_icon_ico_path(icon_id)
}

pub fn get_custom_icon_png_path() -> Option<PathBuf> {
    let p = data_dir().join("custom-icon.png");
    if p.exists() {
        Some(p)
    } else {
        None
    }
}

/// Wraps a 256x256 PNG buffer in a standard 22-byte Windows ICO container
/// and saves both custom-icon.png and custom-icon.ico in `%LOCALAPPDATA%\SoundCloudAura`.
pub fn save_custom_icon_from_png_data_url(data_url: &str) -> Result<PathBuf, String> {
    let rest = data_url
        .strip_prefix("data:image/png;base64,")
        .or_else(|| data_url.strip_prefix("data:image/PNG;base64,"))
        .ok_or("Нужен PNG образ иконки (256×256)")?;
    let png_buf = base64::engine::general_purpose::STANDARD
        .decode(rest.trim())
        .map_err(|_| "Некорректные данные PNG иконки")?;

    if png_buf.len() < 128 || png_buf.len() > 4 * 1024 * 1024 {
        return Err("Некорректный размер изображения иконки".into());
    }

    ensure_data_dirs();
    let png_path = data_dir().join("custom-icon.png");
    let ico_path = data_dir().join("custom-icon.ico");
    fs::write(&png_path, &png_buf).map_err(|e| format!("Failed to save PNG icon: {e}"))?;

    let mut ico = Vec::with_capacity(22 + png_buf.len());
    ico.extend_from_slice(&0u16.to_le_bytes()); // reserved
    ico.extend_from_slice(&1u16.to_le_bytes()); // type = ICO
    ico.extend_from_slice(&1u16.to_le_bytes()); // count = 1
    ico.push(0); // width (0 = 256)
    ico.push(0); // height (0 = 256)
    ico.push(0); // color palette
    ico.push(0); // reserved
    ico.extend_from_slice(&1u16.to_le_bytes()); // color planes
    ico.extend_from_slice(&32u16.to_le_bytes()); // bits per pixel
    ico.extend_from_slice(&(png_buf.len() as u32).to_le_bytes()); // image size
    ico.extend_from_slice(&22u32.to_le_bytes()); // offset to PNG payload
    ico.extend_from_slice(&png_buf);

    fs::write(&ico_path, &ico).map_err(|e| format!("Failed to save ICO icon: {e}"))?;
    Ok(ico_path)
}

pub fn load_ico_rgba(path: &Path) -> Option<(Vec<u8>, u32, u32)> {
    let bytes = fs::read(path).ok()?;
    let img = image::load_from_memory(&bytes).ok()?.to_rgba8();
    let (w, h) = img.dimensions();
    Some((img.into_raw(), w, h))
}

/// Updates Windows Desktop shortcut (`SoundCloud Aura.lnk`) icon natively via COM
/// (`IShellLinkW` + `IPersistFile`) and notifies Windows Explorer via `SHChangeNotify`.
#[cfg(windows)]
pub fn update_desktop_shortcut_icon(ico_path: &Path) -> bool {
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, STGM_READWRITE,
    };
    use windows::Win32::UI::Shell::{
        IShellLinkW, SHChangeNotify, ShellLink, SHCNE_ASSOCCHANGED, SHCNF_IDLIST,
    };
    use windows_core::{Interface, PCWSTR};

    if !ico_path.exists() {
        return false;
    }
    let Ok(home) = std::env::var("USERPROFILE") else {
        return false;
    };
    let candidates = [
        PathBuf::from(&home).join("OneDrive").join("Desktop").join("SoundCloud Aura.lnk"),
        PathBuf::from(&home).join("Desktop").join("SoundCloud Aura.lnk"),
    ];
    let existing: Vec<PathBuf> = candidates.into_iter().filter(|p| p.exists()).collect();
    if existing.is_empty() {
        return false;
    }

    let ico_wide: Vec<u16> = ico_path
        .to_string_lossy()
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();

    let mut updated = false;
    unsafe {
        let hr_init = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        for lnk in &existing {
            let lnk_wide: Vec<u16> = lnk
                .to_string_lossy()
                .encode_utf16()
                .chain(std::iter::once(0))
                .collect();

            if let Ok(shell_link) =
                CoCreateInstance::<_, IShellLinkW>(&ShellLink, None, CLSCTX_INPROC_SERVER)
            {
                if let Ok(persist_file) = shell_link.cast::<IPersistFile>() {
                    if persist_file
                        .Load(PCWSTR(lnk_wide.as_ptr()), STGM_READWRITE)
                        .is_ok()
                    {
                        if shell_link.SetIconLocation(PCWSTR(ico_wide.as_ptr()), 0).is_ok()
                            && persist_file.Save(PCWSTR(lnk_wide.as_ptr()), true).is_ok()
                        {
                            updated = true;
                        }
                    }
                }
            }
        }
        if updated {
            SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
        }
        if hr_init.is_ok() {
            CoUninitialize();
        }
    }
    updated
}

#[cfg(not(windows))]
pub fn update_desktop_shortcut_icon(_ico_path: &Path) -> bool {
    false
}
