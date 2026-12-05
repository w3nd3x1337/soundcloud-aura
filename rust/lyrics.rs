use crate::market::search_internet_gifs;
use crate::soundcloud::SoundCloudClient;
use once_cell::sync::Lazy;
use regex::Regex;
use reqwest::{header, Client};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::Mutex;
use unicode_normalization::UnicodeNormalization;
use url::Url;

const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

static NON_WORD_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"[^a-z0-9а-я]+").unwrap());
static MULTI_SPACE_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());
static QUOTES_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r#"[’'`"«»]"#).unwrap());
static AT_PAREN_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\(@[^)]+\)").unwrap());
static AKA_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\baka\b").unwrap());
static FEAT_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)\b(?:feat\.?|ft\.?|featuring|with|prod\.?\s*by|prod\.?)\b").unwrap());
static JOINER_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\s+(?:and|и|x|×|&|\+)\s+").unwrap());
static SEP_CHARS_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"[,&+×]").unwrap());
static STOP_ARTIST_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)^(?:dj|mc|official|music|records|archive|media|sound)$").unwrap());

static TG_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)tg\s*:\s*\S+").unwrap());
static HANDLE_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)@[a-z0-9_.-]+").unwrap());
static BRACKETS_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\[[^\]]*\]").unwrap());
static NOISE_PARENS_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\([^)]*(?:prod\.?|feat\.?|ft\.?|slowed|reverb|speed\s*up|sped\s*up|nightcore|remix|official|audio|video|lyrics|bass\s*boosted|full|snippet|leak|unreleased|ai\s*cover|без\s*цензуры|uncensored|clean|explicit|reupload|archive|vip|edit)[^)]*\)").unwrap()
});
static NOISE_STARS_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\*[^*]*(?:slowed|speed\s*up|sped\s*up|reverb|nightcore|mix|remix)[^*]*\*")
        .unwrap()
});
static PROD_BY_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)\b(?:prod\.?\s*(?:by)?|beat\s*by)\s+[^\-|/()]+").unwrap());
static NOISE_WORDS_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\b(?:speed\s*up|sped\s*up|slowed\s*\+?\s*reverb|slowed|nightcore|mix\s+dj\s+.*|ai\s*cover|без\s*цензуры)\b").unwrap()
});
static PIPE_TAIL_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\|.*$").unwrap());
static EMOJI_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"[🔥💀⚡✨🎵🎶🎧💔🖤🥀]").unwrap());
static ALTERED_SPEED_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)slowed|speed\s*up|sped\s*up|nightcore|remix|mashup|\bmix\b|snippet|ai\s*cover")
        .unwrap()
});
static PLUS_ARTIST_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)\s+(?:\+|feat\.?|ft\.?)\s*([a-z0-9а-яё_.\s,&]+)$").unwrap());
static DASH_SPLIT_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+[-–—]\s+").unwrap());
static EMPTY_PARENS_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\(\s*\)").unwrap());
static ANY_PARENS_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\([^)]*\)").unwrap());
static PUNCT_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r#"[.,!?;:'"«»()]"#).unwrap());
static LRC_ROW_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"^((?:\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\])+)\s*(.*)$").unwrap());
static LRC_TIME_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]").unwrap());
static LRC_INLINE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>").unwrap());

pub struct LyricsEngine {
    cache: Mutex<HashMap<String, Value>>,
}

