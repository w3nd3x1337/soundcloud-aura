use crate::app_icon::{
    get_custom_icon_png_path, resolve_icon_ico_path, save_custom_icon_from_png_data_url,
    update_desktop_shortcut_icon, BUILTIN_ICON_IDS,
};
use crate::audio_privacy::AudioPrivacyManager;
use crate::discord_rpc::{rpc_icon_presets, DiscordRpcManager};
use crate::lyrics::LyricsEngine;
use crate::market::{
    is_allowed_host, search_internet_gifs, search_wallhaven, ALLOWED_MEDIA_HOSTS,
    ALLOWED_WALLPAPER_HOSTS,
};
use crate::soundcloud::{ScError, SoundCloudClient};
use crate::storage::{
    auth_session_file_path, clear_auth_session, clear_wallpaper_file, data_dir,
    delete_custom_font_file, get_custom_font_path, get_wallpaper_path,
    init_default_wallpaper_if_missing, load_auth_session, pick_visual_settings, read_library,
    restore_preset_wallpaper, save_auth_session, save_custom_font_from_data_url,
    save_wallpaper_buffer, save_wallpaper_from_data_url, snapshot_current_wallpaper, write_library,
};
use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Path as AxumPath, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post};
use axum::{Json, Router};
use chrono::Utc;
use futures_util::future::join_all;
use once_cell::sync::Lazy;
use regex::Regex;
use rust_embed::RustEmbed;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::sync::Arc;
use tower_http::cors::CorsLayer;
use url::Url;

#[derive(RustEmbed)]
#[folder = "dist/"]
pub struct DistAssets;

static FILENAME_SANITIZE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"[<>:"/\\|?*\x00-\x1f]"#).unwrap());
static HLS_URI_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r#"URI="([^"]+)""#).unwrap());

#[derive(Clone)]
pub struct AppState {
    pub sc: Arc<SoundCloudClient>,
    pub rpc: Arc<DiscordRpcManager>,
    pub audio_privacy: Arc<AudioPrivacyManager>,
    pub lyrics: Arc<LyricsEngine>,
}

impl AppState {
    pub fn new() -> Self {
        // Initialize default wallpaper from embedded market asset if first run
        let default_wp = DistAssets::get("market/whylol-anime.jpg").map(|f| f.data.into_owned());
        init_default_wallpaper_if_missing(default_wp.as_deref());

        let sc = SoundCloudClient::new();
        let rpc = DiscordRpcManager::new();
        let audio_privacy = AudioPrivacyManager::new();
        let lyrics = LyricsEngine::new();

        // Load isolated DPAPI-encrypted session credentials from disk
        let session = load_auth_session();
        if !session.sc_cookies.is_empty() {
            sc.set_session_cookies(&session.sc_cookies);
        }
        if !session.user_agent.is_empty() {
            sc.set_user_agent(&session.user_agent);
        }

        // Initialize Discord RPC & Built-in WASAPI Audio Isolation from persisted settings
        let init_lib = read_library();
        if let Some(rpc_cfg) = init_lib.get("settings").and_then(|s| s.get("rpc")) {
            if rpc_cfg
                .get("enabled")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
            {
                rpc.configure(rpc_cfg);
            }
        }
        if init_lib
            .get("settings")
            .and_then(|s| s.get("excludeAudioFromCapture"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            let ap = Arc::clone(&audio_privacy);
            std::thread::spawn(move || {
                let _ = ap.start_builtin_isolation("");
            });
        }

        Self {
            sc,
            rpc,
            audio_privacy,
            lyrics,
        }
    }
}

fn current_oauth_token() -> String {
    load_auth_session().oauth_token
}

fn sc_error_response(err: ScError, fallback_status: u16) -> Response {
    let status_code = if err.captcha_required {
        403
    } else if err.status >= 400 {
        err.status
    } else {
        fallback_status
    };
    let status = StatusCode::from_u16(status_code).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    let mut body = serde_json::Map::new();
    body.insert("error".into(), Value::String(err.message));
    if let Some(code) = err.code {
        body.insert("code".into(), Value::String(code));
    }
    if err.captcha_required {
        body.insert("captchaRequired".into(), Value::Bool(true));
        body.insert(
            "captchaUrl".into(),
            Value::String(
                err.captcha_url
                    .unwrap_or_else(|| "https://soundcloud.com/discover".to_string()),
            ),
        );
    }
    (status, Json(Value::Object(body))).into_response()
}

pub fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/api/health", get(api_health))
        // Discord RPC
        .route("/api/rpc/status", get(api_rpc_status))
        .route("/api/rpc/update", post(api_rpc_update))
        .route("/api/rpc/reconnect", post(api_rpc_reconnect))
        // Audio Capture Privacy (Native Rust WASAPI Bridge)
        .route("/api/audio/privacy-status", get(api_audio_privacy_status))
        .route(
            "/api/audio/enable-isolation",
            post(api_audio_enable_isolation),
        )
        .route(
            "/api/audio/disable-isolation",
            post(api_audio_disable_isolation),
        )
        // Auth & SoundCloud Social
        .route("/api/auth/me", get(api_auth_me))
        .route("/api/auth/token", post(api_auth_token))
        .route("/api/auth/cookies", post(api_auth_cookies))
        .route("/api/auth/logout", post(api_auth_logout))
        .route("/api/auth/storage-info", get(api_auth_storage_info))
        .route("/api/me/stream", get(api_me_stream))
        .route("/api/tracks/{id}/repost", post(api_track_repost))
        .route("/api/tracks/{id}/comments", post(api_track_comments))
        // My Wave
        .route("/api/my-wave", post(api_my_wave))
        // Wallpapers, Live GIFs & Theme Market
        .route(
            "/api/wallpaper",
            get(api_get_wallpaper)
                .post(api_post_wallpaper)
                .delete(api_delete_wallpaper),
        )
        .route("/api/preset-thumb/{file}", get(api_preset_thumb))
        .route("/api/wallpaper/from-url", post(api_wallpaper_from_url))
        .route("/api/market/gifs", get(api_market_gifs))
        .route("/api/market/wallpapers", get(api_market_wallpapers))
        .route("/api/market/presets", post(api_market_publish_preset))
        .route(
            "/api/market/presets/{id}/apply",
            post(api_market_apply_preset),
        )
        .route("/api/market/presets/{id}", delete(api_market_delete_preset))
        .route("/api/market/react", post(api_market_react))
        // SoundCloud Catalog & Streaming
        .route("/api/discover", get(api_discover))
        .route("/api/search", get(api_search))
        .route("/api/suggest", get(api_suggest))
        .route("/api/resolve", get(api_resolve))
        .route("/api/tracks/{id}", get(api_track_details))
        .route("/api/tracks/{id}/related", get(api_track_related))
        .route("/api/tracks/{id}/stream", get(api_track_stream))
        .route("/api/tracks/{id}/download", get(api_track_download))
        .route("/api/waveform", get(api_waveform))
        .route("/api/playlists/{id}", get(api_playlist_details))
        .route(
            "/api/system-playlists/{urn}",
            get(api_system_playlist_details),
        )
        .route("/api/users/{id}", get(api_user_profile))
        .route("/api/hls", get(api_hls))
        .route("/api/proxy", get(api_proxy))
        // Persistent Local Library
        .route("/api/library", get(api_get_library))
        .route("/api/library/like", post(api_library_like))
        .route("/api/library/history", post(api_library_history))
        .route("/api/library/follow", post(api_library_follow))
        .route("/api/library/playlists", post(api_library_create_playlist))
        .route(
            "/api/library/playlists/{id}",
            delete(api_library_delete_playlist),
        )
        .route(
            "/api/library/playlists/{id}/tracks",
            post(api_library_playlist_tracks),
        )
        .route("/api/library/eq-presets", post(api_library_save_eq))
        .route("/api/library/eq-presets/{id}", delete(api_library_delete_eq))
        .route("/api/library/theme-presets", post(api_library_save_theme))
        .route(
            "/api/library/theme-presets/{id}",
            delete(api_library_delete_theme),
        )
        .route("/api/library/settings", patch(api_library_patch_settings))
        // Custom Fonts
        .route("/api/fonts", post(api_fonts_upload))
        .route("/api/fonts/{id_or_file}", get(api_fonts_get).delete(api_fonts_delete))
        // Synced Lyrics + Artist Media
        .route("/api/lyrics", get(api_lyrics))
        // App Icon & Shortcut Switcher
        .route("/api/app-icon/custom.png", get(api_app_icon_custom_png))
        .route("/api/app-icon", post(api_app_icon_select))
        .route("/api/app-icon/custom", post(api_app_icon_upload))
        // Embedded Frontend Static Assets (SPA)
        .fallback(serve_embedded_static)
        .layer(DefaultBodyLimit::max(40 * 1024 * 1024))
        .layer(CorsLayer::permissive())
        .with_state(state)
}

