use serde_json::{json, Value};
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use uuid::Uuid;

const OP_HANDSHAKE: i32 = 0;
const OP_FRAME: i32 = 1;
const OP_CLOSE: i32 = 2;
const OP_PING: i32 = 3;
#[allow(dead_code)]
const OP_PONG: i32 = 4;

pub fn rpc_icon_presets() -> Value {
    json!({
        "soundcloud": "https://cdn-icons-png.flaticon.com/512/145/145809.png",
        "aura": "https://cdn-icons-png.flaticon.com/512/3844/3844724.png",
        "vinyl": "https://cdn-icons-png.flaticon.com/512/1029/1029183.png",
        "headphones": "https://cdn-icons-png.flaticon.com/512/27/27130.png",
        "fire": "https://cdn-icons-png.flaticon.com/512/785/785116.png",
        "moon": "https://cdn-icons-png.flaticon.com/512/1823/1823397.png",
        "star": "https://cdn-icons-png.flaticon.com/512/1828/1828884.png",
        "crown": "https://cdn-icons-png.flaticon.com/512/6941/6941697.png",
        "skull": "https://cdn-icons-png.flaticon.com/512/2377/2377810.png",
        "play": "https://cdn-icons-png.flaticon.com/512/727/727245.png",
        "pause": "https://cdn-icons-png.flaticon.com/512/2920/2920686.png",
        "wave": "https://cdn-icons-png.flaticon.com/512/651/651717.png"
    })
}

fn preset_url(key: &str) -> Option<&'static str> {
    match key {
        "soundcloud" => Some("https://cdn-icons-png.flaticon.com/512/145/145809.png"),
        "aura" => Some("https://cdn-icons-png.flaticon.com/512/3844/3844724.png"),
        "vinyl" => Some("https://cdn-icons-png.flaticon.com/512/1029/1029183.png"),
        "headphones" => Some("https://cdn-icons-png.flaticon.com/512/27/27130.png"),
        "fire" => Some("https://cdn-icons-png.flaticon.com/512/785/785116.png"),
        "moon" => Some("https://cdn-icons-png.flaticon.com/512/1823/1823397.png"),
        "star" => Some("https://cdn-icons-png.flaticon.com/512/1828/1828884.png"),
        "crown" => Some("https://cdn-icons-png.flaticon.com/512/6941/6941697.png"),
        "skull" => Some("https://cdn-icons-png.flaticon.com/512/2377/2377810.png"),
        "play" => Some("https://cdn-icons-png.flaticon.com/512/727/727245.png"),
        "pause" => Some("https://cdn-icons-png.flaticon.com/512/2920/2920686.png"),
        "wave" => Some("https://cdn-icons-png.flaticon.com/512/651/651717.png"),
        _ => None,
    }
}

fn encode_packet(op: i32, data: &Value) -> Vec<u8> {
    let payload = data.to_string().into_bytes();
    let mut buf = Vec::with_capacity(8 + payload.len());
    buf.extend_from_slice(&op.to_le_bytes());
    buf.extend_from_slice(&(payload.len() as i32).to_le_bytes());
    buf.extend_from_slice(&payload);
    buf
}

fn format_template(tpl: &str, title: &str, artist: &str, genre: &str, quality: &str, fx: &str) -> String {
    if tpl.is_empty() {
        return String::new();
    }
    let mut out = tpl.to_string();
    for (pat, val) in [
        ("{title}", title),
        ("{TITLE}", title),
        ("{artist}", artist),
        ("{ARTIST}", artist),
        ("{genre}", if genre.is_empty() { "SoundCloud" } else { genre }),
        ("{quality}", if quality.is_empty() { "AAC 160K" } else { quality }),
        ("{fx}", if fx.is_empty() { "Original" } else { fx }),
    ] {
        out = out.replace(pat, val);
    }
    out.trim().chars().take(128).collect()
}

fn resolve_icon_value(choice: &str, custom_url: &str, fallback_artwork: &str) -> Option<String> {
    if choice.is_empty() || choice == "none" {
        return None;
    }
    if choice == "artwork" {
        if !fallback_artwork.is_empty() {
            return Some(fallback_artwork.to_string());
        }
        return preset_url("soundcloud").map(|s| s.to_string());
    }
    if choice == "custom" {
        let trimmed = custom_url.trim();
        return if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        };
    }
    Some(
        preset_url(choice)
            .map(|s| s.to_string())
            .unwrap_or_else(|| choice.to_string()),
    )
}