impl LyricsEngine {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            cache: Mutex::new(HashMap::new()),
        })
    }

    pub async fn get_track_lyrics_and_media(
        &self,
        sc: &Arc<SoundCloudClient>,
        oauth_token: &str,
        title: &str,
        artist: &str,
        duration_ms: i64,
        artist_avatar: &str,
        artist_banner: &str,
        manual_query: &str,
    ) -> Value {
        let cache_key = format!(
            "{}|{}|{}|{}",
            manual_query,
            artist.to_lowercase(),
            title.to_lowercase(),
            (duration_ms as f64 / 1000.0).round() as i64
        );

        if manual_query.is_empty() {
            let guard = self.cache.lock().await;
            if let Some(cached) = guard.get(&cache_key) {
                return cached.clone();
            }
        }

        let identity = extract_track_identity(title, artist);
        let lyrics_data =
            fetch_verified_spotify_lyrics(&sc.http, &identity, duration_ms, manual_query).await;

        let verified_artist = lyrics_data
            .as_ref()
            .map(|l| l.matched_artist.clone())
            .filter(|s| !s.is_empty())
            .or_else(|| identity.primary_artists.first().cloned())
            .unwrap_or_else(|| artist.to_string());

        let verified_title = lyrics_data
            .as_ref()
            .map(|l| l.matched_title.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                if !identity.clean_title.is_empty() {
                    identity.clean_title.clone()
                } else {
                    title.to_string()
                }
            });

        let (artist_photos, videos) = tokio::join!(
            fetch_verified_artist_photos(
                sc,
                oauth_token,
                &identity,
                &verified_artist,
                &verified_title,
                artist_avatar,
                artist_banner,
            ),
            fetch_verified_artist_videos(&sc.http, &identity, &verified_artist)
        );

        let result = json!({
            "found": lyrics_data.as_ref().map(|l| l.found).unwrap_or(false),
            "synced": lyrics_data.as_ref().map(|l| l.synced).unwrap_or(false),
            "source": lyrics_data.as_ref().map(|l| l.source.as_str()).unwrap_or(""),
            "matchedTitle": verified_title,
            "matchedArtist": verified_artist,
            "syncedLines": lyrics_data.as_ref().map(|l| l.synced_lines.clone()).unwrap_or_default(),
            "plainLines": lyrics_data.as_ref().map(|l| l.plain_lines.clone()).unwrap_or_default(),
            "artistPhotos": artist_photos,
            "videos": videos
        });

        if manual_query.is_empty() {
            let mut guard = self.cache.lock().await;
            if guard.len() > 40 {
                if let Some(first_key) = guard.keys().next().cloned() {
                    guard.remove(&first_key);
                }
            }
            guard.insert(cache_key, result.clone());
        }

        result
    }
}

fn norm_text(raw: &str) -> String {
    let nfkd: String = raw
        .to_lowercase()
        .nfkd()
        .filter(|&c| !('\u{0300}'..='\u{036f}').contains(&c))
        .map(|c| if c == 'ё' { 'е' } else { c })
        .collect();
    let no_quotes = QUOTES_RE.replace_all(&nfkd, "");
    let words = NON_WORD_RE.replace_all(&no_quotes, " ");
    MULTI_SPACE_RE.replace_all(&words, " ").trim().to_string()
}

fn norm_compact(raw: &str) -> String {
    norm_text(raw).replace(' ', "")
}

fn squeeze_repeated(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prev: Option<char> = None;
    let mut run = 0usize;
    for ch in s.chars() {
        if Some(ch) == prev {
            run += 1;
        } else {
            if let Some(p) = prev {
                if run >= 3 {
                    out.push(p);
                } else {
                    for _ in 0..run {
                        out.push(p);
                    }
                }
            }
            prev = Some(ch);
            run = 1;
        }
    }
    if let Some(p) = prev {
        if run >= 3 {
            out.push(p);
        } else {
            for _ in 0..run {
                out.push(p);
            }
        }
    }
    out
}

fn levenshtein(a: &str, b: &str) -> usize {
    if a == b {
        return 0;
    }
    let ac: Vec<char> = a.chars().collect();
    let bc: Vec<char> = b.chars().collect();
    if ac.is_empty() {
        return bc.len();
    }
    if bc.is_empty() {
        return ac.len();
    }
    let mut prev: Vec<usize> = (0..=bc.len()).collect();
    let mut curr = vec![0usize; bc.len() + 1];
    for i in 1..=ac.len() {
        curr[0] = i;
        for j in 1..=bc.len() {
            let cost = if ac[i - 1] == bc[j - 1] { 0 } else { 1 };
            curr[j] = (curr[j - 1] + 1).min(prev[j] + 1).min(prev[j - 1] + cost);
        }
        prev.copy_from_slice(&curr);
    }
    prev[bc.len()]
}