// =========================================================================
// Handlers
// =========================================================================

async fn api_health(State(state): State<AppState>) -> Response {
    match state.sc.get_client_id(false).await {
        Ok((cid, _)) => Json(json!({
            "ok": true,
            "connected": !cid.is_empty(),
            "authenticated": !current_oauth_token().is_empty(),
            "rpc": state.rpc.get_status(),
            "engine": "rust"
        }))
        .into_response(),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "ok": false, "error": err.message })),
        )
            .into_response(),
    }
}

async fn api_rpc_status(State(state): State<AppState>) -> Json<Value> {
    let mut status = state.rpc.get_status();
    if let Some(obj) = status.as_object_mut() {
        obj.insert("icons".into(), rpc_icon_presets());
    }
    Json(status)
}

async fn api_rpc_update(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Json<Value> {
    let lib = read_library();
    if let Some(rpc_cfg) = lib.get("settings").and_then(|s| s.get("rpc")) {
        if rpc_cfg
            .get("enabled")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            state.rpc.configure(rpc_cfg);
            state.rpc.apply_activity(&body, Some(rpc_cfg));
        }
    }
    Json(state.rpc.get_status())
}

async fn api_rpc_reconnect(State(state): State<AppState>) -> Json<Value> {
    let lib = read_library();
    state.rpc.disconnect();
    if let Some(rpc_cfg) = lib.get("settings").and_then(|s| s.get("rpc")) {
        state.rpc.configure(rpc_cfg);
    }
    Json(state.rpc.get_status())
}

async fn api_audio_privacy_status(State(state): State<AppState>) -> Json<Value> {
    let ap = Arc::clone(&state.audio_privacy);
    let status = tokio::task::spawn_blocking(move || ap.get_status())
        .await
        .unwrap_or_else(|_| json!({ "error": "WASAPI status probe failed" }));
    Json(status)
}

async fn api_audio_enable_isolation(
    State(state): State<AppState>,
    body: Option<Json<Value>>,
) -> Json<Value> {
    let target = body
        .and_then(|Json(v)| {
            v.get("preferredTarget")
                .and_then(|s| s.as_str())
                .map(|s| s.to_string())
        })
        .unwrap_or_default();
    let ap = Arc::clone(&state.audio_privacy);
    let res = tokio::task::spawn_blocking(move || ap.start_builtin_isolation(&target))
        .await
        .unwrap_or_else(|_| json!({ "ok": false, "error": "Failed to start audio bridge" }));
    Json(res)
}

async fn api_audio_disable_isolation(State(state): State<AppState>) -> Json<Value> {
    let ap = Arc::clone(&state.audio_privacy);
    let res = tokio::task::spawn_blocking(move || ap.stop_builtin_isolation())
        .await
        .unwrap_or_else(|_| json!({ "ok": false, "error": "Failed to stop audio bridge" }));
    Json(res)
}

fn merge_synced_into_library(synced: &Value) -> Value {
    let mut lib = read_library();

    if let Some(sync_likes) = synced.get("likes").and_then(|v| v.as_array()) {
        let sync_ids: HashSet<i64> = sync_likes
            .iter()
            .filter_map(|t| t.get("id").and_then(|v| v.as_i64()))
            .collect();
        let mut merged = sync_likes.clone();
        if let Some(existing) = lib.get("likedTracks").and_then(|v| v.as_array()) {
            for t in existing {
                let id = t.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
                if !sync_ids.contains(&id) {
                    merged.push(t.clone());
                }
            }
        }
        lib["likedTracks"] = Value::Array(merged);
    }

    if let Some(sync_rep_ids) = synced.get("repostedIds").and_then(|v| v.as_array()) {
        let mut seen = HashSet::new();
        let mut merged = Vec::new();
        for v in sync_rep_ids.iter().chain(
            lib.get("repostedTrackIds")
                .and_then(|v| v.as_array())
                .into_iter()
                .flatten(),
        ) {
            if let Some(id) = v.as_i64() {
                if seen.insert(id) {
                    merged.push(json!(id));
                }
            }
        }
        lib["repostedTrackIds"] = Value::Array(merged);
    }

    if let Some(sync_reposts) = synced.get("reposts").and_then(|v| v.as_array()) {
        if !sync_reposts.is_empty() {
            lib["repostedTracks"] = Value::Array(sync_reposts.clone());
        }
    }

    if let Some(sync_follow) = synced.get("followings").and_then(|v| v.as_array()) {
        if !sync_follow.is_empty() {
            let sync_ids: HashSet<i64> = sync_follow
                .iter()
                .filter_map(|a| a.get("id").and_then(|v| v.as_i64()))
                .collect();
            let mut merged = sync_follow.clone();
            if let Some(existing) = lib.get("followedArtists").and_then(|v| v.as_array()) {
                for a in existing {
                    let id = a.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
                    if !sync_ids.contains(&id) {
                        merged.push(a.clone());
                    }
                }
            }
            lib["followedArtists"] = Value::Array(merged);
        }
    }

    write_library(&lib)
}

async fn api_auth_me(State(state): State<AppState>) -> Response {
    let token = current_oauth_token();
    if token.is_empty() {
        return Json(json!({ "authenticated": false, "user": Value::Null })).into_response();
    }
    match state.sc.sync_account_data(&token).await {
        Ok(Some(synced)) => {
            let lib = merge_synced_into_library(&synced);
            let likes_count = synced
                .get("likes")
                .and_then(|v| v.as_array())
                .map(|a| a.len())
                .unwrap_or(0);
            Json(json!({
                "authenticated": true,
                "user": synced.get("user").cloned().unwrap_or(Value::Null),
                "likesCount": likes_count,
                "likedIds": synced.get("likedIds").cloned().unwrap_or_else(|| json!([])),
                "repostedIds": synced.get("repostedIds").cloned().unwrap_or_else(|| json!([])),
                "scPlaylists": synced.get("playlists").cloned().unwrap_or_else(|| json!([])),
                "library": lib
            }))
            .into_response()
        }
        Ok(None) => Json(json!({ "authenticated": false, "user": Value::Null })).into_response(),
        Err(err) => (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "authenticated": false, "error": err.message })),
        )
            .into_response(),
    }
}

