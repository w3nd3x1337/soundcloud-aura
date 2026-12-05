use chrono::Utc;
use futures_util::future::join_all;
use once_cell::sync::Lazy;
use rand::seq::SliceRandom;
use rand::Rng;
use regex::Regex;
use reqwest::{header, Client, Method};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};
use tokio::sync::Mutex;
use url::Url;

const SOUNDCLOUD_HOME: &str = "https://soundcloud.com";
const API_V2: &str = "https://api-v2.soundcloud.com";
const DEFAULT_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CLIENT_ID_TTL: Duration = Duration::from_secs(6 * 60 * 60);
const CACHE_TTL_5M: Duration = Duration::from_secs(5 * 60);

static ARTWORK_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"-(?:large|t\d+x\d+|badge|small)\.").unwrap());
static SC_VERSION_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"window\.__sc_version\s*=\s*"(\d+)""#).unwrap());
static ASSET_JS_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"https://a-v2\.sndcdn\.com/assets/[^"']+\.js"#).unwrap());
static CLIENT_ID_RE_1: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"client_id:"([a-zA-Z0-9]{32})""#).unwrap());
static CLIENT_ID_RE_2: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"client_id=([a-zA-Z0-9]{32})"#).unwrap());
static CLIENT_ID_RE_3: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"client_id:\s*["']([a-zA-Z0-9]{32})["']"#).unwrap());
static CAPTCHA_URL_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"(?i)https://geo\.captcha-delivery\.com/[^"'\s<>]+"#).unwrap());
static ENERGETIC_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)phonk|trap|drill|hip.?hop|rap|dnb|drum|bass|techno|house|dubstep|edm|electronic|hyperpop|hardstyle|club|rave|punk|metal|rock").unwrap()
});
static CHILL_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)ambient|lofi|lo-fi|chill|r&b|rnb|soul|jazz|indie|acoustic|piano|sleep|study|deep|downtempo|synthwave|dream|ballad|melodic").unwrap()
});
static FEATURED_GENRE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)electronic|hip|trap|pop|all").unwrap());

#[derive(Debug, Clone)]
pub struct ScError {
    pub status: u16,
    pub message: String,
    pub code: Option<String>,
    pub captcha_required: bool,
    pub captcha_url: Option<String>,
}

impl ScError {
    pub fn simple(status: u16, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
            code: None,
            captcha_required: false,
            captcha_url: None,
        }
    }

    pub fn captcha(status: u16, message: impl Into<String>, url: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
            code: None,
            captcha_required: true,
            captcha_url: Some(url.into()),
        }
    }

    pub fn geo_blocked(message: impl Into<String>) -> Self {
        Self {
            status: 451,
            message: message.into(),
            code: Some("GEO_BLOCKED".into()),
            captcha_required: false,
            captcha_url: None,
        }
    }
}

struct ClientIdState {
    client_id: Option<String>,
    app_version: String,
    fetched_at: Option<Instant>,
}

struct TimedCache {
    data: Option<Value>,
    fetched_at: Option<Instant>,
}

pub struct SoundCloudClient {
    pub http: Client,
    user_agent: RwLock<String>,
    session_cookies: RwLock<String>,
    cid_state: Mutex<ClientIdState>,
    waveform_cache: Mutex<HashMap<String, Value>>,
    discover_cache: Mutex<TimedCache>,
    me_cache: Mutex<HashMap<String, (Value, Instant)>>,
}

impl SoundCloudClient {
    pub fn new() -> Arc<Self> {
        let http = Client::builder()
            .timeout(Duration::from_secs(30))
            .pool_max_idle_per_host(4)
            .pool_idle_timeout(Duration::from_secs(30))
            .build()
            .expect("reqwest client build");

        Arc::new(Self {
            http,
            user_agent: RwLock::new(DEFAULT_UA.to_string()),
            session_cookies: RwLock::new(String::new()),
            cid_state: Mutex::new(ClientIdState {
                client_id: None,
                app_version: "1732875966".to_string(),
                fetched_at: None,
            }),
            waveform_cache: Mutex::new(HashMap::new()),
            discover_cache: Mutex::new(TimedCache {
                data: None,
                fetched_at: None,
            }),
            me_cache: Mutex::new(HashMap::new()),
        })
    }

    pub fn set_session_cookies(&self, cookies: &str) {
        if let Ok(mut guard) = self.session_cookies.write() {
            *guard = cookies.trim().to_string();
        }
    }

    pub fn set_user_agent(&self, ua: &str) {
        let trimmed = ua.trim();
        if !trimmed.is_empty() {
            if let Ok(mut guard) = self.user_agent.write() {
                *guard = trimmed.to_string();
            }
        }
    }

    pub fn get_user_agent(&self) -> String {
        self.user_agent
            .read()
            .map(|g| g.clone())
            .unwrap_or_else(|_| DEFAULT_UA.to_string())
    }

    pub fn get_session_cookies(&self) -> String {
        self.session_cookies
            .read()
            .map(|g| g.clone())
            .unwrap_or_default()
    }

    fn is_captcha_response(status: u16, text: &str, headers: &header::HeaderMap) -> bool {
        if status != 403 && status != 429 && status != 503 {
            return false;
        }
        let has_dd = headers.contains_key("x-datadome") || headers.contains_key("x-dd-b");
        if has_dd {
            return true;
        }
        let low = text.to_lowercase();
        low.contains("captcha")
            || low.contains("datadome")
            || low.contains("geo.captcha-delivery")
            || low.contains("human verification")
            || low.contains("pardon our interruption")
            || low.contains("access denied")
    }

    fn extract_captcha_url(text: &str) -> String {
        CAPTCHA_URL_RE
            .find(text)
            .map(|m| m.as_str().to_string())
            .unwrap_or_else(|| "https://soundcloud.com/discover".to_string())
    }

    pub async fn get_client_id(&self, force_refresh: bool) -> Result<(String, String), ScError> {
        let mut guard = self.cid_state.lock().await;
        if !force_refresh {
            if let (Some(cid), Some(fetched)) = (&guard.client_id, guard.fetched_at) {
                if fetched.elapsed() < CLIENT_ID_TTL {
                    return Ok((cid.clone(), guard.app_version.clone()));
                }
            }
        }

        let ua = self.get_user_agent();
        let cookies = self.get_session_cookies();

        let mut req = self
            .http
            .get(SOUNDCLOUD_HOME)
            .header(header::USER_AGENT, &ua)
            .header(header::ACCEPT, "text/html");
        if !cookies.is_empty() {
            req = req.header(header::COOKIE, &cookies);
        }

        let home_res = req
            .send()
            .await
            .map_err(|e| ScError::simple(502, format!("SoundCloud connection error: {e}")))?;
        let status = home_res.status().as_u16();
        let headers = home_res.headers().clone();
        let html = home_res.text().await.unwrap_or_default();

        if status < 200 || status >= 300 {
            if Self::is_captcha_response(status, &html, &headers) {
                return Err(ScError::captcha(
                    status,
                    "SoundCloud запросил проверку CAPTCHA",
                    Self::extract_captcha_url(&html),
                ));
            }
            return Err(ScError::simple(
                status,
                format!("SoundCloud homepage returned {status}"),
            ));
        }

        if let Some(cap) = SC_VERSION_RE.captures(&html) {
            if let Some(ver) = cap.get(1) {
                guard.app_version = ver.as_str().to_string();
            }
        }

        let mut scripts: Vec<String> = ASSET_JS_RE
            .find_iter(&html)
            .map(|m| m.as_str().to_string())
            .collect();
        scripts.reverse();

        for script_url in scripts {
            let Ok(js_res) = self
                .http
                .get(&script_url)
                .header(header::USER_AGENT, &ua)
                .send()
                .await
            else {
                continue;
            };
            if !js_res.status().is_success() {
                continue;
            }
            let Ok(js) = js_res.text().await else {
                continue;
            };
            let found = CLIENT_ID_RE_1
                .captures(&js)
                .or_else(|| CLIENT_ID_RE_2.captures(&js))
                .or_else(|| CLIENT_ID_RE_3.captures(&js))
                .and_then(|c| c.get(1))
                .map(|m| m.as_str().to_string());

            if let Some(cid) = found {
                guard.client_id = Some(cid.clone());
                guard.fetched_at = Some(Instant::now());
                return Ok((cid, guard.app_version.clone()));
            }
        }

        Err(ScError::simple(
            502,
            "Could not discover SoundCloud public client_id",
        ))
    }

