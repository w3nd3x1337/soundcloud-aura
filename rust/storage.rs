use base64::Engine;
use chrono::Utc;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const WORKING_DISCORD_CLIENT_ID: &str = "802958833214423081";

const WALLPAPER_EXTS: &[&str] = &["jpg", "png", "webp", "gif", "mp4", "webm"];
const FONT_EXTS: &[&str] = &["ttf", "otf", "woff", "woff2"];

pub const VISUAL_THEME_KEYS: &[&str] = &[
    "theme",
    "uiLayout",
    "fontDisplay",
    "fontUi",
    "globalFontOverride",
    "fontScale",
    "letterSpacing",
    "uppercaseTitles",
    "accentColor",
    "textColorMode",
    "backgroundMode",
    "backgroundBlur",
    "backgroundDim",
    "backgroundSaturate",
    "glassOpacity",
    "blurIntensity",
    "glowEnabled",
    "glowIntensity",
    "animationsEnabled",
    "beatReactiveEnabled",
    "beatReactiveMode",
    "beatReactiveIntensity",
    "cursorTrail",
    "ambientParticles",
    "lyricsVisualMode",
    "windowRadius",
    "borderRadius",
    "borderStyle",
    "artworkShape",
    "compactMode",
    "visualizerEnabled",
    "visualizerStyle",
];

static VALID_FONTS: Lazy<HashSet<&'static str>> = Lazy::new(|| {
    [
        "minecraft",
        "tektur",
        "unbounded",
        "pixelify",
        "press-start",
        "dela",
        "rubik-glitch",
        "rubik-dirt",
        "russo",
        "stalinist",
        "exo2",
        "jura",
        "golos",
        "onest",
        "manrope",
        "geologica",
        "shantell",
        "philosopher",
        "cormorant",
        "jetbrains",
    ]
    .into_iter()
    .collect()
});

static VALID_ICONS: Lazy<HashSet<&'static str>> = Lazy::new(|| {
    [
        "anime",
        "sc-orange",
        "sc-pink",
        "sc-black",
        "sc-white",
        "sc-purple",
        "sc-cyan",
        "sc-green",
        "sc-red",
        "custom",
    ]
    .into_iter()
    .collect()
});

static STORAGE_LOCK: Lazy<Mutex<()>> = Lazy::new(|| Mutex::new(()));
static LIBRARY_CACHE: Lazy<Mutex<Option<(PathBuf, Value)>>> = Lazy::new(|| Mutex::new(None));
static AUTH_CACHE: Lazy<Mutex<Option<(PathBuf, AuthSession)>>> = Lazy::new(|| Mutex::new(None));

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AuthSession {
    #[serde(default)]
    pub oauth_token: String,
    #[serde(default)]
    pub sc_cookies: String,
    #[serde(default)]
    pub user_agent: String,
}

/// Strictly resolves persistent user data directory on disk OUTSIDE the app executable.
/// Default on Windows: `%LOCALAPPDATA%\SoundCloudAura`
/// Sharing the `.exe` NEVER transfers user settings, likes, cookies, or SoundCloud tokens.
pub fn data_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("AURACLOUD_DATA_DIR") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }

    #[cfg(windows)]
    {
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let trimmed = local_app_data.trim();
            if !trimmed.is_empty() {
                return PathBuf::from(trimmed).join("SoundCloudAura");
            }
        }
        if let Ok(app_data) = std::env::var("APPDATA") {
            let trimmed = app_data.trim();
            if !trimmed.is_empty() {
                return PathBuf::from(trimmed).join("SoundCloudAura");
            }
        }
    }

    if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        return PathBuf::from(home).join(".soundcloud-aura");
    }

    std::env::temp_dir().join("SoundCloudAura")
}

pub fn fonts_dir() -> PathBuf {
    data_dir().join("fonts")
}

pub fn icons_cache_dir() -> PathBuf {
    data_dir().join("icons")
}

pub fn webview_profile_dir(profile_name: &str) -> PathBuf {
    data_dir().join("webview-profiles").join(profile_name)
}

pub fn library_file_path() -> PathBuf {
    data_dir().join("library.json")
}