fn string_similarity(a_raw: &str, b_raw: &str) -> f64 {
    let a = norm_compact(a_raw);
    let b = norm_compact(b_raw);
    if a.is_empty() || b.is_empty() {
        return 0.0;
    }
    if a == b {
        return 1.0;
    }
    let a_sq = squeeze_repeated(&a);
    let b_sq = squeeze_repeated(&b);
    if a_sq == b_sq && a_sq.chars().count() >= 3 {
        return 0.94;
    }
    let max_len = a.chars().count().max(b.chars().count()) as f64;
    let dist = levenshtein(&a, &b) as f64;
    (1.0 - dist / max_len).max(0.0)
}

fn split_artist_names(raw: &str) -> Vec<String> {
    if raw.trim().is_empty() {
        return Vec::new();
    }
    let s = AT_PAREN_RE.replace_all(raw, " ");
    let s = AKA_RE.replace_all(&s, ",");
    let s = FEAT_RE.replace_all(&s, ",");
    let s = JOINER_RE.replace_all(&s, ",");
    let s = SEP_CHARS_RE.replace_all(&s, ",");
    s.split(',')
        .map(|part| part.trim().to_string())
        .filter(|part| part.chars().count() >= 2 && !STOP_ARTIST_RE.is_match(part))
        .collect()
}

fn clean_track_noise(raw: &str) -> String {
    let s = TG_RE.replace_all(raw, " ");
    let s = HANDLE_RE.replace_all(&s, " ");
    let s = BRACKETS_RE.replace_all(&s, " ");
    let s = NOISE_PARENS_RE.replace_all(&s, " ");
    let s = NOISE_STARS_RE.replace_all(&s, " ");
    let s = PROD_BY_RE.replace_all(&s, " ");
    let s = NOISE_WORDS_RE.replace_all(&s, " ");
    let s = PIPE_TAIL_RE.replace_all(&s, " ");
    let s = EMOJI_RE.replace_all(&s, " ");
    MULTI_SPACE_RE.replace_all(&s, " ").trim().to_string()
}

struct TrackIdentity {
    clean_title: String,
    title_variants: Vec<String>,
    primary_artists: Vec<String>,
    uploader_artists: Vec<String>,
    all_artists: Vec<String>,
    has_explicit_title_artist: bool,
    is_altered_speed: bool,
}

fn dedup_artists(list: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for a in list {
        let key = norm_compact(&a);
        if !key.is_empty() && seen.insert(key) {
            out.push(a);
        }
    }
    out
}

fn extract_track_identity(raw_title: &str, raw_artist: &str) -> TrackIdentity {
    let is_altered_speed = ALTERED_SPEED_RE.is_match(raw_title);
    let uploader_clean = clean_track_noise(raw_artist);
    let uploader_artists = split_artist_names(&uploader_clean);

    let mut working_title = clean_track_noise(raw_title);
    let mut title_artists = Vec::new();
    let mut featured_artists = Vec::new();

    if let Some(caps) = PLUS_ARTIST_RE.captures(&working_title.clone()) {
        if let (Some(full), Some(grp)) = (caps.get(0), caps.get(1)) {
            featured_artists.extend(split_artist_names(grp.as_str()));
            working_title = working_title[..full.start()].trim().to_string();
        }
    }

    let dash_parts: Vec<&str> = DASH_SPLIT_RE.split(&working_title).collect();
    if dash_parts.len() >= 2 {
        let left = dash_parts[0].trim();
        let right = dash_parts[1..].join(" - ");
        let right = right.trim();
        if left.chars().count() >= 2 && !right.is_empty() {
            title_artists = split_artist_names(left);
            working_title = right.to_string();
        }
    }

    let clean_title = MULTI_SPACE_RE
        .replace_all(&EMPTY_PARENS_RE.replace_all(&working_title, ""), " ")
        .trim()
        .to_string();
    let title_no_parens = MULTI_SPACE_RE
        .replace_all(&ANY_PARENS_RE.replace_all(&clean_title, " "), " ")
        .trim()
        .to_string();

    let has_explicit_title_artist = !title_artists.is_empty();
    let mut primary_raw = if has_explicit_title_artist {
        title_artists.clone()
    } else {
        uploader_artists.clone()
    };
    primary_raw.extend(featured_artists);
    let primary_artists = dedup_artists(primary_raw);

    let mut all_raw = primary_artists.clone();
    all_raw.extend(uploader_artists.clone());
    let all_artists = dedup_artists(all_raw);

    let mut title_variants = Vec::new();
    for tv in [&clean_title, &title_no_parens] {
        if !tv.is_empty() && !title_variants.contains(tv) {
            title_variants.push(tv.clone());
        }
    }

    TrackIdentity {
        clean_title: if clean_title.is_empty() {
            raw_title.to_string()
        } else {
            clean_title
        },
        title_variants,
        primary_artists,
        uploader_artists,
        all_artists,
        has_explicit_title_artist,
        is_altered_speed,
    }
}