async fn api_auth_token(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Response {
    let token = body
        .get("oauthToken")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let cookie_header = body
        .get("cookieHeader")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    let mut session = load_auth_session();
    session.oauth_token = token.clone();
    if !cookie_header.is_empty() {
        session.sc_cookies = cookie_header.clone();
        state.sc.set_session_cookies(&cookie_header);
    }
    let _ = save_auth_session(&session);

    if token.is_empty() {
        return Json(json!({ "authenticated": false, "user": Value::Null })).into_response();
    }

    match state.sc.sync_account_data(&token).await {
        Ok(Some(synced)) => {
            let lib = merge_synced_into_library(&synced);
            Json(json!({
                "authenticated": true,
                "user": synced.get("user").cloned().unwrap_or(Value::Null),
                "likedIds": synced.get("likedIds").cloned().unwrap_or_else(|| json!([])),
                "repostedIds": synced.get("repostedIds").cloned().unwrap_or_else(|| json!([])),
                "scPlaylists": synced.get("playlists").cloned().unwrap_or_else(|| json!([])),
                "library": lib
            }))
            .into_response()
        }
        Ok(None) => {
            session.oauth_token.clear();
            let _ = save_auth_session(&session);
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "Токен недействителен" })),
            )
                .into_response()
        }
        Err(err) => {
            session.oauth_token.clear();
            let _ = save_auth_session(&session);
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": if err.message.is_empty() { "Не удалось войти в аккаунт SoundCloud".to_string() } else { err.message } })),
            )
                .into_response()
        }
    }
}

async fn api_auth_cookies(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Json<Value> {
    let cookie_header = body
        .get("cookieHeader")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let oauth_token = body
        .get("oauthToken")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    let mut session = load_auth_session();
    session.sc_cookies = cookie_header.clone();
    if !oauth_token.is_empty() && session.oauth_token.is_empty() {
        session.oauth_token = oauth_token;
    }
    let _ = save_auth_session(&session);
    state.sc.set_session_cookies(&cookie_header);
    let _ = state.sc.get_client_id(true).await;

    Json(json!({ "ok": true, "hasCookies": !cookie_header.is_empty() }))
}

async fn api_auth_logout(State(state): State<AppState>) -> Json<Value> {
    clear_auth_session();
    state.sc.set_session_cookies("");
    Json(json!({ "ok": true }))
}

async fn api_auth_storage_info() -> Json<Value> {
    let session = load_auth_session();
    Json(json!({
        "dataDir": data_dir().to_string_lossy(),
        "authStoragePath": auth_session_file_path().to_string_lossy(),
        "encrypted": cfg!(windows),
        "encryptionMethod": if cfg!(windows) { "Windows DPAPI (per-user disk encryption)" } else { "External disk profile" },
        "storedOutsideExe": true,
        "hasSavedSession": !session.oauth_token.is_empty()
    }))
}

async fn api_me_stream(State(state): State<AppState>) -> Response {
    let token = current_oauth_token();
    if token.is_empty() {
        return Json(json!({ "tracks": [] })).into_response();
    }
    match state.sc.get_my_stream(&token).await {
        Ok(tracks) => Json(json!({ "tracks": tracks })).into_response(),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": err.message, "tracks": [] })),
        )
            .into_response(),
    }
}

async fn api_track_repost(
    State(state): State<AppState>,
    AxumPath(id_str): AxumPath<String>,
    Json(body): Json<Value>,
) -> Response {
    let track_id: i64 = id_str.parse().unwrap_or(0);
    let token = current_oauth_token();
    if token.is_empty() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Войдите в аккаунт SoundCloud, чтобы делать репосты" })),
        )
            .into_response();
    }
    let mut lib = read_library();
    let existing_ids: Vec<i64> = lib
        .get("repostedTrackIds")
        .and_then(|v| v.as_array())
        .map(|a| a.iter().filter_map(|x| x.as_i64()).collect())
        .unwrap_or_default();
    let currently_reposted = existing_ids.contains(&track_id);
    let target_state = body
        .get("repost")
        .and_then(|v| v.as_bool())
        .unwrap_or(!currently_reposted);

    if let Err(err) = state
        .sc
        .set_track_repost_sc(track_id, target_state, &token)
        .await
    {
        return sc_error_response(err, 502);
    }

    let mut next_ids: Vec<i64> = existing_ids
        .into_iter()
        .filter(|&id| id != track_id)
        .collect();
    let mut next_tracks: Vec<Value> = lib
        .get("repostedTracks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|t| t.get("id").and_then(|v| v.as_i64()) != Some(track_id))
        .collect();

    if target_state {
        next_ids.insert(0, track_id);
        if let Some(tr) = body.get("track").filter(|t| t.get("id").is_some()) {
            next_tracks.insert(0, tr.clone());
        }
    }

    lib["repostedTrackIds"] = json!(next_ids);
    lib["repostedTracks"] = Value::Array(next_tracks.clone());
    write_library(&lib);

    Json(json!({
        "reposted": target_state,
        "syncedSC": true,
        "repostedTrackIds": next_ids,
        "repostedTracks": next_tracks
    }))
    .into_response()
}

async fn api_track_comments(
    State(state): State<AppState>,
    AxumPath(id_str): AxumPath<String>,
    Json(body): Json<Value>,
) -> Response {
    let track_id: i64 = id_str.parse().unwrap_or(0);
    let token = current_oauth_token();
    if token.is_empty() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Войдите в аккаунт SoundCloud, чтобы комментировать" })),
        )
            .into_response();
    }
    let text = body.get("body").and_then(|v| v.as_str()).unwrap_or("");
    let ts = body.get("timestamp").and_then(|v| v.as_i64()).unwrap_or(0);

    match state
        .sc
        .post_track_comment_sc(track_id, text, ts, &token)
        .await
    {
        Ok(comment) => Json(json!({ "comment": comment })).into_response(),
        Err(err) => sc_error_response(err, 502),
    }
}

async fn api_my_wave(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Response {
    let mut lib = read_library();
    let token = current_oauth_token();
    let mood = body
        .get("mood")
        .and_then(|v| v.as_str())
        .unwrap_or("any")
        .to_string();
    let discovery_only = body
        .get("discoveryOnly")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let exclude_ids: Vec<i64> = body
        .get("excludeIds")
        .and_then(|v| v.as_array())
        .map(|a| a.iter().filter_map(|x| x.as_i64()).collect())
        .unwrap_or_default();

    let likes = lib
        .get("likedTracks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let seed_pool = if !likes.is_empty() {
        likes
    } else {
        lib.get("history")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
    };

    match state
        .sc
        .generate_my_wave(seed_pool, exclude_ids, &mood, discovery_only, &token)
        .await
    {
        Ok(wave) => {
            lib["settings"]["waveMood"] = json!(mood);
            lib["settings"]["waveDiscoveryOnly"] = json!(discovery_only);
            let saved_tracks: Vec<Value> = wave
                .get("tracks")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().take(40).cloned().collect())
                .unwrap_or_default();
            lib["savedWave"] = json!({
                "mood": mood,
                "discoveryOnly": discovery_only,
                "tracks": saved_tracks,
                "seeds": wave.get("seeds").cloned().unwrap_or_else(|| json!([])),
                "basedOnLikes": wave.get("basedOnLikes").and_then(|v| v.as_bool()).unwrap_or(false),
                "totalLikesPool": wave.get("totalLikesPool").and_then(|v| v.as_i64()).unwrap_or(0),
                "updatedAt": Utc::now().to_rfc3339()
            });
            write_library(&lib);
            Json(wave).into_response()
        }
        Err(err) => sc_error_response(err, 500),
    }
}