    pub async fn sc_fetch(
        &self,
        path_or_url: &str,
        oauth_token: &str,
        method: Method,
        body: Option<Value>,
        retry: bool,
    ) -> Result<Value, ScError> {
        let (client_id, app_version) = self.get_client_id(false).await?;
        let full_url = if path_or_url.starts_with("http") {
            path_or_url.to_string()
        } else {
            format!("{API_V2}{path_or_url}")
        };
        let mut url = Url::parse(&full_url)
            .map_err(|e| ScError::simple(400, format!("Invalid SoundCloud URL: {e}")))?;

        {
            let existing: HashSet<String> = url.query_pairs().map(|(k, _)| k.to_string()).collect();
            let mut pairs = url.query_pairs_mut();
            if !existing.contains("client_id") {
                pairs.append_pair("client_id", &client_id);
            }
            if !existing.contains("app_version") && !app_version.is_empty() {
                pairs.append_pair("app_version", &app_version);
            }
            if !existing.contains("app_locale") {
                pairs.append_pair("app_locale", "en");
            }
        }

        let ua = self.get_user_agent();
        let cookies = self.get_session_cookies();

        let mut req = self
            .http
            .request(method.clone(), url.as_str())
            .header(header::USER_AGENT, &ua)
            .header(header::ACCEPT, "application/json, text/plain, */*")
            .header(header::ORIGIN, "https://soundcloud.com")
            .header(header::REFERER, "https://soundcloud.com/");

        if !cookies.is_empty() {
            req = req.header(header::COOKIE, &cookies);
        }
        if !oauth_token.is_empty() {
            req = req.header(header::AUTHORIZATION, format!("OAuth {oauth_token}"));
        }
        if let Some(ref b) = body {
            req = req
                .header(header::CONTENT_TYPE, "application/json")
                .body(b.to_string());
        }

        let res = req
            .send()
            .await
            .map_err(|e| ScError::simple(502, format!("SoundCloud API request failed: {e}")))?;
        let status = res.status().as_u16();
        let headers = res.headers().clone();
        let text = res.text().await.unwrap_or_default();

        if (status == 401 || status == 403) && retry && oauth_token.is_empty() {
            if Self::is_captcha_response(status, &text, &headers) {
                return Err(ScError::captcha(
                    status,
                    "SoundCloud запросил проверку безопасности (CAPTCHA)",
                    Self::extract_captcha_url(&text),
                ));
            }
            let _ = self.get_client_id(true).await;
            return Box::pin(self.sc_fetch(path_or_url, oauth_token, method, body, false)).await;
        }

        if status < 200 || status >= 300 {
            if Self::is_captcha_response(status, &text, &headers) {
                return Err(ScError::captcha(
                    status,
                    "SoundCloud запросил проверку безопасности (CAPTCHA)",
                    Self::extract_captcha_url(&text),
                ));
            }
            let snippet: String = text.chars().take(180).collect();
            return Err(ScError::simple(
                status,
                format!("SoundCloud API {status}: {snippet}"),
            ));
        }

        if text.trim().is_empty() {
            return Ok(json!({}));
        }
        match serde_json::from_str::<Value>(&text) {
            Ok(v) => Ok(v),
            Err(_) => Ok(json!({ "raw": text })),
        }
    }

    pub async fn get_authenticated_me(
        &self,
        oauth_token: &str,
        force: bool,
    ) -> Result<Option<Value>, ScError> {
        if oauth_token.is_empty() {
            return Ok(None);
        }
        if !force {
            let guard = self.me_cache.lock().await;
            if let Some((user, fetched)) = guard.get(oauth_token) {
                if fetched.elapsed() < CACHE_TTL_5M {
                    return Ok(Some(user.clone()));
                }
            }
        }
        let raw = self
            .sc_fetch("/me", oauth_token, Method::GET, None, true)
            .await?;
        let user = normalize_user(&raw);
        if let Some(ref u) = user {
            let mut guard = self.me_cache.lock().await;
            guard.insert(oauth_token.to_string(), (u.clone(), Instant::now()));
        }
        Ok(user)
    }

    async fn sc_fetch_all_pages(
        &self,
        initial_path: &str,
        oauth_token: &str,
        max_pages: usize,
        max_items: usize,
    ) -> Vec<Value> {
        let mut items = Vec::new();
        let mut next_url = Some(initial_path.to_string());
        let mut pages = 0;

        while let Some(url) = next_url {
            if pages >= max_pages || items.len() >= max_items {
                break;
            }
            let Ok(data) = self
                .sc_fetch(&url, oauth_token, Method::GET, None, true)
                .await
            else {
                break;
            };
            let batch = data
                .get("collection")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            if batch.is_empty() {
                break;
            }
            items.extend(batch);
            pages += 1;
            next_url = data
                .get("next_href")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string());
        }