fn title_match_score(cand_title_raw: &str, target_variants: &[String]) -> f64 {
    let cleaned = norm_text(&clean_track_noise(cand_title_raw));
    let cand = if cleaned.is_empty() {
        norm_text(cand_title_raw)
    } else {
        cleaned
    };
    if cand.is_empty() {
        return 0.0;
    }
    let cand_compact = cand.replace(' ', "");
    let cand_tokens: Vec<&str> = cand.split(' ').filter(|s| !s.is_empty()).collect();

    let mut best = 0.0f64;
    for tv in target_variants {
        let target = norm_text(tv);
        if target.is_empty() {
            continue;
        }
        if cand == target {
            return 1.0;
        }
        let target_compact = target.replace(' ', "");
        if cand_compact == target_compact {
            return 0.98;
        }

        let target_tokens: Vec<&str> = target.split(' ').filter(|s| !s.is_empty()).collect();
        if target_tokens.len() == 1 {
            let sim = string_similarity(&cand_compact, &target_compact);
            if sim >= 0.90 {
                best = best.max(sim);
            } else if cand_tokens.first() == target_tokens.first() && cand_tokens.len() <= 2 {
                best = best.max(0.86);
            }
            continue;
        }

        let set_t: HashSet<&str> = target_tokens.iter().copied().collect();
        let set_c: HashSet<&str> = cand_tokens.iter().copied().collect();
        let overlap = set_t.iter().filter(|t| set_c.contains(*t)).count();
        let dice = (2.0 * overlap as f64) / (set_t.len() + set_c.len()) as f64;
        let recall = overlap as f64 / set_t.len() as f64;
        if (recall - 1.0).abs() < f64::EPSILON && cand_tokens.len() <= target_tokens.len() + 2 {
            best = best.max(0.90);
        } else {
            best = best.max(dice);
        }
        let lev = string_similarity(&cand_compact, &target_compact);
        if lev > best {
            best = lev;
        }
    }
    best
}

fn artist_match_score(cand_artist_raw: &str, expected_artists: &[String]) -> f64 {
    if cand_artist_raw.is_empty() || expected_artists.is_empty() {
        return 0.0;
    }
    let mut cand_list = split_artist_names(cand_artist_raw);
    if cand_list.is_empty() {
        cand_list.push(cand_artist_raw.to_string());
    }
    let mut best = 0.0f64;
    for ca in &cand_list {
        for ea in expected_artists {
            best = best.max(string_similarity(ca, ea));
            best = best.max(string_similarity(cand_artist_raw, ea));
        }
    }
    best
}