fn send_file_response(path: &Path, cache_control: &'static str) -> Response {
    let Ok(bytes) = fs::read(path) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let mime = mime_guess::from_path(path).first_or_octet_stream();
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime.as_ref())
        .header(header::CACHE_CONTROL, cache_control)
        .body(Body::from(bytes))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn api_get_wallpaper() -> Response {
    let lib = read_library();
    let wp_file = lib
        .get("settings")
        .and_then(|s| s.get("wallpaperFile"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let Some(wp_path) = get_wallpaper_path(wp_file) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    send_file_response(&wp_path, "no-cache")
}

async fn api_preset_thumb(AxumPath(file): AxumPath<String>) -> Response {
    let Some(p) = get_wallpaper_path(&file) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    send_file_response(&p, "public, max-age=3600")
}

async fn api_post_wallpaper(Json(body): Json<Value>) -> Response {
    let data_url = body.get("dataUrl").and_then(|v| v.as_str()).unwrap_or("");
    match save_wallpaper_from_data_url(data_url) {
        Ok(file_name) => {
            let mut lib = read_library();
            lib["settings"]["wallpaperFile"] = json!(file_name);
            lib["settings"]["backgroundMode"] = json!("custom");
            let saved = write_library(&lib);
            Json(json!({
                "ok": true,
                "wallpaperFile": file_name,
                "settings": saved["settings"]
            }))
            .into_response()
        }
        Err(msg) => (StatusCode::BAD_REQUEST, Json(json!({ "error": msg }))).into_response(),
    }
}

async fn api_wallpaper_from_url(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Response {
    let image_url = body
        .get("url")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();

    let file_name = if let Some(rel) = image_url.strip_prefix("/market/") {
        let safe_name = Path::new(rel)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("");
        let asset_path = format!("market/{safe_name}");
        let Some(asset) = DistAssets::get(&asset_path) else {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "Локальный файл темы не найден" })),
            )
                .into_response();
        };
        let ext = Path::new(safe_name)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("jpg");
        match save_wallpaper_buffer(asset.data.as_ref(), ext) {
            Ok(name) => name,
            Err(e) => {
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": e })),
                )
                    .into_response();
            }
        }
    } else {
        if !is_allowed_host(image_url, ALLOWED_WALLPAPER_HOSTS) {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "Недопустимый источник обоев" })),
            )
                .into_response();
        }
        let upstream = match state
            .sc
            .http
            .get(image_url)
            .header(
                header::USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            )
            .send()
            .await
        {
            Ok(r) => r,
            Err(e) => {
                return (
                    StatusCode::BAD_GATEWAY,
                    Json(json!({ "error": format!("Не удалось скачать фон: {e}") })),
                )
                    .into_response();
            }
        };
        if !upstream.status().is_success() {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": format!("Не удалось скачать фон ({})", upstream.status().as_u16()) })),
            )
                .into_response();
        }
        let ct = upstream
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_lowercase();
        let ext = if ct.contains("mp4") || image_url.ends_with(".mp4") {
            "mp4"
        } else if ct.contains("webm") || image_url.ends_with(".webm") {
            "webm"
        } else if ct.contains("gif") || image_url.ends_with(".gif") {
            "gif"
        } else if ct.contains("webp") || image_url.ends_with(".webp") {
            "webp"
        } else if ct.contains("png") || image_url.ends_with(".png") {
            "png"
        } else {
            "jpg"
        };
        let Ok(bytes) = upstream.bytes().await else {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": "Ошибка чтения файла обоев" })),
            )
                .into_response();
        };
        match save_wallpaper_buffer(&bytes, ext) {
            Ok(name) => name,
            Err(e) => {
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": e })),
                )
                    .into_response();
            }
        }
    };

    let mut lib = read_library();
    if let Some(extra) = body.get("extraSettings").and_then(|v| v.as_object()) {
        if let Some(settings_obj) = lib.get_mut("settings").and_then(|s| s.as_object_mut()) {
            for (k, v) in extra {
                if k == "oauthToken" || k == "scCookies" || k == "rpc" {
                    continue;
                }
                settings_obj.insert(k.clone(), v.clone());
            }
        }
    }
    lib["settings"]["wallpaperFile"] = json!(file_name);
    lib["settings"]["backgroundMode"] = json!("custom");
    let saved = write_library(&lib);

    Json(json!({
        "ok": true,
        "wallpaperFile": file_name,
        "settings": saved["settings"]
    }))
    .into_response()
}

async fn api_delete_wallpaper() -> Json<Value> {
    clear_wallpaper_file();
    let mut lib = read_library();
    lib["settings"]["wallpaperFile"] = json!("");
    if lib["settings"]["backgroundMode"].as_str() == Some("custom") {
        lib["settings"]["backgroundMode"] = json!("artwork");
    }
    let saved = write_library(&lib);
    Json(json!({ "ok": true, "settings": saved["settings"] }))
}

async fn api_market_gifs(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Json<Value> {
    let q = params
        .get("q")
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("anime aesthetic rain")
        .to_string();
    let limit = params
        .get("limit")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(24)
        .clamp(6, 30);
    let items = search_internet_gifs(&state.sc.http, &q, limit).await;
    Json(json!({ "items": items, "query": q }))
}

async fn api_market_wallpapers(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let q = params.get("q").map(|s| s.as_str()).unwrap_or("");
    let sorting = params.get("sorting").map(|s| s.as_str()).unwrap_or("favorites");
    let categories = params.get("categories").map(|s| s.as_str()).unwrap_or("110");
    let page = params
        .get("page")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(1);
    match search_wallhaven(&state.sc.http, q, sorting, categories, page).await {
        Ok(data) => Json(data).into_response(),
        Err((status, msg)) => (
            StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
            Json(json!({ "error": msg, "items": [] })),
        )
            .into_response(),
    }
}

async fn api_market_publish_preset(Json(body): Json<Value>) -> Response {
    let name = body
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if name.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Укажите название темы" })),
        )
            .into_response();
    }
    let author = body
        .get("author")
        .and_then(|v| v.as_str())
        .unwrap_or("Вы")
        .trim();
    let description = body
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let tag = body
        .get("tag")
        .and_then(|v| v.as_str())
        .unwrap_or("Своя тема")
        .trim();

    let mut lib = read_library();
    let id = format!("usr-{}", Utc::now().timestamp_millis());
    let wp_file = lib["settings"]["wallpaperFile"].as_str().unwrap_or("");
    let snap_file =
        if lib["settings"]["backgroundMode"].as_str() == Some("custom") && !wp_file.is_empty() {
            snapshot_current_wallpaper(&id, wp_file)
        } else {
            String::new()
        };

    let preset = json!({
        "id": id,
        "name": name,
        "author": author,
        "description": description,
        "tag": tag,
        "createdAt": Utc::now().to_rfc3339(),
        "wallpaperThumb": snap_file,
        "settings": pick_visual_settings(&lib["settings"])
    });

    let mut presets = lib
        .get("userPresets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    presets.insert(0, preset.clone());
    lib["userPresets"] = Value::Array(presets.clone());
    write_library(&lib);

    Json(json!({ "preset": preset, "userPresets": presets })).into_response()
}