#[derive(Default)]
struct RpcState {
    enabled: bool,
    connected: bool,
    client_id: String,
    discord_user: Option<Value>,
    last_error: String,
    last_payload: Option<Value>,
    last_config: Option<Value>,
    #[cfg(windows)]
    pipe: Option<std::fs::File>,
    generation: u64,
}

pub struct DiscordRpcManager {
    state: Arc<Mutex<RpcState>>,
}

impl DiscordRpcManager {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            state: Arc::new(Mutex::new(RpcState::default())),
        })
    }

    pub fn get_status(&self) -> Value {
        let guard = self.state.lock().unwrap_or_else(|e| e.into_inner());
        json!({
            "enabled": guard.enabled,
            "connected": guard.connected,
            "clientId": guard.client_id,
            "discordUser": guard.discord_user,
            "lastError": guard.last_error
        })
    }

    pub fn disconnect(&self) {
        let mut guard = self.state.lock().unwrap_or_else(|e| e.into_inner());
        guard.generation = guard.generation.wrapping_add(1);
        #[cfg(windows)]
        {
            if guard.connected {
                if let Some(ref mut pipe) = guard.pipe {
                    drain_pipe_nonblocking(pipe);
                    let clear = json!({
                        "cmd": "SET_ACTIVITY",
                        "args": { "pid": std::process::id(), "activity": Value::Null },
                        "nonce": Uuid::new_v4().to_string()
                    });
                    let _ = pipe.write_all(&encode_packet(OP_FRAME, &clear));
                }
            }
            guard.pipe = None;
        }
        guard.connected = false;
        guard.discord_user = None;
    }

    pub fn configure(&self, rpc_config: &Value) {
        let next_enabled = rpc_config
            .get("enabled")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let next_client_id = rpc_config
            .get("clientId")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();

        let (need_connect, need_apply) = {
            let mut guard = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let changed = next_enabled != guard.enabled || next_client_id != guard.client_id;
            guard.last_config = Some(rpc_config.clone());
            guard.enabled = next_enabled;
            guard.client_id = next_client_id.clone();

            if !next_enabled {
                guard.last_error.clear();
                (false, false)
            } else if next_client_id.len() < 15
                || next_client_id.len() > 22
                || !next_client_id.chars().all(|c| c.is_ascii_digit())
            {
                guard.last_error =
                    "Укажите корректный Discord Application ID (18–20 цифр)".to_string();
                (false, false)
            } else if changed || !guard.connected {
                (true, false)
            } else {
                (false, guard.connected && guard.last_payload.is_some())
            }
        };

        if !next_enabled
            || next_client_id.len() < 15
            || next_client_id.len() > 22
            || !next_client_id.chars().all(|c| c.is_ascii_digit())
        {
            self.disconnect();
            return;
        }

        if need_connect {
            self.disconnect();
            self.spawn_connector();
        } else if need_apply {
            let payload_opt = self
                .state
                .lock()
                .ok()
                .and_then(|g| g.last_payload.clone());
            if let Some(payload) = payload_opt {
                self.apply_activity(&payload, Some(rpc_config));
            }
        }
    }

    fn spawn_connector(&self) {
        let state = Arc::clone(&self.state);
        let my_gen = {
            let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
            guard.generation = guard.generation.wrapping_add(1);
            guard.last_error.clear();
            guard.generation
        };

        thread::spawn(move || {
            loop {
                let (enabled, client_id) = {
                    let guard = state.lock().unwrap_or_else(|e| e.into_inner());
                    if guard.generation != my_gen || !guard.enabled || guard.client_id.is_empty() {
                        return;
                    }
                    (guard.enabled, guard.client_id.clone())
                };
                if !enabled {
                    return;
                }

                #[cfg(windows)]
                {
                    if let Some(mut pipe) = try_open_discord_pipe() {
                        let handshake = encode_packet(
                            OP_HANDSHAKE,
                            &json!({ "v": 1, "client_id": client_id }),
                        );
                        if pipe.write_all(&handshake).is_ok() {
                            if let Ok((op, body)) = read_packet(&mut pipe) {
                                if op == OP_FRAME
                                    && body.get("evt").and_then(|v| v.as_str()) == Some("READY")
                                {
                                    let ds_user = body
                                        .get("data")
                                        .and_then(|d| d.get("user"))
                                        .map(|u| {
                                            let uid =
                                                u.get("id").and_then(|v| v.as_str()).unwrap_or("");
                                            let uname = u
                                                .get("username")
                                                .and_then(|v| v.as_str())
                                                .unwrap_or("");
                                            let gname = u
                                                .get("global_name")
                                                .and_then(|v| v.as_str())
                                                .filter(|s| !s.is_empty())
                                                .unwrap_or(uname);
                                            let av = u
                                                .get("avatar")
                                                .and_then(|v| v.as_str())
                                                .map(|a| {
                                                    format!(
                                                        "https://cdn.discordapp.com/avatars/{uid}/{a}.png?size=128"
                                                    )
                                                })
                                                .unwrap_or_default();
                                            json!({
                                                "id": uid,
                                                "username": gname,
                                                "tag": uname,
                                                "avatar": av
                                            })
                                        });

                                    let (last_payload, last_config) = {
                                        let mut guard =
                                            state.lock().unwrap_or_else(|e| e.into_inner());
                                        if guard.generation != my_gen {
                                            return;
                                        }
                                        guard.connected = true;
                                        guard.last_error.clear();
                                        guard.discord_user = ds_user;
                                        guard.pipe = Some(pipe);
                                        (guard.last_payload.clone(), guard.last_config.clone())
                                    };

                                    if let (Some(p), Some(c)) = (last_payload, last_config) {
                                        send_activity_locked(&state, &p, &c);
                                    }

                                    // Keepalive / monitor loop (drain inbound replies so OS pipe buffer NEVER fills up!)
                                    loop {
                                        for _ in 0..40 {
                                            thread::sleep(Duration::from_millis(500));
                                            let guard =
                                                state.lock().unwrap_or_else(|e| e.into_inner());
                                            if guard.generation != my_gen || !guard.enabled {
                                                return;
                                            }
                                            if !guard.connected || guard.pipe.is_none() {
                                                break;
                                            }
                                        }
                                        let mut guard =
                                            state.lock().unwrap_or_else(|e| e.into_inner());
                                        if guard.generation != my_gen || !guard.enabled {
                                            return;
                                        }
                                        if !guard.connected || guard.pipe.is_none() {
                                            break;
                                        }
                                        // Drain any pending PONG/SET_ACTIVITY replies, then send PING
                                        if let Some(ref mut p) = guard.pipe {
                                            drain_pipe_nonblocking(p);
                                            let ping = encode_packet(OP_PING, &json!({}));
                                            if p.write_all(&ping).is_err() {
                                                guard.connected = false;
                                                guard.pipe = None;
                                                guard.last_error =
                                                    "Соединение с Discord потеряно".into();
                                                break;
                                            }
                                        }
                                    }
                                    continue;
                                } else if op == OP_CLOSE {
                                    let msg = body
                                        .get("message")
                                        .and_then(|v| v.as_str())
                                        .unwrap_or(
                                            "Discord закрыл соединение (проверьте Application ID)",
                                        )
                                        .to_string();
                                    let mut guard =
                                        state.lock().unwrap_or_else(|e| e.into_inner());
                                    guard.connected = false;
                                    guard.last_error = msg;
                                }
                            } else {
                                let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
                                guard.connected = false;
                                guard.last_error = "Discord открыт, но не ответил на Application ID — нажмите «Сбросить ID на рабочий»".into();
                            }
                        }
                    } else {
                        let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
                        guard.connected = false;
                        guard.last_error =
                            "Discord не найден (запустите десктопный Discord на ПК)".into();
                    }
                }

                // Wait 8s before retry, waking early if generation changes
                for _ in 0..16 {
                    thread::sleep(Duration::from_millis(500));
                    let guard = state.lock().unwrap_or_else(|e| e.into_inner());
                    if guard.generation != my_gen || !guard.enabled {
                        return;
                    }
                }
            }
        });
    }

    pub fn apply_activity(&self, playback: &Value, rpc_config: Option<&Value>) {
        let cfg = {
            let mut guard = self.state.lock().unwrap_or_else(|e| e.into_inner());
            guard.last_payload = Some(playback.clone());
            if let Some(c) = rpc_config {
                guard.last_config = Some(c.clone());
            }
            if !guard.connected {
                return;
            }
            match guard.last_config.clone() {
                Some(c) if c.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false) => c,
                _ => return,
            }
        };
        send_activity_locked(&self.state, playback, &cfg);
    }
}