/// Separate encrypted credential file on disk (NEVER inside library.json and NEVER inside the .exe)
pub fn auth_session_file_path() -> PathBuf {
    #[cfg(windows)]
    {
        data_dir().join("auth.dpapi")
    }
    #[cfg(not(windows))]
    {
        data_dir().join("auth.session.json")
    }
}

pub fn ensure_data_dirs() {
    let _ = fs::create_dir_all(data_dir());
    let _ = fs::create_dir_all(fonts_dir());
    let _ = fs::create_dir_all(icons_cache_dir());
}

// =========================================================================
// Windows DPAPI Per-User Encryption for Account Credentials (auth.dpapi)
// =========================================================================

#[cfg(windows)]
fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, String> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptProtectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };
    use windows_core::PCWSTR;

    if plain.is_empty() {
        return Ok(Vec::new());
    }

    let in_blob = CRYPT_INTEGER_BLOB {
        cbData: plain.len() as u32,
        pbData: plain.as_ptr() as *mut u8,
    };
    let mut out_blob = CRYPT_INTEGER_BLOB::default();
    let desc: Vec<u16> = "SoundCloudAuraSession\0".encode_utf16().collect();

    unsafe {
        CryptProtectData(
            &in_blob,
            PCWSTR(desc.as_ptr()),
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut out_blob,
        )
        .map_err(|e| format!("DPAPI CryptProtectData failed: {e}"))?;

        let slice = std::slice::from_raw_parts(out_blob.pbData, out_blob.cbData as usize);
        let encrypted = slice.to_vec();
        let _ = LocalFree(Some(HLOCAL(out_blob.pbData as *mut core::ffi::c_void)));
        Ok(encrypted)
    }
}

#[cfg(windows)]
fn dpapi_unprotect(cipher: &[u8]) -> Result<Vec<u8>, String> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    if cipher.is_empty() {
        return Ok(Vec::new());
    }

    let in_blob = CRYPT_INTEGER_BLOB {
        cbData: cipher.len() as u32,
        pbData: cipher.as_ptr() as *mut u8,
    };
    let mut out_blob = CRYPT_INTEGER_BLOB::default();

    unsafe {
        CryptUnprotectData(
            &in_blob,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut out_blob,
        )
        .map_err(|e| format!("DPAPI CryptUnprotectData failed: {e}"))?;

        let slice = std::slice::from_raw_parts(out_blob.pbData, out_blob.cbData as usize);
        let plain = slice.to_vec();
        let _ = LocalFree(Some(HLOCAL(out_blob.pbData as *mut core::ffi::c_void)));
        Ok(plain)
    }
}

#[cfg(not(windows))]
fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, String> {
    Ok(plain.to_vec())
}

#[cfg(not(windows))]
fn dpapi_unprotect(cipher: &[u8]) -> Result<Vec<u8>, String> {
    Ok(cipher.to_vec())
}

pub fn load_auth_session() -> AuthSession {
    let path = auth_session_file_path();
    {
        let cache = AUTH_CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((ref cached_path, ref sess)) = *cache {
            if cached_path == &path {
                return sess.clone();
            }
        }
    }

    let _guard = STORAGE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let loaded = match fs::read(&path) {
        Ok(bytes) if !bytes.is_empty() => dpapi_unprotect(&bytes)
            .ok()
            .and_then(|plain| serde_json::from_slice(&plain).ok())
            .unwrap_or_default(),
        _ => AuthSession::default(),
    };
    let mut cache = AUTH_CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *cache = Some((path, loaded.clone()));
    loaded
}

pub fn save_auth_session(session: &AuthSession) -> Result<(), String> {
    let _guard = STORAGE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    ensure_data_dirs();
    let path = auth_session_file_path();

    if session.oauth_token.trim().is_empty() && session.sc_cookies.trim().is_empty() {
        let _ = fs::remove_file(&path);
        let mut cache = AUTH_CACHE.lock().unwrap_or_else(|e| e.into_inner());
        *cache = Some((path, AuthSession::default()));
        return Ok(());
    }

    let plain = serde_json::to_vec(session).map_err(|e| format!("Serialize session error: {e}"))?;
    let protected = dpapi_protect(&plain)?;
    let tmp = path.with_extension("dpapi.tmp");
    fs::write(&tmp, &protected).map_err(|e| format!("Write session error: {e}"))?;
    if fs::rename(&tmp, &path).is_err() {
        fs::write(&path, &protected).map_err(|e| format!("Write session error: {e}"))?;
        let _ = fs::remove_file(&tmp);
    }
    let mut cache = AUTH_CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *cache = Some((path, session.clone()));
    Ok(())
}