async fn api_market_apply_preset(AxumPath(id): AxumPath<String>) -> Response {
    let mut lib = read_library();
    let Some(preset) = lib
        .get("userPresets")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
        })
        .cloned()
    else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Пресет не найден" })),
        )
            .into_response();
    };

    let mut wp_file = lib["settings"]["wallpaperFile"]
        .as_str()
        .unwrap_or("")
        .to_string();
    if let Some(thumb) = preset
        .get("wallpaperThumb")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
    {
        wp_file = restore_preset_wallpaper(thumb);
    }

    let visual_only = pick_visual_settings(preset.get("settings").unwrap_or(&Value::Null));
    if let (Some(dest), Some(src)) = (
        lib.get_mut("settings").and_then(|s| s.as_object_mut()),
        visual_only.as_object(),
    ) {
        for (k, v) in src {
            dest.insert(k.clone(), v.clone());
        }
        dest.insert("wallpaperFile".into(), Value::String(wp_file));
    }
    let saved = write_library(&lib);
    Json(json!({ "ok": true, "settings": saved["settings"] })).into_response()
}

async fn api_market_delete_preset(AxumPath(id): AxumPath<String>) -> Json<Value> {
    let mut lib = read_library();
    let filtered: Vec<Value> = lib
        .get("userPresets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()))
        .collect();
    lib["userPresets"] = Value::Array(filtered.clone());
    write_library(&lib);
    Json(json!({ "userPresets": filtered }))
}

async fn api_market_react(Json(body): Json<Value>) -> Response {
    let item_id = body
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if item_id.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Item ID required" })),
        )
            .into_response();
    }
    let key = if body.get("kind").and_then(|v| v.as_str()) == Some("favorite") {
        "marketFavorites"
    } else {
        "marketLikes"
    };
    let mut lib = read_library();
    let arr: Vec<String> = lib
        .get(key)
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let exists = arr.contains(&item_id);
    let next: Vec<String> = if exists {
        arr.into_iter().filter(|x| x != &item_id).collect()
    } else {
        let mut v = vec![item_id];
        v.extend(arr);
        v
    };
    lib[key] = json!(next);
    let saved = write_library(&lib);
    Json(json!({
        "active": !exists,
        "marketLikes": saved["marketLikes"],
        "marketFavorites": saved["marketFavorites"]
    }))
    .into_response()
}