fn send_activity_locked(state: &Arc<Mutex<RpcState>>, playback: &Value, cfg: &Value) {
    let track = playback.get("track").filter(|v| v.is_object());
    let is_playing = playback
        .get("isPlaying")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let show_when_idle = cfg
        .get("showWhenIdle")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let show_when_paused = cfg
        .get("showWhenPaused")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);

    let payload = if (track.is_none() && !show_when_idle)
        || (track.is_some() && !is_playing && !show_when_paused)
    {
        json!({
            "cmd": "SET_ACTIVITY",
            "args": { "pid": std::process::id(), "activity": Value::Null },
            "nonce": Uuid::new_v4().to_string()
        })
    } else {
        let idle_details = cfg
            .get("idleDetails")
            .and_then(|v| v.as_str())
            .unwrap_or("AuraCloud");
        let idle_state = cfg
            .get("idleState")
            .and_then(|v| v.as_str())
            .unwrap_or("Выбирает трек...");

        let title = track
            .and_then(|t| t.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or(idle_details);
        let artist = track
            .and_then(|t| t.get("artist"))
            .and_then(|v| v.as_str())
            .unwrap_or(idle_state);
        let genre = track
            .and_then(|t| t.get("genre"))
            .and_then(|v| v.as_str())
            .unwrap_or("SoundCloud");
        let quality = playback
            .get("quality")
            .and_then(|v| v.as_str())
            .unwrap_or("AAC 160K");
        let fx = playback
            .get("fxLabel")
            .and_then(|v| v.as_str())
            .unwrap_or("Original");

        let details_tpl = if track.is_some() {
            cfg.get("detailsTemplate")
                .and_then(|v| v.as_str())
                .unwrap_or("{title}")
        } else {
            idle_details
        };
        let state_tpl = if track.is_some() {
            cfg.get("stateTemplate")
                .and_then(|v| v.as_str())
                .unwrap_or("{artist}")
        } else {
            idle_state
        };

        let mut details = format_template(details_tpl, title, artist, genre, quality, fx);
        if details.chars().count() < 2 {
            details.push(' ');
        }
        let mut state_str = format_template(state_tpl, title, artist, genre, quality, fx);
        if state_str.chars().count() < 2 {
            state_str.push(' ');
        }

        let artwork = track
            .and_then(|t| t.get("artwork"))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let large_choice = cfg
            .get("largeIcon")
            .and_then(|v| v.as_str())
            .unwrap_or("artwork");
        let custom_large = cfg
            .get("customLargeIconUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let large_image = resolve_icon_value(large_choice, custom_large, artwork);

        let mut small_choice = cfg
            .get("smallIcon")
            .and_then(|v| v.as_str())
            .unwrap_or("status");
        if small_choice == "status" {
            small_choice = if is_playing { "play" } else { "pause" };
        }
        let custom_small = cfg
            .get("customSmallIconUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let small_image = resolve_icon_value(small_choice, custom_small, artwork);

        let mut assets = serde_json::Map::new();
        if let Some(li) = large_image {
            assets.insert("large_image".into(), Value::String(li));
        }
        let large_text = format_template(
            cfg.get("largeTextTemplate")
                .and_then(|v| v.as_str())
                .unwrap_or("AuraCloud · {quality}"),
            title,
            artist,
            genre,
            quality,
            fx,
        );
        if !large_text.is_empty() {
            assets.insert("large_text".into(), Value::String(large_text));
        }
        if let Some(si) = small_image {
            assets.insert("small_image".into(), Value::String(si));
        }
        let default_small_tpl = if is_playing {
            "Слушает · {fx}"
        } else {
            "На паузе"
        };
        let small_text = format_template(
            cfg.get("smallTextTemplate")
                .and_then(|v| v.as_str())
                .unwrap_or(default_small_tpl),
            title,
            artist,
            genre,
            quality,
            fx,
        );
        if !small_text.is_empty() {
            assets.insert("small_text".into(), Value::String(small_text));
        }

        let activity_type = cfg
            .get("activityType")
            .and_then(|v| v.as_i64())
            .unwrap_or(2);
        let mut activity = serde_json::Map::new();
        activity.insert("type".into(), json!(activity_type));
        activity.insert("details".into(), Value::String(details));
        activity.insert("state".into(), Value::String(state_str));
        activity.insert("assets".into(), Value::Object(assets));

        let show_ts = cfg
            .get("showTimestamps")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);
        let duration = playback.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0);
        if track.is_some() && is_playing && show_ts && duration > 0.0 {
            let now_sec = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0);
            let elapsed_sec =
                (playback.get("currentTime").and_then(|v| v.as_f64()).unwrap_or(0.0) / 1000.0)
                    .floor() as i64;
            let total_sec = (duration / 1000.0).floor() as i64;
            let start = now_sec - elapsed_sec;
            let end = start + total_sec;
            if end > start {
                activity.insert("timestamps".into(), json!({ "start": start, "end": end }));
            }
        }

        let mut buttons = Vec::new();
        let b1_enabled = cfg
            .get("button1Enabled")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);
        if b1_enabled {
            if let Some(permalink) = track
                .and_then(|t| t.get("permalinkUrl"))
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
            {
                let label: String = cfg
                    .get("button1Label")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Слушать на SoundCloud")
                    .chars()
                    .take(32)
                    .collect();
                buttons.push(json!({ "label": label, "url": permalink }));
            }
        }
        let b2_enabled = cfg
            .get("button2Enabled")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if b2_enabled {
            let b2_label = cfg.get("button2Label").and_then(|v| v.as_str()).unwrap_or("");
            let b2_url = cfg
                .get("button2Url")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if !b2_label.is_empty()
                && (b2_url.starts_with("https://") || b2_url.starts_with("http://"))
            {
                let label: String = b2_label.chars().take(32).collect();
                buttons.push(json!({ "label": label, "url": b2_url }));
            }
        }
        if !buttons.is_empty() {
            activity.insert("buttons".into(), Value::Array(buttons));
        }

        json!({
            "cmd": "SET_ACTIVITY",
            "args": { "pid": std::process::id(), "activity": Value::Object(activity) },
            "nonce": Uuid::new_v4().to_string()
        })
    };

    #[cfg(windows)]
    {
        let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(ref mut pipe) = guard.pipe {
            drain_pipe_nonblocking(pipe);
            let frame = encode_packet(OP_FRAME, &payload);
            if let Err(e) = pipe.write_all(&frame) {
                guard.connected = false;
                guard.pipe = None;
                guard.last_error = format!("Discord IPC write error: {e}");
            }
        }
    }
}