pub fn clear_auth_session() {
    let _guard = STORAGE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let path = auth_session_file_path();
    let _ = fs::remove_file(&path);
    let mut cache = AUTH_CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *cache = Some((path, AuthSession::default()));
}

pub fn has_saved_oauth_token() -> bool {
    !load_auth_session().oauth_token.trim().is_empty()
}

// =========================================================================
// Default Library & Settings Schema (100% compatible with frontend)
// =========================================================================

pub fn default_rpc() -> Value {
    json!({
        "enabled": false,
        "clientId": WORKING_DISCORD_CLIENT_ID,
        "activityType": 2,
        "detailsTemplate": "{title}",
        "stateTemplate": "{artist} · {fx}",
        "largeIcon": "artwork",
        "customLargeIconUrl": "",
        "largeTextTemplate": "AuraCloud · {quality}",
        "smallIcon": "status",
        "customSmallIconUrl": "",
        "smallTextTemplate": "SoundCloud Aura",
        "showTimestamps": true,
        "showWhenPaused": true,
        "showWhenIdle": true,
        "idleDetails": "AuraCloud · SoundCloud",
        "idleState": "Выбирает трек...",
        "button1Enabled": true,
        "button1Label": "Слушать на SoundCloud",
        "button2Enabled": false,
        "button2Label": "Мой SoundCloud",
        "button2Url": "https://soundcloud.com"
    })
}

pub fn default_settings() -> Value {
    json!({
        "theme": "frost",
        "uiLayout": "glass",
        "fontDisplay": "unbounded",
        "fontUi": "unbounded",
        "globalFontOverride": true,
        "fontScale": 100,
        "letterSpacing": 0,
        "uppercaseTitles": false,
        "accentColor": "#f472b6",
        "textColorMode": "light",
        "backgroundMode": "custom",
        "wallpaperFile": "wallpaper.jpg",
        "backgroundBlur": 7,
        "backgroundDim": 22,
        "backgroundSaturate": 200,
        "glassOpacity": 24,
        "blurIntensity": 66,
        "glowEnabled": false,
        "glowIntensity": 100,
        "animationsEnabled": true,
        "beatReactiveEnabled": true,
        "beatReactiveMode": "pulse",
        "beatReactiveIntensity": 55,
        "cursorTrail": "none",
        "ambientParticles": "none",
        "clickRipple": false,
        "appIcon": "anime",
        "excludeAudioFromCapture": false,
        "audioOutputDeviceId": "",
        "hideWindowFromCapture": false,
        "lyricsVisualMode": "artwork",
        "windowRadius": 16,
        "borderRadius": 20,
        "borderStyle": "subtle",
        "artworkShape": "rounded",
        "compactMode": false,
        "visualizerEnabled": true,
        "visualizerStyle": "bars",
        "autoplayRelated": true,
        "eqEnabled": false,
        "eqPreset": "flat",
        "eqBands": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        "playbackRate": 1.0,
        "preservesPitch": true,
        "reverbAmount": 0,
        "volume": 0.5,
        "isMuted": false,
        "repeat": "off",
        "shuffle": false,
        "waveMood": "any",
        "waveDiscoveryOnly": true,
        "oauthToken": "",
        "rpc": default_rpc()
    })
}

pub fn default_library() -> Value {
    json!({
        "likedTracks": [],
        "repostedTrackIds": [],
        "repostedTracks": [],
        "savedWave": Value::Null,
        "playlists": [
            {
                "id": "pl-late-night",
                "name": "Ночной вайб",
                "description": "Избранные атмосферные треки",
                "createdAt": Utc::now().to_rfc3339(),
                "tracks": []
            }
        ],
        "history": [],
        "followedArtists": [],
        "userPresets": [],
        "themePresets": [],
        "customFonts": [],
        "customEqPresets": [],
        "marketLikes": [],
        "marketFavorites": [],
        "settings": default_settings()
    })
}