        items.truncate(max_items);
        items
    }

    pub async fn hydrate_tracks(
        &self,
        raw_tracks: &[Value],
        oauth_token: &str,
        max_count: usize,
    ) -> Vec<Value> {
        if raw_tracks.is_empty() {
            return Vec::new();
        }
        let sliced = &raw_tracks[..raw_tracks.len().min(max_count)];
        let mut by_id: HashMap<i64, Value> = HashMap::new();
        let mut missing_ids: Vec<i64> = Vec::new();

        for item in sliced {
            let Some(id) = item.get("id").and_then(|v| v.as_i64()) else {
                continue;
            };
            let has_transcodings = item
                .get("media")
                .and_then(|m| m.get("transcodings"))
                .and_then(|t| t.as_array())
                .is_some();
            if item.get("title").and_then(|v| v.as_str()).is_some() && has_transcodings {
                if let Some(norm) = normalize_track(item) {
                    by_id.insert(id, norm);
                }
            } else {
                missing_ids.push(id);
            }
        }

        for chunk in missing_ids.chunks(45) {
            let ids_csv = chunk
                .iter()
                .map(|id| id.to_string())
                .collect::<Vec<_>>()
                .join(",");
            if let Ok(Value::Array(hydrated)) = self
                .sc_fetch(
                    &format!("/tracks?ids={ids_csv}"),
                    oauth_token,
                    Method::GET,
                    None,
                    true,
                )
                .await
            {
                for t in hydrated {
                    if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                        if let Some(norm) = normalize_track(&t) {
                            by_id.insert(id, norm);
                        }
                    }
                }
            }
        }

        let mut ordered = Vec::new();
        for item in sliced {
            if let Some(id) = item.get("id").and_then(|v| v.as_i64()) {
                if let Some(found) = by_id.get(&id) {
                    ordered.push(found.clone());
                }
            }
        }
        ordered
    }

    pub async fn sync_account_data(&self, oauth_token: &str) -> Result<Option<Value>, ScError> {
        if oauth_token.is_empty() {
            return Ok(None);
        }
        let Some(me) = self.get_authenticated_me(oauth_token, true).await? else {
            return Ok(None);
        };
        let me_id = me.get("id").and_then(|v| v.as_i64()).unwrap_or(0);

        let p_likes = format!("/users/{me_id}/track_likes?limit=200");
        let p_stream = format!("/stream/users/{me_id}?limit=100");
        let p_playlists = format!("/users/{me_id}/playlists_without_albums?limit=100");
        let p_albums = format!("/users/{me_id}/albums?limit=100");
        let p_followings = format!("/users/{me_id}/followings?limit=200");

        let (raw_likes, raw_like_ids, raw_repost_ids, raw_stream, raw_playlists, raw_albums, raw_followings) = tokio::join!(
            self.sc_fetch_all_pages(&p_likes, oauth_token, 20, 3000),
            self.sc_fetch_all_pages("/me/track_likes/ids?limit=500", oauth_token, 10, 4000),
            self.sc_fetch_all_pages("/me/track_reposts/ids?limit=500", oauth_token, 10, 4000),
            self.sc_fetch_all_pages(&p_stream, oauth_token, 20, 2000),
            self.sc_fetch_all_pages(&p_playlists, oauth_token, 5, 300),
            self.sc_fetch_all_pages(&p_albums, oauth_token, 3, 200),
            self.sc_fetch_all_pages(&p_followings, oauth_token, 10, 1000),
        );

        let mut seen_like_ids = HashSet::new();
        let mut likes = Vec::new();
        for item in raw_likes {
            let candidate = item.get("track").unwrap_or(&item);
            if let Some(t) = normalize_track(candidate) {
                if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                    if seen_like_ids.insert(id) {
                        likes.push(t);
                    }
                }
            }
        }

        let mut repost_id_set: HashSet<i64> = raw_repost_ids
            .iter()
            .filter_map(|v| v.as_i64())
            .collect();
        let mut seen_repost_tracks = HashSet::new();
        let mut reposted_tracks = Vec::new();
        let mut stream_playlists = Vec::new();

        for item in raw_stream {
            let kind = item.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if kind == "track-repost" {
                if let Some(tr) = item.get("track") {
                    if let Some(id) = tr.get("id").and_then(|v| v.as_i64()) {
                        repost_id_set.insert(id);
                        if let Some(t) = normalize_track(tr) {
                            if seen_repost_tracks.insert(id) {
                                reposted_tracks.push(t);
                            }
                        }
                    }
                }
            } else if kind == "playlist-repost" {
                if let Some(pl) = item.get("playlist") {
                    stream_playlists.push(pl.clone());
                }
            }
        }

        let mut seen_pl_ids = HashSet::new();
        let mut playlists = Vec::new();
        for p in raw_playlists
            .into_iter()
            .chain(raw_albums.into_iter())
            .chain(stream_playlists.into_iter())
        {
            if let Some(pl) = normalize_playlist(&p) {
                let pid = pl
                    .get("id")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if seen_pl_ids.insert(pid) {
                    playlists.push(pl);
                }
            }
        }

        let liked_ids: Vec<i64> = if !raw_like_ids.is_empty() {
            raw_like_ids.iter().filter_map(|v| v.as_i64()).collect()
        } else {
            likes
                .iter()
                .filter_map(|t| t.get("id").and_then(|v| v.as_i64()))
                .collect()
        };

        let followings: Vec<Value> = raw_followings
            .iter()
            .filter_map(normalize_user)
            .collect();

        let reposted_ids: Vec<i64> = repost_id_set.into_iter().collect();

        Ok(Some(json!({
            "user": me,
            "likes": likes,
            "reposts": reposted_tracks,
            "likedIds": liked_ids,
            "repostedIds": reposted_ids,
            "playlists": playlists,
            "followings": followings
        })))
    }

    pub async fn get_my_stream(&self, oauth_token: &str) -> Result<Vec<Value>, ScError> {
        if oauth_token.is_empty() {
            return Ok(Vec::new());
        }
        let data = self
            .sc_fetch("/stream?limit=30", oauth_token, Method::GET, None, true)
            .await?;
        let mut tracks = Vec::new();
        let mut seen = HashSet::new();
        if let Some(arr) = data.get("collection").and_then(|v| v.as_array()) {
            for item in arr {
                let Some(raw) = item.get("track") else {
                    continue;
                };
                let Some(id) = raw.get("id").and_then(|v| v.as_i64()) else {
                    continue;
                };
                if !seen.insert(id) {
                    continue;
                }
                if let Some(t) = normalize_track(raw) {
                    tracks.push(t);
                }
            }
        }
        Ok(tracks)
    }

    pub async fn set_track_like_sc(
        &self,
        track_id: i64,
        like: bool,
        oauth_token: &str,
    ) -> Result<(), ScError> {
        let Some(me) = self.get_authenticated_me(oauth_token, false).await? else {
            return Err(ScError::simple(401, "Войдите в аккаунт SoundCloud"));
        };
        let me_id = me.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
        let method = if like { Method::PUT } else { Method::DELETE };
        self.sc_fetch(
            &format!("/users/{me_id}/track_likes/{track_id}"),
            oauth_token,
            method,
            None,
            true,
        )
        .await?;
        Ok(())
    }

    pub async fn set_track_repost_sc(
        &self,
        track_id: i64,
        repost: bool,
        oauth_token: &str,
    ) -> Result<(), ScError> {
        if oauth_token.is_empty() {
            return Err(ScError::simple(401, "Войдите в аккаунт SoundCloud"));
        }
        let method = if repost { Method::PUT } else { Method::DELETE };
        self.sc_fetch(
            &format!("/me/track_reposts/{track_id}"),
            oauth_token,
            method,
            None,
            true,
        )
        .await?;
        Ok(())
    }

    pub async fn post_track_comment_sc(
        &self,
        track_id: i64,
        body_text: &str,
        timestamp_ms: i64,
        oauth_token: &str,
    ) -> Result<Value, ScError> {
        if oauth_token.is_empty() {
            return Err(ScError::simple(
                401,
                "Войдите в аккаунт SoundCloud, чтобы оставлять комментарии",
            ));
        }
        let trimmed = body_text.trim();
        if trimmed.is_empty() {
            return Err(ScError::simple(400, "Комментарий не может быть пустым"));
        }
        let ts = timestamp_ms.max(0);
        let payload = json!({ "body": trimmed, "timestamp": ts });

        let created = match self
            .sc_fetch(
                &format!("/tracks/{track_id}/comments"),
                oauth_token,
                Method::POST,
                Some(payload.clone()),
                true,
            )
            .await
        {
            Ok(v) => v,
            Err(_) => {
                self.sc_fetch(
                    &format!(
                        "/tracks/{track_id}/comments?body={}&timestamp={ts}",
                        urlencoding::encode(trimmed)
                    ),
                    oauth_token,
                    Method::POST,
                    Some(payload),
                    true,
                )
                .await?
            }
        };

        let user = created.get("user");
        Ok(json!({
            "id": created.get("id").and_then(|v| v.as_i64()).unwrap_or_else(|| Utc::now().timestamp_millis()),
            "body": created.get("body").and_then(|v| v.as_str()).unwrap_or(trimmed),
            "timestamp": created.get("timestamp").and_then(|v| v.as_i64()).unwrap_or(ts),
            "createdAt": created.get("created_at").and_then(|v| v.as_str()).map(|s| s.to_string()).unwrap_or_else(|| Utc::now().to_rfc3339()),
            "user": {
                "id": user.and_then(|u| u.get("id")).and_then(|v| v.as_i64()).unwrap_or(0),
                "username": user.and_then(|u| u.get("username")).and_then(|v| v.as_str()).unwrap_or("Вы"),
                "avatar": upgrade_artwork(user.and_then(|u| u.get("avatar_url")).and_then(|v| v.as_str()).unwrap_or(""), "t200x200")
            }
        }))
    }

    pub async fn set_follow_user_sc(
        &self,
        artist_id: i64,
        follow: bool,
        oauth_token: &str,
    ) -> Result<(), ScError> {
        if oauth_token.is_empty() {
            return Err(ScError::simple(401, "Войдите в аккаунт SoundCloud"));
        }
        let method = if follow { Method::PUT } else { Method::DELETE };
        self.sc_fetch(
            &format!("/me/followings/{artist_id}"),
            oauth_token,
            method,
            None,
            true,
        )
        .await?;
        Ok(())
    }

    pub async fn generate_my_wave(
        &self,
        seed_pool: Vec<Value>,
        exclude_ids: Vec<i64>,
        mood: &str,
        discovery_only: bool,
        oauth_token: &str,
    ) -> Result<Value, ScError> {
        let mut pool = seed_pool;

        if !oauth_token.is_empty() && pool.len() < 15 {
            if let Ok(Some(me)) = self.get_authenticated_me(oauth_token, false).await {
                let me_id = me.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
                if let Ok(raw_likes) = self
                    .sc_fetch(
                        &format!("/users/{me_id}/track_likes?limit=40"),
                        oauth_token,
                        Method::GET,
                        None,
                        true,
                    )
                    .await
                {
                    let mut existing: HashSet<i64> = pool
                        .iter()
                        .filter_map(|t| t.get("id").and_then(|v| v.as_i64()))
                        .collect();
                    if let Some(arr) = raw_likes.get("collection").and_then(|v| v.as_array()) {
                        for item in arr {
                            let cand = item.get("track").unwrap_or(item);
                            if let Some(t) = normalize_track(cand) {
                                if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                                    if existing.insert(id) {
                                        pool.push(t);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        let mut using_fallback = false;
        if pool.is_empty() {
            using_fallback = true;
            if let Ok(disc) = self.get_discover(oauth_token).await {
                if let Some(arr) = disc.get("featuredTracks").and_then(|v| v.as_array()) {
                    pool = arr.clone();
                }
            }
        }

        let recent_count = pool.len().min(3);
        let mut seeds: Vec<Value> = pool[..recent_count].to_vec();
        if pool.len() > 3 {
            let mut rest = pool[3..].to_vec();
            {
                let mut rng = rand::thread_rng();
                rest.shuffle(&mut rng);
            }
            seeds.extend(rest.into_iter().take(4));
        }
        seeds.truncate(6);

        let mut exclude_set: HashSet<i64> = exclude_ids.into_iter().collect();
        if discovery_only && !using_fallback {
            for t in &pool {
                if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                    exclude_set.insert(id);
                }
            }
        }

        let futs = seeds.iter().map(|seed| {
            let sid = seed.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            async move {
                self.sc_fetch(
                    &format!("/tracks/{sid}/related?limit=15"),
                    oauth_token,
                    Method::GET,
                    None,
                    true,
                )
                .await
                .ok()
                .and_then(|res| res.get("collection").and_then(|v| v.as_array()).cloned())
                .unwrap_or_default()
                .iter()
                .filter_map(normalize_track)
                .collect::<Vec<_>>()
            }
        });
        let related_batches = join_all(futs).await;

        let mut rng = rand::thread_rng();
        let mut candidate_map: HashMap<i64, (Value, f64)> = HashMap::new();

        for batch in related_batches {
            for track in batch {
                let streamable = track
                    .get("streamable")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let Some(tid) = track.get("id").and_then(|v| v.as_i64()) else {
                    continue;
                };
                if !streamable || exclude_set.contains(&tid) {
                    continue;
                }

                let genre = track.get("genre").and_then(|v| v.as_str()).unwrap_or("");
                let tags = track.get("tagList").and_then(|v| v.as_str()).unwrap_or("");
                let title = track.get("title").and_then(|v| v.as_str()).unwrap_or("");
                let text_meta = format!("{genre} {tags} {title}");
                let plays = track
                    .get("playbackCount")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(0);
                let likes = track.get("likesCount").and_then(|v| v.as_i64()).unwrap_or(0);
                let is_preview = track
                    .get("isPreview")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);

                let mut bonus = 0.0f64;
                if mood == "energetic" && ENERGETIC_RE.is_match(&text_meta) {
                    bonus += 3.5;
                }
                if mood == "chill" && CHILL_RE.is_match(&text_meta) {
                    bonus += 3.5;
                }
                if mood == "underground" {
                    if plays > 0 && plays < 150_000 {
                        bonus += 4.0;
                    } else if plays > 1_000_000 {
                        bonus -= 2.0;
                    }
                }
                if mood == "popular" {
                    if plays > 250_000 {
                        bonus += 3.5;
                    }
                    if likes > 5_000 {
                        bonus += 2.0;
                    }
                }
                if !is_preview {
                    bonus += 2.5;
                }

                if let Some(entry) = candidate_map.get_mut(&tid) {
                    entry.1 += 5.0 + rng.gen::<f64>() * 1.5;
                } else {
                    candidate_map.insert(tid, (track, 1.0 + bonus + rng.gen::<f64>() * 2.5));
                }
            }
        }

        let mut ranked: Vec<(Value, f64)> = candidate_map.into_values().collect();
        ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        let mut spaced = Vec::new();
        let mut deferred = Vec::new();
        let mut last_artist_id: i64 = -1;
        for (t, _) in ranked {
            let aid = t.get("artistId").and_then(|v| v.as_i64()).unwrap_or(0);
            if aid != 0 && aid == last_artist_id {
                deferred.push(t);
            } else {
                last_artist_id = aid;
                spaced.push(t);
            }
        }
        spaced.extend(deferred);
        spaced.truncate(30);

        let seed_summaries: Vec<Value> = seeds
            .iter()
            .map(|s| {
                let art = s
                    .get("artworkSmall")
                    .and_then(|v| v.as_str())
                    .filter(|x| !x.is_empty())
                    .or_else(|| s.get("artwork").and_then(|v| v.as_str()))
                    .unwrap_or("");
                json!({
                    "id": s.get("id").and_then(|v| v.as_i64()).unwrap_or(0),
                    "title": s.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                    "artist": s.get("artist").and_then(|v| v.as_str()).unwrap_or(""),
                    "artwork": art
                })
            })
            .collect();

        Ok(json!({
            "tracks": spaced,
            "seeds": seed_summaries,
            "basedOnLikes": !using_fallback,
            "totalLikesPool": if using_fallback { 0 } else { pool.len() }
        }))
    }

    pub async fn get_discover(&self, oauth_token: &str) -> Result<Value, ScError> {
        if oauth_token.is_empty() {
            let guard = self.discover_cache.lock().await;
            if let (Some(data), Some(fetched)) = (&guard.data, guard.fetched_at) {
                if fetched.elapsed() < CACHE_TTL_5M {
                    return Ok(data.clone());
                }
            }
        }

        let mixed = self
            .sc_fetch(
                "/mixed-selections?limit=12",
                oauth_token,
                Method::GET,
                None,
                true,
            )
            .await?;

        let mut sections = Vec::new();
        let mut trending_system_playlists: Vec<Value> = Vec::new();

        if let Some(coll) = mixed.get("collection").and_then(|v| v.as_array()) {
            for sec in coll {
                let items: Vec<Value> = sec
                    .get("items")
                    .and_then(|i| i.get("collection"))
                    .and_then(|c| c.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|item| {
                                let kind = item.get("kind").and_then(|v| v.as_str()).unwrap_or("");
                                if kind == "track" {
                                    normalize_track(item)
                                } else if kind == "playlist" || kind == "system-playlist" {
                                    normalize_playlist(item)
                                } else {
                                    None
                                }
                            })
                            .collect::<Vec<_>>()
                    })
                    .unwrap_or_default();

                if items.is_empty() {
                    continue;
                }

                if items
                    .iter()
                    .any(|i| i.get("isSystem").and_then(|v| v.as_bool()).unwrap_or(false))
                {
                    trending_system_playlists = items
                        .iter()
                        .filter(|i| i.get("isSystem").and_then(|v| v.as_bool()).unwrap_or(false))
                        .cloned()
                        .collect();
                }

                let sec_id = sec
                    .get("id")
                    .and_then(|v| v.as_str())
                    .or_else(|| sec.get("urn").and_then(|v| v.as_str()))
                    .or_else(|| sec.get("title").and_then(|v| v.as_str()))
                    .unwrap_or("section");

                sections.push(json!({
                    "id": sec_id,
                    "title": sec.get("title").and_then(|v| v.as_str()).unwrap_or("Подборка SoundCloud"),
                    "description": sec.get("description").and_then(|v| v.as_str()).unwrap_or(""),
                    "items": items
                }));
            }
        }

        let mut featured_tracks: Vec<Value> = Vec::new();
        let featured_candidate = trending_system_playlists
            .iter()
            .find(|p| {
                let title = p.get("title").and_then(|v| v.as_str()).unwrap_or("");
                FEATURED_GENRE_RE.is_match(title)
            })
            .or_else(|| trending_system_playlists.first());

        if let Some(cand) = featured_candidate {
            let urn = cand
                .get("urn")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| cand.get("id").and_then(|v| v.as_str()))
                .unwrap_or("");
            if !urn.is_empty() {
                if let Ok(full_sys) = self
                    .sc_fetch(
                        &format!("/system-playlists/{}", urlencoding::encode(urn)),
                        oauth_token,
                        Method::GET,
                        None,
                        true,
                    )
                    .await
                {
                    if let Some(arr) = full_sys.get("tracks").and_then(|v| v.as_array()) {
                        featured_tracks = self.hydrate_tracks(arr, oauth_token, 16).await;
                    }
                }
            }
        }

        if featured_tracks.len() < 6 {
            if let Ok(fallback) = self
                .sc_fetch(
                    "/search/tracks?q=trending%202026&limit=14",
                    oauth_token,
                    Method::GET,
                    None,
                    true,
                )
                .await
            {
                if let Some(arr) = fallback.get("collection").and_then(|v| v.as_array()) {
                    featured_tracks = arr.iter().filter_map(normalize_track).collect();
                }
            }
        }

        let result = json!({
            "featuredTracks": featured_tracks,
            "trendingGenres": trending_system_playlists,
            "sections": sections
        });

        if oauth_token.is_empty() {
            let mut guard = self.discover_cache.lock().await;
            guard.data = Some(result.clone());
            guard.fetched_at = Some(Instant::now());
        }
        Ok(result)
    }

    pub async fn search_soundcloud(
        &self,
        query: &str,
        kind: &str,
        limit: usize,
        offset: usize,
        oauth_token: &str,
    ) -> Result<Value, ScError> {
        let q = urlencoding::encode(query);
        let endpoint = match kind {
            "tracks" => format!("/search/tracks?q={q}&limit={limit}&offset={offset}"),
            "playlists" => {
                format!("/search/playlists_without_albums?q={q}&limit={limit}&offset={offset}")
            }
            "albums" => format!("/search/albums?q={q}&limit={limit}&offset={offset}"),
            "users" => format!("/search/users?q={q}&limit={limit}&offset={offset}"),
            _ => format!("/search?q={q}&limit={limit}&offset={offset}"),
        };
        let data = self
            .sc_fetch(&endpoint, oauth_token, Method::GET, None, true)
            .await?;

        let mut tracks = Vec::new();
        let mut playlists = Vec::new();
        let mut users = Vec::new();

        if let Some(arr) = data.get("collection").and_then(|v| v.as_array()) {
            for item in arr {
                match item.get("kind").and_then(|v| v.as_str()).unwrap_or("") {
                    "track" => {
                        if let Some(t) = normalize_track(item) {
                            tracks.push(t);
                        }
                    }
                    "playlist" => {
                        if let Some(p) = normalize_playlist(item) {
                            playlists.push(p);
                        }
                    }
                    "user" => {
                        if let Some(u) = normalize_user(item) {
                            users.push(u);
                        }
                    }
                    _ => {}
                }
            }
        }

        Ok(json!({
            "query": query,
            "type": kind,
            "totalResults": data.get("total_results").and_then(|v| v.as_i64()).unwrap_or(0),
            "tracks": tracks,
            "playlists": playlists,
            "users": users,
            "hasMore": data.get("next_href").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false)
        }))
    }

    pub async fn get_search_suggestions(
        &self,
        query: &str,
        oauth_token: &str,
    ) -> Result<Vec<String>, ScError> {
        let trimmed = query.trim();
        if trimmed.chars().count() < 2 {
            return Ok(Vec::new());
        }
        let data = self
            .sc_fetch(
                &format!("/search/queries?q={}&limit=7", urlencoding::encode(trimmed)),
                oauth_token,
                Method::GET,
                None,
                true,
            )
            .await?;
        let list = data
            .get("collection")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|c| {
                        c.get("output")
                            .and_then(|v| v.as_str())
                            .or_else(|| c.get("query").and_then(|v| v.as_str()))
                            .map(|s| s.to_string())
                    })
                    .collect()
            })
            .unwrap_or_default();
        Ok(list)
    }

    pub async fn get_track_details(
        &self,
        track_id: &str,
        oauth_token: &str,
    ) -> Result<Value, ScError> {
        let p_track = format!("/tracks/{track_id}");
        let p_related = format!("/tracks/{track_id}/related?limit=15");
        let p_comments =
            format!("/tracks/{track_id}/comments?sort=newest&threaded=0&filter_replies=0&limit=40");
        let (raw_track_res, raw_related_res, raw_comments_res) = tokio::join!(
            self.sc_fetch(&p_track, oauth_token, Method::GET, None, true),
            self.sc_fetch(&p_related, oauth_token, Method::GET, None, true),
            self.sc_fetch(&p_comments, oauth_token, Method::GET, None, true)
        );

        let raw_track = raw_track_res?;
        let track = normalize_track(&raw_track);
        let related: Vec<Value> = raw_related_res
            .ok()
            .and_then(|r| r.get("collection").and_then(|v| v.as_array()).cloned())
            .unwrap_or_default()
            .iter()
            .filter_map(normalize_track)
            .collect();

        let comments: Vec<Value> = raw_comments_res
            .ok()
            .and_then(|r| r.get("collection").and_then(|v| v.as_array()).cloned())
            .unwrap_or_default()
            .iter()
            .filter_map(|c| {
                let body = c.get("body").and_then(|v| v.as_str())?;
                if body.is_empty() {
                    return None;
                }
                let u = c.get("user");
                Some(json!({
                    "id": c.get("id").and_then(|v| v.as_i64()).unwrap_or(0),
                    "body": body,
                    "timestamp": c.get("timestamp").and_then(|v| v.as_i64()),
                    "createdAt": c.get("created_at").and_then(|v| v.as_str()).unwrap_or(""),
                    "user": {
                        "id": u.and_then(|x| x.get("id")).and_then(|v| v.as_i64()).unwrap_or(0),
                        "username": u.and_then(|x| x.get("username")).and_then(|v| v.as_str()).unwrap_or("Listener"),
                        "avatar": upgrade_artwork(u.and_then(|x| x.get("avatar_url")).and_then(|v| v.as_str()).unwrap_or(""), "t200x200")
                    }
                }))
            })
            .collect();

        Ok(json!({
            "track": track,
            "related": related,
            "comments": comments
        }))
    }

    pub async fn get_related_tracks(
        &self,
        track_id: &str,
        oauth_token: &str,
    ) -> Result<Vec<Value>, ScError> {
        let data = self
            .sc_fetch(
                &format!("/tracks/{track_id}/related?limit=16"),
                oauth_token,
                Method::GET,
                None,
                true,
            )
            .await?;
        Ok(data
            .get("collection")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().filter_map(normalize_track).collect())
            .unwrap_or_default())
    }

    pub async fn get_playlist_details(
        &self,
        id_or_urn: &str,
        is_system: bool,
        oauth_token: &str,
    ) -> Result<Value, ScError> {
        let endpoint = if is_system {
            format!("/system-playlists/{}", urlencoding::encode(id_or_urn))
        } else {
            format!(
                "/playlists/{}?representation=full",
                urlencoding::encode(id_or_urn)
            )
        };
        let raw = self
            .sc_fetch(&endpoint, oauth_token, Method::GET, None, true)
            .await?;
        let raw_tracks = raw
            .get("tracks")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let tracks = self.hydrate_tracks(&raw_tracks, oauth_token, 60).await;
        let mut normalized = normalize_playlist(&raw).unwrap_or_else(|| json!({}));

        let cur_art_empty = normalized
            .get("artwork")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .is_empty();
        let fallback_art = tracks
            .first()
            .and_then(|t| t.get("artwork"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let fallback_art_sm = tracks
            .first()
            .and_then(|t| t.get("artworkSmall"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        if let Some(obj) = normalized.as_object_mut() {
            if cur_art_empty {
                obj.insert("artwork".into(), Value::String(fallback_art));
                obj.insert("artworkSmall".into(), Value::String(fallback_art_sm));
            }
            let tc = raw
                .get("track_count")
                .and_then(|v| v.as_i64())
                .unwrap_or(tracks.len() as i64);
            obj.insert("tracks".into(), Value::Array(tracks));
            obj.insert("trackCount".into(), json!(tc));
        }

        Ok(normalized)
    }

    pub async fn get_user_profile(
        &self,
        user_id: &str,
        oauth_token: &str,
    ) -> Result<Value, ScError> {
        let p_user = format!("/users/{user_id}");
        let p_tracks = format!("/users/{user_id}/tracks?limit=100");
        let p_stream = format!("/stream/users/{user_id}?limit=100");
        let p_playlists = format!("/users/{user_id}/playlists_without_albums?limit=100");
        let p_albums = format!("/users/{user_id}/albums?limit=100");
        let p_likes = format!("/users/{user_id}/track_likes?limit=200");

        let (raw_user_res, raw_tracks, raw_stream, raw_playlists, raw_albums, raw_likes) = tokio::join!(
            self.sc_fetch(&p_user, oauth_token, Method::GET, None, true),
            self.sc_fetch_all_pages(&p_tracks, oauth_token, 15, 1000),
            self.sc_fetch_all_pages(&p_stream, oauth_token, 20, 2000),
            self.sc_fetch_all_pages(&p_playlists, oauth_token, 8, 400),
            self.sc_fetch_all_pages(&p_albums, oauth_token, 5, 250),
            self.sc_fetch_all_pages(&p_likes, oauth_token, 20, 3000),
        );

        let raw_user = raw_user_res?;

        let mut seen_track = HashSet::new();
        let mut tracks = Vec::new();
        for item in raw_tracks {
            if let Some(t) = normalize_track(&item) {
                if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                    if seen_track.insert(id) {
                        tracks.push(t);
                    }
                }
            }
        }

        let mut seen_repost = HashSet::new();
        let mut reposts = Vec::new();
        let mut reposted_playlists = Vec::new();
        for item in raw_stream {
            let kind = item.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if kind == "track-repost" {
                if let Some(tr) = item.get("track") {
                    if let Some(t) = normalize_track(tr) {
                        if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                            if seen_repost.insert(id) {
                                reposts.push(t);
                            }
                        }
                    }
                }
            } else if kind == "playlist-repost" {
                if let Some(pl) = item.get("playlist") {
                    reposted_playlists.push(pl.clone());
                }
            } else if kind == "track" {
                if let Some(tr) = item.get("track") {
                    if let Some(t) = normalize_track(tr) {
                        if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                            if seen_track.insert(id) {
                                tracks.push(t);
                            }
                        }
                    }
                }
            }
        }

        let mut seen_like = HashSet::new();
        let mut likes = Vec::new();
        for item in raw_likes {
            let cand = item.get("track").unwrap_or(&item);
            if let Some(t) = normalize_track(cand) {
                if let Some(id) = t.get("id").and_then(|v| v.as_i64()) {
                    if seen_like.insert(id) {
                        likes.push(t);
                    }
                }
            }
        }

        let mut seen_pl = HashSet::new();
        let mut playlists = Vec::new();
        for p in raw_playlists
            .into_iter()
            .chain(raw_albums.into_iter())
            .chain(reposted_playlists.into_iter())
        {
            if let Some(pl) = normalize_playlist(&p) {
                let pid = pl
                    .get("id")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if seen_pl.insert(pid) {
                    playlists.push(pl);
                }
            }
        }

        Ok(json!({
            "user": normalize_user(&raw_user),
            "tracks": tracks,
            "reposts": reposts,
            "playlists": playlists,
            "likes": likes
        }))
    }

    pub async fn resolve_url(&self, target_url: &str, oauth_token: &str) -> Result<Value, ScError> {
        let raw = self
            .sc_fetch(
                &format!("/resolve?url={}", urlencoding::encode(target_url)),
                oauth_token,
                Method::GET,
                None,
                true,
            )
            .await?;
        let kind = raw.get("kind").and_then(|v| v.as_str()).unwrap_or("unknown");
        if kind == "track" {
            return Ok(json!({ "kind": "track", "data": normalize_track(&raw) }));
        }
        if kind == "playlist" || kind == "system-playlist" {
            let raw_tracks = raw
                .get("tracks")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            let tracks = self.hydrate_tracks(&raw_tracks, oauth_token, 60).await;
            let mut pl = normalize_playlist(&raw).unwrap_or_else(|| json!({}));
            let fallback_art = tracks
                .first()
                .and_then(|t| t.get("artwork"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if let Some(obj) = pl.as_object_mut() {
                if obj
                    .get("artwork")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .is_empty()
                {
                    obj.insert("artwork".into(), Value::String(fallback_art.to_string()));
                }
                obj.insert("tracks".into(), Value::Array(tracks));
            }
            return Ok(json!({ "kind": "playlist", "data": pl }));
        }
        if kind == "user" {
            return Ok(json!({ "kind": "user", "data": normalize_user(&raw) }));
        }
        Ok(json!({ "kind": kind, "data": raw }))
    }

    pub async fn resolve_track_stream(
        &self,
        track_id: &str,
        oauth_token: &str,
    ) -> Result<ResolvedStream, ScError> {
        let raw = self
            .sc_fetch(
                &format!("/tracks/{track_id}"),
                oauth_token,
                Method::GET,
                None,
                true,
            )
            .await?;

        let policy = raw
            .get("policy")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_uppercase();
        let access = raw
            .get("access")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();
        if policy == "BLOCK" || access == "blocked" {
            return Err(ScError::geo_blocked(
                "Трек недоступен в вашем регионе (ограничение правообладателя на SoundCloud)",
            ));
        }

        let transcodings = raw
            .get("media")
            .and_then(|m| m.get("transcodings"))
            .and_then(|t| t.as_array())
            .cloned()
            .unwrap_or_default();

        if transcodings.is_empty() {
            return Err(ScError::geo_blocked(
                "Трек недоступен в вашем регионе или воспроизведение отключено на SoundCloud",
            ));
        }

        let non_snipped: Vec<&Value> = transcodings
            .iter()
            .filter(|t| !t.get("snipped").and_then(|v| v.as_bool()).unwrap_or(false))
            .collect();
        let pool: Vec<&Value> = if !non_snipped.is_empty() {
            non_snipped
        } else {
            transcodings.iter().collect()
        };

        let proto = |t: &&Value| -> String {
            t.get("format")
                .and_then(|f| f.get("protocol"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string()
        };
        let mime = |t: &&Value| -> String {
            t.get("format")
                .and_then(|f| f.get("mime_type"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase()
        };
        let preset = |t: &&Value| -> String {
            t.get("preset")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase()
        };

        let chosen = pool
            .iter()
            .find(|t| proto(t) == "progressive" && (mime(t).contains("mpeg") || mime(t).contains("mp3")))
            .or_else(|| pool.iter().find(|t| proto(t) == "hls" && preset(t).contains("aac_160k")))
            .or_else(|| pool.iter().find(|t| proto(t) == "hls" && preset(t).contains("mp3")))
            .or_else(|| pool.iter().find(|t| proto(t) == "hls" && preset(t).contains("aac")))
            .or_else(|| pool.iter().find(|t| proto(t) == "hls"))
            .copied()
            .unwrap_or(pool[0]);

        let chosen_url = chosen
            .get("url")
            .and_then(|v| v.as_str())
            .ok_or_else(|| ScError::simple(502, "Transcoding URL missing"))?;

        let (client_id, _) = self.get_client_id(false).await?;
        let mut media_url = Url::parse(chosen_url)
            .map_err(|e| ScError::simple(500, format!("Invalid transcoding URL: {e}")))?;
        {
            let mut pairs = media_url.query_pairs_mut();
            pairs.append_pair("client_id", &client_id);
            if let Some(auth) = raw
                .get("track_authorization")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
            {
                pairs.append_pair("track_authorization", auth);
            }
        }

        let ua = self.get_user_agent();
        let cookies = self.get_session_cookies();
        let mut req = self
            .http
            .get(media_url.as_str())
            .header(header::USER_AGENT, &ua);
        if !cookies.is_empty() {
            req = req.header(header::COOKIE, &cookies);
        }
        if !oauth_token.is_empty() {
            req = req.header(header::AUTHORIZATION, format!("OAuth {oauth_token}"));
        }

        let stream_res = req
            .send()
            .await
            .map_err(|e| ScError::simple(502, format!("Stream resolve failed: {e}")))?;
        let status = stream_res.status().as_u16();
        if status < 200 || status >= 300 {
            if status == 403 || status == 451 {
                return Err(ScError::geo_blocked(
                    "Трек недоступен в вашем регионе (SoundCloud ограничил воспроизведение для вашей страны)",
                ));
            }
            return Err(ScError::simple(
                status,
                format!("Не удалось получить аудиопоток SoundCloud ({status})"),
            ));
        }

        let stream_data: Value = stream_res
            .json()
            .await
            .map_err(|e| ScError::simple(502, format!("Invalid stream JSON: {e}")))?;
        let stream_url = stream_data
            .get("url")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| ScError::simple(502, "SoundCloud did not return a media stream URL"))?
            .to_string();

        let is_hls = proto(&chosen) == "hls" || stream_url.contains(".m3u8");
        let raw_preset = chosen.get("preset").and_then(|v| v.as_str()).unwrap_or("");
        let quality = if !raw_preset.is_empty() {
            raw_preset.replace('_', " ").to_uppercase()
        } else if is_hls {
            "HLS AAC".to_string()
        } else {
            "MP3 128K".to_string()
        };

        let duration = raw.get("duration").and_then(|v| v.as_i64()).unwrap_or(0);
        let full_duration = raw
            .get("full_duration")
            .and_then(|v| v.as_i64())
            .unwrap_or(duration);

        Ok(ResolvedStream {
            stream_type: if is_hls { "hls" } else { "progressive" }.to_string(),
            stream_url,
            quality,
            is_preview: chosen
                .get("snipped")
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            duration,
            full_duration,
        })
    }

    pub async fn get_waveform(&self, waveform_url: &str) -> Result<Option<Value>, ScError> {
        if !waveform_url.starts_with("https://wave.sndcdn.com/") {
            return Ok(None);
        }
        {
            let guard = self.waveform_cache.lock().await;
            if let Some(cached) = guard.get(waveform_url) {
                return Ok(Some(cached.clone()));
            }
        }

        let ua = self.get_user_agent();
        let res = self
            .http
            .get(waveform_url)
            .header(header::USER_AGENT, &ua)
            .send()
            .await
            .map_err(|e| ScError::simple(502, format!("Waveform fetch error: {e}")))?;
        if !res.status().is_success() {
            return Ok(None);
        }
        let data: Value = res
            .json()
            .await
            .map_err(|e| ScError::simple(502, format!("Waveform JSON error: {e}")))?;

        let raw_samples: Vec<f64> = data
            .get("samples")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().filter_map(|n| n.as_f64()).collect())
            .unwrap_or_default();
        let height = data.get("height").and_then(|v| v.as_f64()).unwrap_or(140.0).max(1.0);
        let target_bars = 160usize;
        let mut peaks = Vec::with_capacity(target_bars);

        if !raw_samples.is_empty() {
            let step = raw_samples.len() as f64 / target_bars as f64;
            for i in 0..target_bars {
                let start = (i as f64 * step).floor() as usize;
                let end = (((i + 1) as f64 * step).floor() as usize).max(start + 1);
                let mut sum = 0.0;
                let mut cnt = 0usize;
                for j in start..end.min(raw_samples.len()) {
                    sum += raw_samples[j];
                    cnt += 1;
                }
                let avg = if cnt > 0 { sum / cnt as f64 } else { 0.0 };
                let norm = ((avg / height) * 1000.0).round() / 1000.0;
                peaks.push(norm.clamp(0.08, 1.0));
            }
        }

        let result = json!({ "peaks": peaks });
        let mut guard = self.waveform_cache.lock().await;
        if guard.len() > 80 {
            if let Some(first_key) = guard.keys().next().cloned() {
                guard.remove(&first_key);
            }
        }
        guard.insert(waveform_url.to_string(), result.clone());
        Ok(Some(result))
    }
}

#[derive(Debug, Clone)]
pub struct ResolvedStream {
    pub stream_type: String,
    pub stream_url: String,
    pub quality: String,
    pub is_preview: bool,
    pub duration: i64,
    pub full_duration: i64,
}

pub fn upgrade_artwork(url: &str, size: &str) -> String {
    if url.is_empty() {
        return String::new();
    }
    ARTWORK_RE
        .replace_all(url, format!("-{size}."))
        .to_string()
}

pub fn normalize_user(u: &Value) -> Option<Value> {
    if !u.is_object() {
        return None;
    }
    let visual_banner = u
        .get("visuals")
        .and_then(|v| v.get("visuals"))
        .and_then(|v| v.as_array())
        .and_then(|arr| arr.first())
        .and_then(|item| item.get("visual_url"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let avatar_raw = u.get("avatar_url").and_then(|v| v.as_str()).unwrap_or("");
    let verified = u.get("verified").and_then(|v| v.as_bool()).unwrap_or(false)
        || u.get("badges")
            .and_then(|b| b.get("verified"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

    Some(json!({
        "id": u.get("id").and_then(|v| v.as_i64()).unwrap_or(0),
        "kind": "user",
        "username": u.get("username").and_then(|v| v.as_str()).unwrap_or("Unknown Artist"),
        "fullName": u.get("full_name").and_then(|v| v.as_str()).unwrap_or(""),
        "avatar": upgrade_artwork(avatar_raw, "t500x500"),
        "avatarSmall": upgrade_artwork(avatar_raw, "t200x200"),
        "banner": visual_banner,
        "city": u.get("city").and_then(|v| v.as_str()).unwrap_or(""),
        "country": u.get("country_code").and_then(|v| v.as_str()).unwrap_or(""),
        "description": u.get("description").and_then(|v| v.as_str()).unwrap_or(""),
        "followersCount": u.get("followers_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "followingsCount": u.get("followings_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "trackCount": u.get("track_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "likesCount": u.get("likes_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "verified": verified,
        "permalinkUrl": u.get("permalink_url").and_then(|v| v.as_str()).unwrap_or("")
    }))
}

pub fn normalize_track(t: &Value) -> Option<Value> {
    let id = t.get("id").and_then(|v| v.as_i64())?;
    let title = t.get("title").and_then(|v| v.as_str())?;
    if id == 0 || title.is_empty() {
        return None;
    }

    let user = t.get("user");
    let raw_artwork = t
        .get("artwork_url")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            user.and_then(|u| u.get("avatar_url"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("");

    let transcodings: Vec<Value> = t
        .get("media")
        .and_then(|m| m.get("transcodings"))
        .and_then(|arr| arr.as_array())
        .map(|arr| {
            arr.iter()
                .map(|tr| {
                    let fmt = tr.get("format");
                    json!({
                        "url": tr.get("url").and_then(|v| v.as_str()).unwrap_or(""),
                        "preset": tr.get("preset").and_then(|v| v.as_str()).unwrap_or(""),
                        "protocol": fmt.and_then(|f| f.get("protocol")).and_then(|v| v.as_str()).unwrap_or(""),
                        "mimeType": fmt.and_then(|f| f.get("mime_type")).and_then(|v| v.as_str()).unwrap_or(""),
                        "quality": tr.get("quality").and_then(|v| v.as_str()).unwrap_or("sq"),
                        "snipped": tr.get("snipped").and_then(|v| v.as_bool()).unwrap_or(false)
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let has_full_stream = transcodings
        .iter()
        .any(|tr| !tr.get("snipped").and_then(|v| v.as_bool()).unwrap_or(false));
    let policy = t
        .get("policy")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_uppercase();
    let access = t
        .get("access")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let is_region_blocked = policy == "BLOCK" || access == "blocked";
    let streamable_flag = t.get("streamable").and_then(|v| v.as_bool()).unwrap_or(true);
    let is_blocked = is_region_blocked
        || (!streamable_flag && transcodings.is_empty())
        || transcodings.is_empty();
    let block_reason = if is_region_blocked {
        "Недоступно в вашем регионе"
    } else if is_blocked {
        "Трек недоступен в вашем регионе или скрыт на SoundCloud"
    } else {
        ""
    };

    let all_snipped = !transcodings.is_empty()
        && transcodings
            .iter()
            .all(|tr| tr.get("snipped").and_then(|v| v.as_bool()).unwrap_or(false));
    let is_preview = !is_blocked && !has_full_stream && (policy == "SNIP" || all_snipped);
    let streamable = !is_blocked && streamable_flag && !transcodings.is_empty();

    let artist_verified = user
        .and_then(|u| u.get("verified"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
        || user
            .and_then(|u| u.get("badges"))
            .and_then(|b| b.get("verified"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

    let duration = t.get("duration").and_then(|v| v.as_i64()).unwrap_or(0);
    let full_duration = t
        .get("full_duration")
        .and_then(|v| v.as_i64())
        .unwrap_or(duration);

    Some(json!({
        "id": id,
        "kind": "track",
        "title": title,
        "artist": user.and_then(|u| u.get("username")).and_then(|v| v.as_str()).unwrap_or("Unknown Artist"),
        "artistId": user.and_then(|u| u.get("id")).and_then(|v| v.as_i64()).or_else(|| t.get("user_id").and_then(|v| v.as_i64())).unwrap_or(0),
        "artistAvatar": upgrade_artwork(user.and_then(|u| u.get("avatar_url")).and_then(|v| v.as_str()).unwrap_or(""), "t200x200"),
        "artistVerified": artist_verified,
        "artistPermalink": user.and_then(|u| u.get("permalink_url")).and_then(|v| v.as_str()).unwrap_or(""),
        "artwork": upgrade_artwork(raw_artwork, "t500x500"),
        "artworkSmall": upgrade_artwork(raw_artwork, "t200x200"),
        "duration": duration,
        "fullDuration": full_duration,
        "playbackCount": t.get("playback_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "likesCount": t.get("likes_count").and_then(|v| v.as_i64()).or_else(|| t.get("favoritings_count").and_then(|v| v.as_i64())).unwrap_or(0),
        "repostsCount": t.get("reposts_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "commentCount": t.get("comment_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "genre": t.get("genre").and_then(|v| v.as_str()).unwrap_or(""),
        "tagList": t.get("tag_list").and_then(|v| v.as_str()).unwrap_or(""),
        "description": t.get("description").and_then(|v| v.as_str()).unwrap_or(""),
        "createdAt": t.get("created_at").and_then(|v| v.as_str()).or_else(|| t.get("display_date").and_then(|v| v.as_str())).unwrap_or(""),
        "permalinkUrl": t.get("permalink_url").and_then(|v| v.as_str()).unwrap_or(""),
        "waveformUrl": t.get("waveform_url").and_then(|v| v.as_str()).unwrap_or(""),
        "trackAuthorization": t.get("track_authorization").and_then(|v| v.as_str()).unwrap_or(""),
        "transcodings": transcodings,
        "policy": policy,
        "access": access,
        "isBlocked": is_blocked,
        "blockReason": block_reason,
        "isPreview": is_preview,
        "streamable": streamable
    }))
}

pub fn normalize_playlist(p: &Value) -> Option<Value> {
    if !p.is_object() {
        return None;
    }
    let id_str = match p.get("id") {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => n.to_string(),
        _ => p
            .get("urn")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
    };
    let kind_raw = p.get("kind").and_then(|v| v.as_str()).unwrap_or("");
    let is_system = kind_raw == "system-playlist" || id_str.contains("system-playlists");
    let is_album = p.get("is_album").and_then(|v| v.as_bool()).unwrap_or(false);

    let tracks_arr = p.get("tracks").and_then(|v| v.as_array());
    let first_track_art = tracks_arr.and_then(|arr| {
        arr.iter()
            .find_map(|t| t.get("artwork_url").and_then(|v| v.as_str()).filter(|s| !s.is_empty()))
    });

    let raw_art = p
        .get("artwork_url")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            p.get("calculated_artwork_url")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
        })
        .or(first_track_art)
        .or_else(|| {
            p.get("user")
                .and_then(|u| u.get("avatar_url"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("");

    let norm_tracks: Vec<Value> = tracks_arr
        .map(|arr| arr.iter().filter_map(normalize_track).collect())
        .unwrap_or_default();

    let urn = p
        .get("urn")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| if is_system { id_str.clone() } else { String::new() });

    Some(json!({
        "id": id_str,
        "urn": urn,
        "kind": if is_system { "system-playlist" } else if is_album { "album" } else { "playlist" },
        "isSystem": is_system,
        "isAlbum": is_album,
        "title": p.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled Playlist"),
        "description": p.get("description").and_then(|v| v.as_str()).unwrap_or(""),
        "artwork": upgrade_artwork(raw_art, "t500x500"),
        "artworkSmall": upgrade_artwork(raw_art, "t200x200"),
        "trackCount": p.get("track_count").and_then(|v| v.as_i64()).unwrap_or(norm_tracks.len() as i64),
        "likesCount": p.get("likes_count").and_then(|v| v.as_i64()).unwrap_or(0),
        "permalinkUrl": p.get("permalink_url").and_then(|v| v.as_str()).unwrap_or(""),
        "user": p.get("user").and_then(normalize_user),
        "tracks": norm_tracks
    }))
}