#[cfg(windows)]
fn drain_pipe_nonblocking(pipe: &mut std::fs::File) {
    use std::os::windows::io::AsRawHandle;
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::Pipes::PeekNamedPipe;

    let handle = HANDLE(pipe.as_raw_handle() as *mut core::ffi::c_void);
    let mut scratch = [0u8; 4096];
    for _ in 0..32 {
        let mut avail: u32 = 0;
        let ok = unsafe { PeekNamedPipe(handle, None, 0, None, Some(&mut avail), None).is_ok() };
        if !ok || avail == 0 {
            break;
        }
        let to_read = (avail as usize).min(scratch.len());
        if pipe.read(&mut scratch[..to_read]).is_err() {
            break;
        }
    }
}

#[cfg(windows)]
fn try_open_discord_pipe() -> Option<std::fs::File> {
    use std::fs::OpenOptions;
    for i in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{i}");
        if let Ok(file) = OpenOptions::new().read(true).write(true).open(&path) {
            return Some(file);
        }
    }
    None
}

#[cfg(windows)]
fn read_packet(pipe: &mut std::fs::File) -> Result<(i32, Value), String> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)
        .map_err(|e| format!("IPC header read failed: {e}"))?;
    let op = i32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = i32::from_le_bytes([header[4], header[5], header[6], header[7]]);
    if len < 0 || len > 1024 * 1024 {
        return Err("Invalid Discord IPC frame length".into());
    }
    let mut buf = vec![0u8; len as usize];
    pipe.read_exact(&mut buf)
        .map_err(|e| format!("IPC payload read failed: {e}"))?;
    let val = serde_json::from_slice(&buf).unwrap_or_else(|_| json!({}));
    Ok((op, val))
}