fn parse_lrc(lrc_text: &str) -> Vec<Value> {
    let mut lines: Vec<(i64, String)> = Vec::new();
    for raw_line in lrc_text.lines() {
        let Some(caps) = LRC_ROW_RE.captures(raw_line.trim()) else {
            continue;
        };
        let tags = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        let raw_text = caps.get(2).map(|m| m.as_str()).unwrap_or("");
        let text = LRC_INLINE_RE.replace_all(raw_text, "").trim().to_string();

        for tc in LRC_TIME_RE.captures_iter(tags) {
            let mins: i64 = tc.get(1).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
            let secs: i64 = tc.get(2).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
            let frac_raw = tc.get(3).map(|m| m.as_str()).unwrap_or("0");
            let frac_num: i64 = frac_raw.parse().unwrap_or(0);
            let ms = match frac_raw.len() {
                2 => frac_num * 10,
                1 => frac_num * 100,
                _ => frac_num,
            };
            let time_ms = mins * 60_000 + secs * 1000 + ms;
            lines.push((time_ms, text.clone()));
        }
    }
    lines.sort_by_key(|(t, _)| *t);

    let mut filtered = Vec::new();
    for i in 0..lines.len() {
        let (t, ref txt) = lines[i];
        if !txt.is_empty() || (i > 0 && !lines[i - 1].1.is_empty()) {
            filtered.push(json!({ "timeMs": t, "text": txt }));
        }
    }
    filtered
}

struct VerifiedLyrics {
    found: bool,
    synced: bool,
    source: String,
    matched_title: String,
    matched_artist: String,
    synced_lines: Vec<Value>,
    plain_lines: Vec<String>,
}