async fn api_discover(State(state): State<AppState>) -> Response {
    match state.sc.get_discover(&current_oauth_token()).await {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_search(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let q = params.get("q").map(|s| s.trim()).unwrap_or("");
    if q.is_empty() {
        return Json(json!({
            "query": "",
            "type": "all",
            "tracks": [],
            "playlists": [],
            "users": [],
            "hasMore": false
        }))
        .into_response();
    }
    let kind = params.get("type").map(|s| s.as_str()).unwrap_or("all");
    let limit = params
        .get("limit")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(24)
        .clamp(1, 40);
    let offset = params
        .get("offset")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(0);
    match state
        .sc
        .search_soundcloud(q, kind, limit, offset, &current_oauth_token())
        .await
    {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_suggest(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Json<Value> {
    let q = params.get("q").map(|s| s.as_str()).unwrap_or("");
    let suggestions = state
        .sc
        .get_search_suggestions(q, &current_oauth_token())
        .await
        .unwrap_or_default();
    Json(json!({ "suggestions": suggestions }))
}

async fn api_resolve(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let target_url = params.get("url").map(|s| s.trim()).unwrap_or("");
    if !target_url.contains("soundcloud.com") && !target_url.contains("on.soundcloud.com") {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Нужна ссылка на SoundCloud" })),
        )
            .into_response();
    }
    match state.sc.resolve_url(target_url, &current_oauth_token()).await {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 404),
    }
}

async fn api_track_details(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    match state
        .sc
        .get_track_details(&id, &current_oauth_token())
        .await
    {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_track_related(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    match state
        .sc
        .get_related_tracks(&id, &current_oauth_token())
        .await
    {
        Ok(tracks) => Json(json!({ "tracks": tracks })).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_track_stream(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    match state
        .sc
        .resolve_track_stream(&id, &current_oauth_token())
        .await
    {
        Ok(resolved) => {
            let proxied_url = if resolved.stream_type == "hls" {
                format!("/api/hls?url={}", urlencoding::encode(&resolved.stream_url))
            } else {
                format!(
                    "/api/proxy?url={}",
                    urlencoding::encode(&resolved.stream_url)
                )
            };
            Json(json!({
                "type": resolved.stream_type,
                "url": proxied_url,
                "quality": resolved.quality,
                "isPreview": resolved.is_preview,
                "duration": resolved.duration,
                "fullDuration": resolved.full_duration
            }))
            .into_response()
        }
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_track_download(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let resolved = match state
        .sc
        .resolve_track_stream(&id, &current_oauth_token())
        .await
    {
        Ok(r) => r,
        Err(err) => return sc_error_response(err, 500),
    };

    let fallback_name = format!("soundcloud-{id}");
    let raw_name: String = FILENAME_SANITIZE_RE
        .replace_all(
            params
                .get("name")
                .map(|s| s.as_str())
                .unwrap_or(&fallback_name),
            "_",
        )
        .chars()
        .take(120)
        .collect();

    if resolved.stream_type == "progressive" {
        let Ok(upstream) = state.sc.http.get(&resolved.stream_url).send().await else {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": "Ошибка загрузки аудиопотока" })),
            )
                .into_response();
        };
        if !upstream.status().is_success() {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": "Ошибка загрузки аудиопотока" })),
            )
                .into_response();
        }
        let Ok(buf) = upstream.bytes().await else {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": "Ошибка чтения аудиопотока" })),
            )
                .into_response();
        };
        let disp = format!(
            "attachment; filename*=UTF-8''{}",
            urlencoding::encode(&format!("{raw_name}.mp3"))
        );
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "audio/mpeg")
            .header("X-Track-Ext", "mp3")
            .header(header::ACCESS_CONTROL_EXPOSE_HEADERS, "X-Track-Ext")
            .header(header::CONTENT_DISPOSITION, disp)
            .body(Body::from(buf))
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
    }

    // HLS: fetch manifest, grab init map + all segments, download in parallel batches of 6
    let Ok(m3u8_res) = state.sc.http.get(&resolved.stream_url).send().await else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Не удалось получить HLS манифест" })),
        )
            .into_response();
    };
    if !m3u8_res.status().is_success() {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Не удалось получить HLS манифест" })),
        )
            .into_response();
    }
    let manifest = m3u8_res.text().await.unwrap_or_default();
    let Ok(base_url) = Url::parse(&resolved.stream_url) else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Некорректный URL манифеста" })),
        )
            .into_response();
    };

    let lines: Vec<&str> = manifest
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .collect();

    let raw_map_uri = lines
        .iter()
        .find(|l| l.starts_with("#EXT-X-MAP:"))
        .and_then(|l| HLS_URI_RE.captures(l))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string());

    let mut urls_to_fetch = Vec::new();
    if let Some(ref map_uri) = raw_map_uri {
        if let Ok(u) = base_url.join(map_uri) {
            urls_to_fetch.push(u.to_string());
        }
    }
    for line in &lines {
        if !line.starts_with('#') {
            if let Ok(u) = base_url.join(line) {
                urls_to_fetch.push(u.to_string());
            }
        }
    }

    if urls_to_fetch.is_empty() {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Аудиосегменты не найдены" })),
        )
            .into_response();
    }

    let mut full_audio = Vec::new();
    for batch in urls_to_fetch.chunks(6) {
        let futs = batch.iter().map(|u| {
            let http = state.sc.http.clone();
            let u = u.clone();
            async move {
                let r = http.get(&u).send().await.map_err(|e| e.to_string())?;
                if !r.status().is_success() {
                    return Err(format!("Сегмент вернул {}", r.status().as_u16()));
                }
                r.bytes().await.map_err(|e| e.to_string())
            }
        });
        let results = join_all(futs).await;
        for item in results {
            match item {
                Ok(b) => full_audio.extend_from_slice(&b),
                Err(e) => {
                    return (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(json!({ "error": e })),
                    )
                        .into_response();
                }
            }
        }
    }

    let is_fmp4 = raw_map_uri.is_some();
    let ext = if is_fmp4 { "m4a" } else { "mp3" };
    let ct = if is_fmp4 { "audio/mp4" } else { "audio/mpeg" };
    let disp = format!(
        "attachment; filename*=UTF-8''{}",
        urlencoding::encode(&format!("{raw_name}.{ext}"))
    );

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, ct)
        .header("X-Track-Ext", ext)
        .header(header::ACCESS_CONTROL_EXPOSE_HEADERS, "X-Track-Ext")
        .header(header::CONTENT_DISPOSITION, disp)
        .body(Body::from(full_audio))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn api_waveform(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let url = params.get("url").map(|s| s.as_str()).unwrap_or("");
    match state.sc.get_waveform(url).await {
        Ok(Some(data)) => Json(data).into_response(),
        Ok(None) => (StatusCode::NOT_FOUND, Json(json!({ "peaks": [] }))).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_playlist_details(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    match state
        .sc
        .get_playlist_details(&id, false, &current_oauth_token())
        .await
    {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_system_playlist_details(
    State(state): State<AppState>,
    AxumPath(urn): AxumPath<String>,
) -> Response {
    match state
        .sc
        .get_playlist_details(&urn, true, &current_oauth_token())
        .await
    {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_user_profile(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Response {
    match state.sc.get_user_profile(&id, &current_oauth_token()).await {
        Ok(data) => Json(data).into_response(),
        Err(err) => sc_error_response(err, 500),
    }
}

async fn api_hls(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let target_url = params.get("url").map(|s| s.as_str()).unwrap_or("");
    if !is_allowed_host(target_url, ALLOWED_MEDIA_HOSTS) {
        return (StatusCode::BAD_REQUEST, "Invalid media URL").into_response();
    }
    let Ok(upstream) = state.sc.http.get(target_url).send().await else {
        return (StatusCode::BAD_GATEWAY, "Failed to fetch HLS manifest").into_response();
    };
    if !upstream.status().is_success() {
        return (
            StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
            "Failed to fetch HLS manifest",
        )
            .into_response();
    }
    let manifest = upstream.text().await.unwrap_or_default();
    let Ok(base_url) = Url::parse(target_url) else {
        return (StatusCode::BAD_REQUEST, "Invalid media URL").into_response();
    };

    let rewrite = |raw_uri: &str| -> String {
        let abs = base_url
            .join(raw_uri)
            .map(|u| u.to_string())
            .unwrap_or_else(|_| raw_uri.to_string());
        format!("/api/proxy?url={}", urlencoding::encode(&abs))
    };

    let rewritten = manifest
        .lines()
        .map(|line| {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return line.to_string();
            }
            if trimmed.starts_with('#') {
                HLS_URI_RE
                    .replace_all(line, |caps: &regex::Captures| {
                        let uri = caps.get(1).map(|m| m.as_str()).unwrap_or("");
                        format!(r#"URI="{}""#, rewrite(uri))
                    })
                    .to_string()
            } else {
                rewrite(trimmed)
            }
        })
        .collect::<Vec<_>>()
        .join("\n");

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/vnd.apple.mpegurl")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::CACHE_CONTROL, "no-cache")
        .body(Body::from(rewritten))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn api_proxy(
    State(state): State<AppState>,
    req_headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let target_url = params.get("url").map(|s| s.as_str()).unwrap_or("");
    if !is_allowed_host(target_url, ALLOWED_MEDIA_HOSTS) {
        return (StatusCode::BAD_REQUEST, "Invalid proxy URL").into_response();
    }

    let mut req = state.sc.http.get(target_url);
    if let Some(range) = req_headers.get(header::RANGE) {
        if let Ok(s) = range.to_str() {
            req = req.header(header::RANGE, s);
        }
    }

    let upstream = match req.send().await {
        Ok(r) => r,
        Err(e) => {
            return (StatusCode::BAD_GATEWAY, format!("Proxy error: {e}")).into_response();
        }
    };

    let status = StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::OK);
    let mut builder = Response::builder().status(status);

    for hname in [
        header::CONTENT_TYPE,
        header::CONTENT_LENGTH,
        header::CONTENT_RANGE,
        header::ACCEPT_RANGES,
        header::CACHE_CONTROL,
    ] {
        if let Some(val) = upstream.headers().get(&hname) {
            if let Ok(hv) = HeaderValue::from_bytes(val.as_bytes()) {
                builder = builder.header(hname, hv);
            }
        }
    }
    builder = builder
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header("Cross-Origin-Resource-Policy", "cross-origin");

    let stream = upstream.bytes_stream();
    builder
        .body(Body::from_stream(stream))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

// =========================================================================
// Persistent Local Library Handlers
// =========================================================================

async fn api_get_library() -> Json<Value> {
    Json(read_library())
}

async fn api_library_like(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Response {
    let Some(track) = body.get("track").filter(|t| t.get("id").is_some()).cloned() else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Track required" })),
        )
            .into_response();
    };
    let track_id = track.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    let token = current_oauth_token();
    if token.is_empty() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Войдите в аккаунт SoundCloud, чтобы ставить лайки" })),
        )
            .into_response();
    }

    let mut lib = read_library();
    let existing = lib
        .get("likedTracks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let exists = existing
        .iter()
        .any(|t| t.get("id").and_then(|v| v.as_i64()) == Some(track_id));
    let next_liked = !exists;

    if let Err(err) = state
        .sc
        .set_track_like_sc(track_id, next_liked, &token)
        .await
    {
        if err.captcha_required {
            let permalink = track
                .get("permalinkUrl")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("https://soundcloud.com/you/likes");
            return (
                StatusCode::FORBIDDEN,
                Json(json!({
                    "error": "SoundCloud запросил проверку CAPTCHA, чтобы сохранить лайк в вашем аккаунте",
                    "captchaRequired": true,
                    "captchaUrl": permalink,
                    "syncedSC": false
                })),
            )
                .into_response();
        }
        return sc_error_response(err, 502);
    }

    let mut next_tracks: Vec<Value> = existing
        .into_iter()
        .filter(|t| t.get("id").and_then(|v| v.as_i64()) != Some(track_id))
        .collect();
    if !exists {
        next_tracks.insert(0, track);
    }
    lib["likedTracks"] = Value::Array(next_tracks.clone());
    write_library(&lib);

    Json(json!({
        "liked": next_liked,
        "syncedSC": true,
        "scError": "",
        "likedTracks": next_tracks
    }))
    .into_response()
}

async fn api_library_history(Json(body): Json<Value>) -> Response {
    let Some(track) = body.get("track").filter(|t| t.get("id").is_some()).cloned() else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Track required" })),
        )
            .into_response();
    };
    let track_id = track.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    let mut lib = read_library();
    let mut history: Vec<Value> = lib
        .get("history")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|t| t.get("id").and_then(|v| v.as_i64()) != Some(track_id))
        .collect();
    history.insert(0, track);
    history.truncate(80);
    lib["history"] = Value::Array(history.clone());
    write_library(&lib);
    Json(json!({ "history": history })).into_response()
}

async fn api_library_follow(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Response {
    let Some(artist) = body
        .get("artist")
        .filter(|a| a.get("id").is_some())
        .cloned()
    else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Artist required" })),
        )
            .into_response();
    };
    let artist_id = artist.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    let token = current_oauth_token();
    if token.is_empty() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Войдите в аккаунт SoundCloud, чтобы подписываться на артистов" })),
        )
            .into_response();
    }

    let mut lib = read_library();
    let existing = lib
        .get("followedArtists")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let exists = existing
        .iter()
        .any(|a| a.get("id").and_then(|v| v.as_i64()) == Some(artist_id));
    let next_followed = !exists;

    if let Err(err) = state
        .sc
        .set_follow_user_sc(artist_id, next_followed, &token)
        .await
    {
        if err.captcha_required {
            let permalink = artist
                .get("permalinkUrl")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("https://soundcloud.com/you/following");
            return (
                StatusCode::FORBIDDEN,
                Json(json!({
                    "error": "SoundCloud запросил проверку CAPTCHA для подписки",
                    "captchaRequired": true,
                    "captchaUrl": permalink,
                    "syncedSC": false
                })),
            )
                .into_response();
        }
        return sc_error_response(err, 502);
    }

    let mut next_list: Vec<Value> = existing
        .into_iter()
        .filter(|a| a.get("id").and_then(|v| v.as_i64()) != Some(artist_id))
        .collect();
    if !exists {
        next_list.insert(0, artist);
    }
    lib["followedArtists"] = Value::Array(next_list.clone());
    write_library(&lib);

    Json(json!({
        "followed": next_followed,
        "syncedSC": true,
        "followedArtists": next_list
    }))
    .into_response()
}