fn normalize_font_id(id: &str, fallback: &str, custom_fonts: &[Value]) -> String {
    if id.is_empty() {
        return fallback.to_string();
    }
    if VALID_FONTS.contains(id) {
        return id.to_string();
    }
    if custom_fonts
        .iter()
        .any(|f| f.get("id").and_then(|v| v.as_str()) == Some(id))
    {
        return id.to_string();
    }
    match id {
        "rubik-mono" => "stalinist",
        "silkscreen" => "pixelify",
        "chakra" => "exo2",
        "oswald" => "russo",
        "syne" => "unbounded",
        "montserrat" => "manrope",
        "playfair" => "philosopher",
        "poiret" => "geologica",
        "marck" => "shantell",
        "comfortaa" => "golos",
        _ => fallback,
    }
    .to_string()
}

pub fn pick_visual_settings(raw: &Value) -> Value {
    let mut out = Map::new();
    if let Some(obj) = raw.as_object() {
        for &key in VISUAL_THEME_KEYS {
            if let Some(val) = obj.get(key) {
                out.insert(key.to_string(), val.clone());
            }
        }
    }
    Value::Object(out)
}

fn strip_secrets_from_library(lib: &mut Value) {
    if let Some(settings) = lib.get_mut("settings").and_then(|s| s.as_object_mut()) {
        settings.insert("oauthToken".to_string(), Value::String(String::new()));
        settings.remove("scCookies");
    }
    if let Some(obj) = lib.as_object_mut() {
        obj.remove("hasSavedSession");
        obj.remove("authStoragePath");
        obj.remove("dataDir");
    }
}

pub fn attach_storage_metadata(lib: &mut Value) {
    let has_session = has_saved_oauth_token();
    let auth_path = auth_session_file_path().to_string_lossy().to_string();
    let dir_path = data_dir().to_string_lossy().to_string();
    if let Some(obj) = lib.as_object_mut() {
        obj.insert("hasSavedSession".to_string(), Value::Bool(has_session));
        obj.insert("authStoragePath".to_string(), Value::String(auth_path));
        obj.insert("dataDir".to_string(), Value::String(dir_path));
    }
}

pub fn init_default_wallpaper_if_missing(default_wp_bytes: Option<&[u8]>) {
    ensure_data_dirs();
    let dst = data_dir().join("wallpaper.jpg");
    if !dst.exists() {
        if let Some(bytes) = default_wp_bytes {
            let _ = fs::write(&dst, bytes);
        }
    }
}

pub fn read_library() -> Value {
    let mut lib = read_library_inner();
    attach_storage_metadata(&mut lib);
    lib
}

fn read_library_inner() -> Value {
    let file = library_file_path();
    {
        let cache = LIBRARY_CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((ref cached_path, ref val)) = *cache {
            if cached_path == &file {
                return val.clone();
            }
        }
    }

    let loaded = read_library_from_disk(&file);
    let mut cache = LIBRARY_CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *cache = Some((file, loaded.clone()));
    loaded
}