async fn fetch_verified_spotify_lyrics(
    http: &Client,
    identity: &TrackIdentity,
    duration_ms: i64,
    manual_query: &str,
) -> Option<VerifiedLyrics> {
    let duration_sec = if duration_ms > 0 {
        (duration_ms as f64 / 1000.0).round() as i64
    } else {
        0
    };

    let mut queries: Vec<Vec<(&'static str, String)>> = Vec::new();
    if !manual_query.is_empty() {
        let parsed = extract_track_identity(manual_query, "");
        if parsed.has_explicit_title_artist {
            if let Some(a) = parsed.primary_artists.first() {
                queries.push(vec![
                    ("track_name", parsed.clean_title.clone()),
                    ("artist_name", a.clone()),
                ]);
            }
        }
        queries.push(vec![("q", manual_query.trim().to_string())]);
    } else {
        for artist in identity.primary_artists.iter().take(3) {
            for tv in identity.title_variants.iter().take(2) {
                queries.push(vec![
                    ("track_name", tv.clone()),
                    ("artist_name", artist.clone()),
                ]);
                let no_punct = MULTI_SPACE_RE
                    .replace_all(&PUNCT_RE.replace_all(tv, " "), " ")
                    .trim()
                    .to_string();
                if !no_punct.is_empty() && &no_punct != tv {
                    queries.push(vec![
                        ("track_name", no_punct),
                        ("artist_name", artist.clone()),
                    ]);
                }
            }
        }
        if let Some(a0) = identity.primary_artists.first() {
            if !identity.clean_title.is_empty() {
                queries.push(vec![("q", format!("{a0} {}", identity.clean_title))]);
            }
        }
        if let Some(a1) = identity.primary_artists.get(1) {
            if !identity.clean_title.is_empty() {
                queries.push(vec![("q", format!("{a1} {}", identity.clean_title))]);
            }
        }
        if identity.has_explicit_title_artist {
            if let Some(up0) = identity.uploader_artists.first() {
                if !identity.clean_title.is_empty() {
                    queries.push(vec![
                        ("track_name", identity.clean_title.clone()),
                        ("artist_name", up0.clone()),
                    ]);
                }
            }
        }
    }

    let mut seen_q = HashSet::new();
    let mut unique_queries = Vec::new();
    for q in queries {
        let key = format!("{q:?}").to_lowercase();
        if seen_q.insert(key) {
            unique_queries.push(q);
        }
    }

    let mut all_candidates = Vec::new();
    let mut seen_ids = HashSet::new();

    for q_params in unique_queries.into_iter().take(6) {
        let mut url = Url::parse("https://lrclib.net/api/search").unwrap();
        {
            let mut pairs = url.query_pairs_mut();
            for (k, v) in &q_params {
                pairs.append_pair(k, v);
            }
        }
        let Ok(res) = http
            .get(url.as_str())
            .header(
                header::USER_AGENT,
                "AuraCloud/2.8 (Spotify-Synced SoundCloud Client)",
            )
            .send()
            .await
        else {
            continue;
        };
        if !res.status().is_success() {
            continue;
        }
        let Ok(Value::Array(list)) = res.json::<Value>().await else {
            continue;
        };
        for item in list.into_iter().take(10) {
            let Some(id) = item.get("id").and_then(|v| v.as_i64()) else {
                continue;
            };
            let has_synced = item
                .get("syncedLyrics")
                .and_then(|v| v.as_str())
                .map(|s| !s.is_empty())
                .unwrap_or(false);
            let has_plain = item
                .get("plainLyrics")
                .and_then(|v| v.as_str())
                .map(|s| !s.is_empty())
                .unwrap_or(false);
            let instrumental = item
                .get("instrumental")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if (!has_synced && !has_plain) || instrumental {
                continue;
            }
            if seen_ids.insert(id) {
                all_candidates.push(item);
            }
        }
    }

    if all_candidates.is_empty() {
        return None;
    }

    let manual_identity = if !manual_query.is_empty() {
        Some(extract_track_identity(manual_query, ""))
    } else {
        None
    };

    let mut best: Option<Value> = None;
    let mut best_score = -1.0f64;

    for item in all_candidates {
        let track_name = item.get("trackName").and_then(|v| v.as_str()).unwrap_or("");
        let artist_name = item
            .get("artistName")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let item_dur = item.get("duration").and_then(|v| v.as_f64());

        let (t_score, a_score) = if let Some(ref mid) = manual_identity {
            let manual_full = norm_text(manual_query);
            let cand_full = norm_text(&format!("{artist_name} {track_name}"));
            let ts = title_match_score(
                track_name,
                &[mid.clean_title.clone(), manual_query.to_string()],
            );
            let as_ = if !mid.primary_artists.is_empty() {
                artist_match_score(artist_name, &mid.primary_artists)
            } else {
                0.7
            };
            let full_tokens: Vec<&str> = manual_full
                .split(' ')
                .filter(|w| w.chars().count() >= 2)
                .collect();
            let matched = full_tokens.iter().filter(|w| cand_full.contains(*w)).count();
            let coverage = if !full_tokens.is_empty() {
                matched as f64 / full_tokens.len() as f64
            } else {
                0.0
            };
            if ts < 0.55 && coverage < 0.65 {
                continue;
            }
            (ts, as_)
        } else {
            let ts = title_match_score(track_name, &identity.title_variants);
            let primary_a = artist_match_score(artist_name, &identity.primary_artists);
            let all_a = artist_match_score(artist_name, &identity.all_artists);
            let as_ = primary_a.max(all_a * 0.92);

            let is_single_word = norm_text(&identity.clean_title)
                .split(' ')
                .filter(|s| !s.is_empty())
                .count()
                <= 1;
            let min_t = if is_single_word { 0.90 } else { 0.74 };
            if ts < min_t || as_ < 0.80 {
                continue;
            }
            if !identity.is_altered_speed && duration_sec > 20 {
                if let Some(d) = item_dur {
                    if d > 15.0 && (d - duration_sec as f64).abs() > 45.0 {
                        continue;
                    }
                }
            }
            (ts, as_)
        };

        let mut score = t_score * 120.0 + a_score * 120.0;
        if item
            .get("syncedLyrics")
            .and_then(|v| v.as_str())
            .map(|s| !s.is_empty())
            .unwrap_or(false)
        {
            score += 65.0;
        }
        if duration_sec > 0 {
            if let Some(d) = item_dur {
                let diff = (d - duration_sec as f64).abs();
                if diff <= 5.0 {
                    score += 28.0;
                } else if diff <= 15.0 {
                    score += 14.0;
                } else if diff > 30.0 {
                    score -= 18.0;
                }
            }
        }

        if score > best_score {
            best_score = score;
            best = Some(item);
        }
    }

    let best = best?;
    let synced_lines = best
        .get("syncedLyrics")
        .and_then(|v| v.as_str())
        .map(parse_lrc)
        .unwrap_or_default();
    let plain_lines: Vec<String> = best
        .get("plainLyrics")
        .and_then(|v| v.as_str())
        .map(|s| s.lines().map(|l| l.trim().to_string()).collect())
        .unwrap_or_else(|| {
            synced_lines
                .iter()
                .filter_map(|l| l.get("text").and_then(|v| v.as_str()).map(|s| s.to_string()))
                .collect()
        });

    let found = !synced_lines.is_empty() || plain_lines.iter().any(|s| !s.is_empty());
    Some(VerifiedLyrics {
        found,
        synced: !synced_lines.is_empty(),
        source: "Spotify / LRCLIB".into(),
        matched_title: best
            .get("trackName")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(&identity.clean_title)
            .to_string(),
        matched_artist: best
            .get("artistName")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .or_else(|| identity.primary_artists.first().map(|s| s.as_str()))
            .unwrap_or("")
            .to_string(),
        synced_lines,
        plain_lines,
    })
}

async fn fetch_verified_artist_photos(
    sc: &Arc<SoundCloudClient>,
    oauth_token: &str,
    identity: &TrackIdentity,
    verified_artist_name: &str,
    verified_track_title: &str,
    fallback_avatar: &str,
    fallback_banner: &str,
) -> Vec<String> {
    let mut target_raw = split_artist_names(verified_artist_name);
    target_raw.extend(identity.primary_artists.clone());
    let target_artists: Vec<String> = dedup_artists(target_raw).into_iter().take(2).collect();

    let main_artist = target_artists.first().cloned().unwrap_or_default();
    let track_for_verify = if !verified_track_title.is_empty() {
        verified_track_title.to_string()
    } else {
        identity.clean_title.clone()
    };

    let sc_task = async {
        if main_artist.is_empty() {
            return Vec::new();
        }
        let Ok(res) = sc
            .search_soundcloud(&main_artist, "users", 8, 0, oauth_token)
            .await
        else {
            return Vec::new();
        };
        let mut exact: Vec<Value> = res
            .get("users")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter(|u| {
                let uname = u.get("username").and_then(|v| v.as_str()).unwrap_or("");
                string_similarity(uname, &main_artist) >= 0.94
            })
            .collect();
        if exact.is_empty() {
            return Vec::new();
        }
        exact.sort_by(|a, b| {
            let fa = a.get("followersCount").and_then(|v| v.as_i64()).unwrap_or(0);
            let fb = b.get("followersCount").and_then(|v| v.as_i64()).unwrap_or(0);
            fb.cmp(&fa)
        });
        let real = &exact[0];
        let mut out = Vec::new();
        if let Some(av) = real.get("avatar").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            out.push(av.to_string());
        }
        if let Some(bn) = real.get("banner").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            out.push(bn.to_string());
        }
        out
    };

    let deezer_track_task = async {
        if main_artist.is_empty() || track_for_verify.is_empty() {
            return Vec::new();
        }
        let q = format!(r#"artist:"{main_artist}" track:"{track_for_verify}""#);
        let url = format!(
            "https://api.deezer.com/search/track?q={}&limit=5",
            urlencoding::encode(&q)
        );
        let Ok(res) = sc.http.get(&url).header(header::USER_AGENT, UA).send().await else {
            return Vec::new();
        };
        if !res.status().is_success() {
            return Vec::new();
        }
        let Ok(j) = res.json::<Value>().await else {
            return Vec::new();
        };
        j.get("data")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter(|tr| {
                        let an = tr
                            .get("artist")
                            .and_then(|a| a.get("name"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let tt = tr.get("title").and_then(|v| v.as_str()).unwrap_or("");
                        string_similarity(an, &main_artist) >= 0.90
                            && title_match_score(tt, &[track_for_verify.clone()]) >= 0.72
                    })
                    .filter_map(|tr| {
                        let a = tr.get("artist")?;
                        let u = a
                            .get("picture_xl")
                            .and_then(|v| v.as_str())
                            .or_else(|| a.get("picture_big").and_then(|v| v.as_str()))?;
                        if u.is_empty() || u.contains("/images/artist//") {
                            None
                        } else {
                            Some(u.to_string())
                        }
                    })
                    .collect()
            })
            .unwrap_or_default()
    };

    let deezer_artist_task = async {
        if main_artist.is_empty() {
            return Vec::new();
        }
        let url = format!(
            "https://api.deezer.com/search/artist?q={}&limit=6",
            urlencoding::encode(&main_artist)
        );
        let Ok(res) = sc.http.get(&url).header(header::USER_AGENT, UA).send().await else {
            return Vec::new();
        };
        if !res.status().is_success() {
            return Vec::new();
        }
        let Ok(j) = res.json::<Value>().await else {
            return Vec::new();
        };
        let target_compact = norm_compact(&main_artist);
        j.get("data")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter(|a| {
                        let an = a.get("name").and_then(|v| v.as_str()).unwrap_or("");
                        norm_compact(an) == target_compact
                    })
                    .filter_map(|a| {
                        let u = a
                            .get("picture_xl")
                            .and_then(|v| v.as_str())
                            .or_else(|| a.get("picture_big").and_then(|v| v.as_str()))?;
                        if u.is_empty() || u.contains("/images/artist//") {
                            None
                        } else {
                            Some(u.to_string())
                        }
                    })
                    .collect()
            })
            .unwrap_or_default()
    };

    let (sc_pics, dz_track_pics, dz_artist_pics) =
        tokio::join!(sc_task, deezer_track_task, deezer_artist_task);

    let mut photos = Vec::new();
    let mut seen = HashSet::new();
    let push_photo = |photos: &mut Vec<String>, seen: &mut HashSet<String>, url: String| {
        if (url.starts_with("https://") || url.starts_with("http://")) && seen.insert(url.clone()) {
            photos.push(url);
        }
    };

    for list in [sc_pics, dz_track_pics, dz_artist_pics] {
        for u in list {
            push_photo(&mut photos, &mut seen, u);
        }
    }

    let uploader_joined = identity.uploader_artists.join(", ");
    let uploader_matches_real = !identity.has_explicit_title_artist
        || artist_match_score(&uploader_joined, &target_artists) >= 0.85;

    if uploader_matches_real || photos.is_empty() {
        if !fallback_avatar.is_empty() {
            push_photo(
                &mut photos,
                &mut seen,
                fallback_avatar.replace("-t200x200.", "-t500x500."),
            );
        }
        if !fallback_banner.is_empty() {
            push_photo(&mut photos, &mut seen, fallback_banner.to_string());
        }
    }

    photos.truncate(6);
    photos
}