async fn api_library_create_playlist(Json(body): Json<Value>) -> Response {
    let name = body
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if name.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Playlist name required" })),
        )
            .into_response();
    }
    let description = body
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let mut lib = read_library();
    let playlist = json!({
        "id": format!("pl-{}", Utc::now().timestamp_millis()),
        "name": name,
        "description": description,
        "createdAt": Utc::now().to_rfc3339(),
        "tracks": []
    });
    let mut playlists = lib
        .get("playlists")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    playlists.insert(0, playlist.clone());
    lib["playlists"] = Value::Array(playlists.clone());
    write_library(&lib);
    Json(json!({ "playlist": playlist, "playlists": playlists })).into_response()
}

async fn api_library_delete_playlist(AxumPath(id): AxumPath<String>) -> Json<Value> {
    let mut lib = read_library();
    let filtered: Vec<Value> = lib
        .get("playlists")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()))
        .collect();
    lib["playlists"] = Value::Array(filtered.clone());
    write_library(&lib);
    Json(json!({ "playlists": filtered }))
}

async fn api_library_playlist_tracks(
    AxumPath(id): AxumPath<String>,
    Json(body): Json<Value>,
) -> Response {
    let Some(track) = body.get("track").filter(|t| t.get("id").is_some()).cloned() else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Track required" })),
        )
            .into_response();
    };
    let track_id = track.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    let action = body.get("action").and_then(|v| v.as_str()).unwrap_or("add");

    let mut lib = read_library();
    let Some(playlists) = lib.get_mut("playlists").and_then(|v| v.as_array_mut()) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Playlist not found" })),
        )
            .into_response();
    };
    let Some(pl) = playlists
        .iter_mut()
        .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
    else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Playlist not found" })),
        )
            .into_response();
    };

    let mut tracks = pl
        .get("tracks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if action == "remove" {
        tracks.retain(|t| t.get("id").and_then(|v| v.as_i64()) != Some(track_id));
    } else if !tracks
        .iter()
        .any(|t| t.get("id").and_then(|v| v.as_i64()) == Some(track_id))
    {
        tracks.insert(0, track);
    }
    pl["tracks"] = Value::Array(tracks);
    let pl_clone = pl.clone();
    let saved = write_library(&lib);
    Json(json!({ "playlist": pl_clone, "playlists": saved["playlists"] })).into_response()
}

async fn api_library_save_eq(Json(body): Json<Value>) -> Response {
    let name = body
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let bands: Option<Vec<f64>> = body
        .get("bands")
        .and_then(|v| v.as_array())
        .filter(|a| a.len() == 10)
        .map(|a| {
            a.iter()
                .map(|n| n.as_f64().unwrap_or(0.0).clamp(-12.0, 12.0))
                .collect()
        });
    let Some(bands) = bands else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Нужны название и 10 полос EQ" })),
        )
            .into_response();
    };
    if name.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Нужны название и 10 полос EQ" })),
        )
            .into_response();
    }

    let mut lib = read_library();
    let preset = json!({
        "id": format!("eq-{}", Utc::now().timestamp_millis()),
        "name": name,
        "bands": bands,
        "createdAt": Utc::now().to_rfc3339()
    });
    let mut presets = lib
        .get("customEqPresets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    presets.insert(0, preset.clone());
    lib["customEqPresets"] = Value::Array(presets.clone());
    write_library(&lib);
    Json(json!({ "preset": preset, "customEqPresets": presets })).into_response()
}

async fn api_library_delete_eq(AxumPath(id): AxumPath<String>) -> Json<Value> {
    let mut lib = read_library();
    let filtered: Vec<Value> = lib
        .get("customEqPresets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()))
        .collect();
    lib["customEqPresets"] = Value::Array(filtered.clone());
    write_library(&lib);
    Json(json!({ "customEqPresets": filtered }))
}

async fn api_library_save_theme(Json(body): Json<Value>) -> Response {
    let name = body
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if name.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Укажите название пресета темы" })),
        )
            .into_response();
    }
    let mut lib = read_library();
    let short_name: String = name.chars().take(48).collect();
    let preset = json!({
        "id": format!("thm-{}", Utc::now().timestamp_millis()),
        "name": short_name,
        "createdAt": Utc::now().to_rfc3339(),
        "settings": pick_visual_settings(&lib["settings"])
    });
    let mut presets = lib
        .get("themePresets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    presets.insert(0, preset.clone());
    lib["themePresets"] = Value::Array(presets.clone());
    write_library(&lib);
    Json(json!({ "preset": preset, "themePresets": presets })).into_response()
}