fn read_library_from_disk(file: &Path) -> Value {
    let _guard = STORAGE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    ensure_data_dirs();

    if !file.exists() {
        let mut def = default_library();
        strip_secrets_from_library(&mut def);
        if let Ok(pretty) = serde_json::to_string_pretty(&def) {
            let _ = fs::write(file, pretty);
        }
        return def;
    }

    let Ok(raw) = fs::read_to_string(file) else {
        return default_library();
    };
    let Ok(parsed) = serde_json::from_str::<Value>(&raw) else {
        return default_library();
    };

    let raw_settings = parsed
        .get("settings")
        .and_then(|v| v.as_object())
        .cloned()
        .unwrap_or_default();

    let custom_fonts = parsed
        .get("customFonts")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    // Migrate legacy layout names
    let raw_layout = raw_settings
        .get("uiLayout")
        .and_then(|v| v.as_str())
        .unwrap_or("glass");
    let layout = match raw_layout {
        "dotify" => "glass",
        "topbar" | "bento" => "cyber",
        "classic" => "aura",
        "glass" | "cyber" | "apple" | "brutal" | "vinyl" | "aura" => raw_layout,
        _ => "glass",
    };

    // Merge RPC config & migrate broken legacy Discord Client IDs
    let mut merged_rpc = default_rpc()
        .as_object()
        .cloned()
        .unwrap_or_default();
    if let Some(rpc_obj) = raw_settings.get("rpc").and_then(|v| v.as_object()) {
        for (k, v) in rpc_obj {
            merged_rpc.insert(k.clone(), v.clone());
        }
    }
    let cid = merged_rpc
        .get("clientId")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if cid.is_empty() || cid == "1157379955059626094" || cid == "802958789555781663" {
        merged_rpc.insert(
            "clientId".to_string(),
            Value::String(WORKING_DISCORD_CLIENT_ID.to_string()),
        );
    }

    let raw_icon = raw_settings
        .get("appIcon")
        .and_then(|v| v.as_str())
        .unwrap_or("anime");
    let normalized_icon = if VALID_ICONS.contains(raw_icon) {
        raw_icon
    } else {
        "anime"
    };

    let mut merged_settings = default_settings()
        .as_object()
        .cloned()
        .unwrap_or_default();
    for (k, v) in &raw_settings {
        if k == "oauthToken" || k == "scCookies" {
            continue; // Credentials NEVER live in library.json
        }
        merged_settings.insert(k.clone(), v.clone());
    }

    let font_display_raw = raw_settings
        .get("fontDisplay")
        .and_then(|v| v.as_str())
        .unwrap_or("unbounded");
    let font_ui_raw = raw_settings
        .get("fontUi")
        .and_then(|v| v.as_str())
        .unwrap_or("unbounded");

    merged_settings.insert("uiLayout".to_string(), Value::String(layout.to_string()));
    merged_settings.insert(
        "appIcon".to_string(),
        Value::String(normalized_icon.to_string()),
    );
    merged_settings.insert("clickRipple".to_string(), Value::Bool(false));
    merged_settings.insert(
        "fontDisplay".to_string(),
        Value::String(normalize_font_id(font_display_raw, "unbounded", &custom_fonts)),
    );
    merged_settings.insert(
        "fontUi".to_string(),
        Value::String(normalize_font_id(font_ui_raw, "unbounded", &custom_fonts)),
    );
    merged_settings.insert("rpc".to_string(), Value::Object(merged_rpc));
    merged_settings.insert("oauthToken".to_string(), Value::String(String::new()));

    let valid_eq = merged_settings
        .get("eqBands")
        .and_then(|v| v.as_array())
        .map(|a| a.len() == 10)
        .unwrap_or(false);
    if !valid_eq {
        merged_settings.insert("eqBands".to_string(), json!([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    }

    let arr_or_empty = |key: &str| -> Value {
        parsed
            .get(key)
            .filter(|v| v.is_array())
            .cloned()
            .unwrap_or_else(|| Value::Array(Vec::new()))
    };

    let playlists = parsed
        .get("playlists")
        .filter(|v| v.is_array())
        .cloned()
        .unwrap_or_else(|| default_library()["playlists"].clone());

    let saved_wave = parsed
        .get("savedWave")
        .filter(|v| v.is_object())
        .cloned()
        .unwrap_or(Value::Null);

    json!({
        "likedTracks": arr_or_empty("likedTracks"),
        "repostedTrackIds": arr_or_empty("repostedTrackIds"),
        "repostedTracks": arr_or_empty("repostedTracks"),
        "savedWave": saved_wave,
        "playlists": playlists,
        "history": arr_or_empty("history"),
        "followedArtists": arr_or_empty("followedArtists"),
        "userPresets": arr_or_empty("userPresets"),
        "themePresets": arr_or_empty("themePresets"),
        "customFonts": Value::Array(custom_fonts),
        "customEqPresets": arr_or_empty("customEqPresets"),
        "marketLikes": arr_or_empty("marketLikes"),
        "marketFavorites": arr_or_empty("marketFavorites"),
        "settings": Value::Object(merged_settings)
    })
}

pub fn write_library(data: &Value) -> Value {
    let mut clean = data.clone();
    strip_secrets_from_library(&mut clean);

    {
        let _guard = STORAGE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        ensure_data_dirs();
        let file = library_file_path();
        if let Ok(pretty) = serde_json::to_string_pretty(&clean) {
            let tmp = file.with_extension("json.tmp");
            if fs::write(&tmp, &pretty).is_ok() {
                if fs::rename(&tmp, &file).is_err() {
                    let _ = fs::write(&file, &pretty);
                    let _ = fs::remove_file(&tmp);
                }
            } else {
                let _ = fs::write(&file, &pretty);
            }
        }
        let mut cache = LIBRARY_CACHE.lock().unwrap_or_else(|e| e.into_inner());
        *cache = Some((file, clean.clone()));
    }

    attach_storage_metadata(&mut clean);
    clean
}

// =========================================================================
// Wallpaper & Custom Fonts Disk Persistence
// =========================================================================

pub fn save_wallpaper_buffer(buf: &[u8], ext: &str) -> Result<String, String> {
    ensure_data_dirs();
    let lower = ext.to_lowercase();
    let clean_ext = if WALLPAPER_EXTS.contains(&lower.as_str()) {
        lower.as_str()
    } else {
        "jpg"
    };
    let dir = data_dir();
    for old_ext in WALLPAPER_EXTS {
        let p = dir.join(format!("wallpaper.{old_ext}"));
        if p.exists() {
            let _ = fs::remove_file(p);
        }
    }
    let file_name = format!("wallpaper.{clean_ext}");
    fs::write(dir.join(&file_name), buf).map_err(|e| format!("Failed to save wallpaper: {e}"))?;
    Ok(file_name)
}

pub fn save_wallpaper_from_data_url(data_url: &str) -> Result<String, String> {
    let rest = data_url
        .strip_prefix("data:")
        .ok_or("Некорректный формат файла (поддерживаются JPG, PNG, WebP, GIF, MP4, WebM)")?;
    let (header, b64) = rest
        .split_once(";base64,")
        .ok_or("Некорректный формат файла (поддерживаются JPG, PNG, WebP, GIF, MP4, WebM)")?;
    let mime = header.to_lowercase();
    if !mime.starts_with("image/") && !mime.starts_with("video/") {
        return Err("Некорректный формат файла (поддерживаются JPG, PNG, WebP, GIF, MP4, WebM)".into());
    }
    let ext = match mime.as_str() {
        "image/jpeg" | "image/jpg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
        "image/gif" => "gif",
        "video/mp4" => "mp4",
        "video/webm" => "webm",
        _ => "jpg",
    };
    let buf = base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .map_err(|_| "Некорректные base64-данные файла")?;
    save_wallpaper_buffer(&buf, ext)
}

pub fn get_wallpaper_path(file_name: &str) -> Option<PathBuf> {
    if file_name.is_empty() {
        return None;
    }
    let safe = Path::new(file_name).file_name()?;
    let full = data_dir().join(safe);
    if full.exists() {
        Some(full)
    } else {
        None
    }
}

pub fn snapshot_current_wallpaper(preset_id: &str, current_wallpaper_file: &str) -> String {
    let Some(src) = get_wallpaper_path(current_wallpaper_file) else {
        return String::new();
    };
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("jpg");
    let dest_name = format!("preset-{preset_id}.{ext}");
    let dest = data_dir().join(&dest_name);
    if fs::copy(&src, &dest).is_ok() {
        dest_name
    } else {
        String::new()
    }
}

pub fn restore_preset_wallpaper(preset_file: &str) -> String {
    let Some(src) = get_wallpaper_path(preset_file) else {
        return String::new();
    };
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("jpg");
    if let Ok(buf) = fs::read(&src) {
        save_wallpaper_buffer(&buf, ext).unwrap_or_default()
    } else {
        String::new()
    }
}

pub fn clear_wallpaper_file() {
    ensure_data_dirs();
    let dir = data_dir();
    for ext in WALLPAPER_EXTS {
        let p = dir.join(format!("wallpaper.{ext}"));
        if p.exists() {
            let _ = fs::remove_file(p);
        }
    }
}

pub fn save_custom_font_from_data_url(original_name: &str, data_url: &str) -> Result<Value, String> {
    ensure_data_dirs();
    let (_, b64) = data_url
        .split_once(";base64,")
        .ok_or("Некорректный файл шрифта (поддерживаются .ttf, .otf, .woff, .woff2)")?;

    let raw_ext = Path::new(original_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let ext = if FONT_EXTS.contains(&raw_ext.as_str()) {
        raw_ext.as_str()
    } else {
        "ttf"
    };

    let ts = Utc::now().timestamp_millis();
    let id = format!("cf-{ts}");
    let file_name = format!("{id}.{ext}");
    let buf = base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .map_err(|_| "Некорректные данные шрифта")?;

    if buf.len() < 256 || buf.len() > 15 * 1024 * 1024 {
        return Err("Размер шрифта должен быть от 1 КБ до 15 МБ".into());
    }

    fs::write(fonts_dir().join(&file_name), &buf)
        .map_err(|e| format!("Не удалось сохранить шрифт: {e}"))?;

    let stem = Path::new(original_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(&id);
    let clean_name: String = stem
        .replace(['_', '-'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(40)
        .collect();
    let clean_name = if clean_name.is_empty() {
        "Custom Font".to_string()
    } else {
        clean_name
    };
    let alnum_id: String = id.chars().filter(|c| c.is_ascii_alphanumeric()).collect();

    Ok(json!({
        "id": id,
        "name": clean_name,
        "family": format!("AuraCustom_{alnum_id}"),
        "fileName": file_name,
        "ext": ext,
        "createdAt": Utc::now().to_rfc3339()
    }))
}

pub fn get_custom_font_path(file_name: &str) -> Option<PathBuf> {
    if file_name.is_empty() {
        return None;
    }
    let safe = Path::new(file_name).file_name()?;
    let full = fonts_dir().join(safe);
    if full.exists() {
        Some(full)
    } else {
        None
    }
}

pub fn delete_custom_font_file(file_name: &str) {
    if let Some(full) = get_custom_font_path(file_name) {
        let _ = fs::remove_file(full);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dpapi_roundtrip_and_no_secret_in_library() {
        let tmp_dir = std::env::temp_dir().join(format!("aura_test_{}", uuid::Uuid::new_v4()));
        std::env::set_var("AURACLOUD_DATA_DIR", &tmp_dir);

        let session = AuthSession {
            oauth_token: "2-292837-test-secret-token".into(),
            sc_cookies: "oauth_token=2-292837-test-secret-token; datadome=abc123".into(),
            user_agent: "Mozilla/5.0 Test".into(),
        };
        save_auth_session(&session).expect("save dpapi session");
        let loaded = load_auth_session();
        assert_eq!(loaded.oauth_token, session.oauth_token);
        assert_eq!(loaded.sc_cookies, session.sc_cookies);

        // Ensure raw token is NOT plaintext inside auth.dpapi on Windows
        #[cfg(windows)]
        {
            let raw_bytes = fs::read(auth_session_file_path()).expect("read auth.dpapi");
            let raw_str = String::from_utf8_lossy(&raw_bytes);
            assert!(!raw_str.contains("test-secret-token"));
        }

        // Ensure library.json NEVER saves oauthToken or scCookies
        let mut lib = default_library();
        lib["settings"]["oauthToken"] = json!("should-be-stripped");
        lib["settings"]["scCookies"] = json!("cookie-should-be-stripped");
        write_library(&lib);

        let disk_json = fs::read_to_string(library_file_path()).expect("read library.json");
        assert!(!disk_json.contains("should-be-stripped"));
        assert!(!disk_json.contains("cookie-should-be-stripped"));

        let read_back = read_library();
        assert_eq!(read_back["hasSavedSession"], json!(true));
        assert_eq!(read_back["settings"]["oauthToken"], json!(""));

        clear_auth_session();
        assert!(!has_saved_oauth_token());
        let _ = fs::remove_dir_all(&tmp_dir);
    }
}