async fn fetch_verified_artist_videos(
    http: &Client,
    identity: &TrackIdentity,
    verified_artist_name: &str,
) -> Vec<Value> {
    let main_artist = split_artist_names(verified_artist_name)
        .into_iter()
        .next()
        .or_else(|| identity.primary_artists.first().cloned())
        .unwrap_or_default();
    let artist_norm = norm_text(&main_artist);
    if artist_norm.chars().count() < 2 {
        return Vec::new();
    }
    let artist_compact = norm_compact(&main_artist);

    let items = search_internet_gifs(http, &format!("{main_artist} music"), 14).await;
    items
        .into_iter()
        .filter(|it| {
            let title = it.get("title").and_then(|v| v.as_str()).unwrap_or("");
            norm_text(title).contains(&artist_norm) || norm_compact(title).contains(&artist_compact)
        })
        .filter_map(|it| {
            let mp4 = it.get("previewMp4").and_then(|v| v.as_str()).unwrap_or("");
            let gif = it
                .get("gifUrl")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| it.get("thumb").and_then(|v| v.as_str()))
                .unwrap_or("");
            if mp4.is_empty() && gif.is_empty() {
                return None;
            }
            Some(json!({
                "id": it.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                "title": it.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                "mp4": mp4,
                "gif": gif
            }))
        })
        .take(6)
        .collect()
}