async fn api_library_delete_theme(AxumPath(id): AxumPath<String>) -> Json<Value> {
    let mut lib = read_library();
    let filtered: Vec<Value> = lib
        .get("themePresets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()))
        .collect();
    lib["themePresets"] = Value::Array(filtered.clone());
    write_library(&lib);
    Json(json!({ "themePresets": filtered }))
}

async fn api_fonts_get(AxumPath(file): AxumPath<String>) -> Response {
    let Some(p) = get_custom_font_path(&file) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let Ok(bytes) = fs::read(&p) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let ct = match p
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
        .as_str()
    {
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    };
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, ct)
        .header(header::CACHE_CONTROL, "public, max-age=31536000")
        .body(Body::from(bytes))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn api_fonts_upload(Json(body): Json<Value>) -> Response {
    let file_name = body.get("fileName").and_then(|v| v.as_str()).unwrap_or("");
    let data_url = body.get("dataUrl").and_then(|v| v.as_str()).unwrap_or("");
    match save_custom_font_from_data_url(file_name, data_url) {
        Ok(font) => {
            let mut lib = read_library();
            let mut fonts = lib
                .get("customFonts")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            fonts.insert(0, font.clone());
            lib["customFonts"] = Value::Array(fonts.clone());
            write_library(&lib);
            Json(json!({ "font": font, "customFonts": fonts })).into_response()
        }
        Err(msg) => (StatusCode::BAD_REQUEST, Json(json!({ "error": msg }))).into_response(),
    }
}

async fn api_fonts_delete(AxumPath(id): AxumPath<String>) -> Json<Value> {
    let mut lib = read_library();
    let fonts = lib
        .get("customFonts")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if let Some(target) = fonts
        .iter()
        .find(|f| f.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
    {
        if let Some(fname) = target.get("fileName").and_then(|v| v.as_str()) {
            delete_custom_font_file(fname);
        }
    }
    let filtered: Vec<Value> = fonts
        .into_iter()
        .filter(|f| f.get("id").and_then(|v| v.as_str()) != Some(id.as_str()))
        .collect();
    lib["customFonts"] = Value::Array(filtered.clone());
    if lib["settings"]["fontDisplay"].as_str() == Some(id.as_str()) {
        lib["settings"]["fontDisplay"] = json!("tektur");
    }
    if lib["settings"]["fontUi"].as_str() == Some(id.as_str()) {
        lib["settings"]["fontUi"] = json!("onest");
    }
    let saved = write_library(&lib);
    Json(json!({ "customFonts": filtered, "settings": saved["settings"] }))
}

async fn api_lyrics(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Json<Value> {
    let title = params.get("title").map(|s| s.trim()).unwrap_or("");
    let artist = params.get("artist").map(|s| s.trim()).unwrap_or("");
    let duration = params
        .get("duration")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0);
    let artist_avatar = params.get("artistAvatar").map(|s| s.trim()).unwrap_or("");
    let manual_query = params.get("q").map(|s| s.trim()).unwrap_or("");

    let data = state
        .lyrics
        .get_track_lyrics_and_media(
            &state.sc,
            &current_oauth_token(),
            title,
            artist,
            duration,
            artist_avatar,
            "",
            manual_query,
        )
        .await;
    Json(data)
}

async fn api_app_icon_custom_png() -> Response {
    let Some(p) = get_custom_icon_png_path() else {
        return StatusCode::NOT_FOUND.into_response();
    };
    send_file_response(&p, "no-cache")
}

async fn api_app_icon_select(Json(body): Json<Value>) -> Response {
    let icon_id = body
        .get("iconId")
        .and_then(|v| v.as_str())
        .unwrap_or("anime");
    if icon_id != "custom" && !BUILTIN_ICON_IDS.contains(&icon_id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Неизвестная иконка" })),
        )
            .into_response();
    }
    let ico_path = resolve_icon_ico_path(icon_id);
    let mut lib = read_library();
    lib["settings"]["appIcon"] = json!(icon_id);
    let saved = write_library(&lib);

    let ico_for_shortcut = ico_path.clone();
    let shortcut_updated =
        tokio::task::spawn_blocking(move || update_desktop_shortcut_icon(&ico_for_shortcut))
            .await
            .unwrap_or(false);

    Json(json!({
        "ok": true,
        "iconId": icon_id,
        "icoPath": ico_path.to_string_lossy(),
        "shortcutUpdated": shortcut_updated,
        "settings": saved["settings"]
    }))
    .into_response()
}

async fn api_app_icon_upload(Json(body): Json<Value>) -> Response {
    let data_url = body.get("dataUrl").and_then(|v| v.as_str()).unwrap_or("");
    match save_custom_icon_from_png_data_url(data_url) {
        Ok(ico_path) => {
            let mut lib = read_library();
            lib["settings"]["appIcon"] = json!("custom");
            let saved = write_library(&lib);

            let ico_for_shortcut = ico_path.clone();
            let shortcut_updated = tokio::task::spawn_blocking(move || {
                update_desktop_shortcut_icon(&ico_for_shortcut)
            })
            .await
            .unwrap_or(false);

            Json(json!({
                "ok": true,
                "iconId": "custom",
                "icoPath": ico_path.to_string_lossy(),
                "shortcutUpdated": shortcut_updated,
                "settings": saved["settings"]
            }))
            .into_response()
        }
        Err(msg) => (StatusCode::BAD_REQUEST, Json(json!({ "error": msg }))).into_response(),
    }
}

async fn api_library_patch_settings(
    State(state): State<AppState>,
    Json(incoming): Json<Value>,
) -> Json<Value> {
    let mut lib = read_library();
    let has_rpc = incoming.get("rpc").is_some();

    if let (Some(dest), Some(src)) = (
        lib.get_mut("settings").and_then(|s| s.as_object_mut()),
        incoming.as_object(),
    ) {
        for (k, v) in src {
            if k == "oauthToken" || k == "scCookies" {
                continue; // Credentials are isolated in auth.dpapi, never saved in library.json!
            }
            if k == "rpc" {
                if let Some(rpc_in) = v.as_object() {
                    let mut next_rpc = dest
                        .get("rpc")
                        .and_then(|r| r.as_object())
                        .cloned()
                        .unwrap_or_default();
                    for (rk, rv) in rpc_in {
                        next_rpc.insert(rk.clone(), rv.clone());
                    }
                    dest.insert("rpc".into(), Value::Object(next_rpc));
                }
            } else {
                dest.insert(k.clone(), v.clone());
            }
        }
    }

    let saved = write_library(&lib);
    if has_rpc {
        if let Some(rpc_cfg) = saved.get("settings").and_then(|s| s.get("rpc")) {
            state.rpc.configure(rpc_cfg);
        }
    }

    Json(json!({
        "settings": saved["settings"],
        "rpc": state.rpc.get_status()
    }))
}

async fn serve_embedded_static(uri: Uri) -> Response {
    let raw_path = uri.path().trim_start_matches('/');
    let path = if raw_path.is_empty() {
        "index.html"
    } else {
        raw_path
    };

    if let Some(file) = DistAssets::get(path) {
        let mime = mime_guess::from_path(path).first_or_octet_stream();
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, mime.as_ref())
            .body(Body::from(file.data.into_owned()))
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
    }

    // SPA fallback to index.html for non-API routes
    if !raw_path.starts_with("api/") {
        if let Some(index) = DistAssets::get("index.html") {
            return Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
                .body(Body::from(index.data.into_owned()))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
        }
    }

    StatusCode::NOT_FOUND.into_response()
}
