use once_cell::sync::Lazy;
use regex::Regex;
use reqwest::{header, Client};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use url::Url;

const GIPHY_KEY: &str = "Gc7131jiJuvI7IdN0HZ1D7nh0ow5BU6g";
const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

pub const ALLOWED_MEDIA_HOSTS: &[&str] = &[
    "sndcdn.com",
    "soundcloud.cloud",
    "soundcloud.com",
    "akamaized.net",
    "cloudfront.net",
];

pub const ALLOWED_WALLPAPER_HOSTS: &[&str] = &[
    "wallhaven.cc",
    "w.wallhaven.cc",
    "th.wallhaven.cc",
    "tenor.com",
    "media.tenor.com",
    "media1.tenor.com",
    "media2.tenor.com",
    "giphy.com",
    "media.giphy.com",
    "media0.giphy.com",
    "media1.giphy.com",
    "media2.giphy.com",
    "media3.giphy.com",
    "media4.giphy.com",
    "i.giphy.com",
    "images.unsplash.com",
    "i1.sndcdn.com",
];

static SLUG_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)[^a-z0-9а-яё]+").unwrap());
static TENOR_MEDIA_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"https://media[0-9]?\.tenor\.com/(?:m/)?([a-zA-Z0-9_-]{8,16})(AAAA[a-zA-Z0-9]|AAAP[a-zA-Z0-9])/([a-zA-Z0-9_-]+)\.(gif|mp4|webp)").unwrap()
});
static GIPHY_TITLE_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\s+GIF.*$").unwrap());

pub fn is_allowed_host(raw_url: &str, allowlist: &[&str]) -> bool {
    let Ok(parsed) = Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    allowlist
        .iter()
        .any(|&domain| host == domain || host.ends_with(&format!(".{domain}")))
}

fn title_case_slug(s: &str) -> String {
    s.split('-')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().to_string() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

struct TenorEntry {
    base_id: String,
    name: String,
    gif: String,
    mp4: String,
    hd_gif: String,
}

pub async fn search_internet_gifs(http: &Client, query: &str, limit: usize) -> Vec<Value> {
    let q = if query.trim().is_empty() {
        "anime aesthetic rain"
    } else {
        query.trim()
    };
    let q_low = q.to_lowercase();
    let slug_raw = SLUG_RE.replace_all(&q_low, "-");
    let slug = slug_raw.trim_matches('-');
    let slug = if slug.is_empty() { "anime-aesthetic" } else { slug };

    let tenor_fut = async {
        let url = format!("https://tenor.com/search/{}-gifs", urlencoding::encode(slug));
        let Ok(res) = http.get(&url).header(header::USER_AGENT, BROWSER_UA).send().await else {
            return Vec::new();
        };
        if !res.status().is_success() {
            return Vec::new();
        }
        let Ok(html) = res.text().await else {
            return Vec::new();
        };

        let mut order = Vec::new();
        let mut by_base: HashMap<String, TenorEntry> = HashMap::new();
        for caps in TENOR_MEDIA_RE.captures_iter(&html) {
            let full_url = caps.get(0).map(|m| m.as_str()).unwrap_or("");
            let base_id = caps.get(1).map(|m| m.as_str()).unwrap_or("");
            let variant = caps.get(2).map(|m| m.as_str()).unwrap_or("");
            let name = caps.get(3).map(|m| m.as_str()).unwrap_or("");
            let ext = caps.get(4).map(|m| m.as_str()).unwrap_or("");

            if !by_base.contains_key(base_id) {
                order.push(base_id.to_string());
                by_base.insert(
                    base_id.to_string(),
                    TenorEntry {
                        base_id: base_id.to_string(),
                        name: name.to_string(),
                        gif: String::new(),
                        mp4: String::new(),
                        hd_gif: String::new(),
                    },
                );
            }
            if let Some(entry) = by_base.get_mut(base_id) {
                if ext == "gif" {
                    if variant == "AAAAd" {
                        entry.hd_gif = full_url.to_string();
                    } else if entry.gif.is_empty() || variant == "AAAAC" {
                        entry.gif = full_url.to_string();
                    }
                } else if ext == "mp4" && (variant == "AAAPo" || entry.mp4.is_empty()) {
                    entry.mp4 = full_url.to_string();
                }
            }
        }

        let mut items = Vec::new();
        for base_id in order {
            let Some(entry) = by_base.get(&base_id) else {
                continue;
            };
            let preview_gif = if !entry.hd_gif.is_empty() {
                &entry.hd_gif
            } else {
                &entry.gif
            };
            let best_media = if !entry.mp4.is_empty() {
                &entry.mp4
            } else {
                preview_gif
            };
            if preview_gif.is_empty() && best_media.is_empty() {
                continue;
            }
            let nice_title = title_case_slug(&entry.name);
            let b0 = entry.base_id.as_bytes().first().copied().unwrap_or(65) as usize;
            let b1 = entry.base_id.as_bytes().get(1).copied().unwrap_or(66) as usize;
            items.push(json!({
                "id": format!("tn-{}", entry.base_id),
                "title": if nice_title.is_empty() { q } else { &nice_title },
                "author": "tenor · HD live",
                "thumb": if !preview_gif.is_empty() { preview_gif } else { best_media },
                "previewMp4": entry.mp4,
                "fullUrl": best_media,
                "gifUrl": if !preview_gif.is_empty() { preview_gif } else { best_media },
                "isVideo": !entry.mp4.is_empty(),
                "quality": if !entry.mp4.is_empty() { "HD LOOP" } else { "HD GIF" },
                "likes": 120 + (b0 * 7) % 680,
                "downloads": 400 + (b1 * 19) % 2400
            }));
            if items.len() >= 14 {
                break;
            }
        }
        items
    };

    let giphy_fut = async {
        let url = format!(
            "https://api.giphy.com/v1/gifs/search?api_key={GIPHY_KEY}&q={}&limit=28&rating=pg-13",
            urlencoding::encode(q)
        );
        let Ok(res) = http.get(&url).send().await else {
            return Vec::new();
        };
        if !res.status().is_success() {
            return Vec::new();
        }
        let Ok(json_val) = res.json::<Value>().await else {
            return Vec::new();
        };

        let mut items = Vec::new();
        if let Some(arr) = json_val.get("data").and_then(|v| v.as_array()) {
            for g in arr {
                let orig = g.get("images").and_then(|i| i.get("original"));
                let w: f64 = orig
                    .and_then(|o| o.get("width"))
                    .and_then(|v| v.as_str())
                    .and_then(|s| s.parse().ok())
                    .unwrap_or(0.0);
                let h: f64 = orig
                    .and_then(|o| o.get("height"))
                    .and_then(|v| v.as_str())
                    .and_then(|s| s.parse().ok())
                    .unwrap_or(0.0);
                if w < 400.0 || w / h.max(1.0) < 1.18 {
                    continue;
                }
                let mp4_url = g
                    .get("images")
                    .and_then(|i| i.get("original_mp4"))
                    .and_then(|m| m.get("mp4"))
                    .and_then(|v| v.as_str())
                    .or_else(|| orig.and_then(|o| o.get("mp4")).and_then(|v| v.as_str()))
                    .unwrap_or("");
                let gif_url = orig
                    .and_then(|o| o.get("url"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if gif_url.is_empty() && mp4_url.is_empty() {
                    continue;
                }
                let gid = g.get("id").and_then(|v| v.as_str()).unwrap_or("gp");
                let raw_title = g.get("title").and_then(|v| v.as_str()).unwrap_or(q);
                let clean_title = GIPHY_TITLE_RE.replace(raw_title, "").trim().to_string();
                let username = g.get("username").and_then(|v| v.as_str()).unwrap_or("");
                let b0 = gid.as_bytes().first().copied().unwrap_or(65) as usize;
                let b1 = gid.as_bytes().get(1).copied().unwrap_or(66) as usize;

                items.push(json!({
                    "id": format!("gp-{gid}"),
                    "title": if clean_title.is_empty() { q } else { &clean_title },
                    "author": if !username.is_empty() { format!("@{username}") } else { "giphy · HD".to_string() },
                    "thumb": gif_url,
                    "previewMp4": mp4_url,
                    "fullUrl": if !mp4_url.is_empty() { mp4_url } else { gif_url },
                    "gifUrl": if !gif_url.is_empty() { gif_url } else { mp4_url },
                    "isVideo": !mp4_url.is_empty(),
                    "quality": format!("{}×{}", w as u32, h as u32),
                    "likes": 90 + (b0 * 11) % 520,
                    "downloads": 300 + (b1 * 23) % 1900
                }));
                if items.len() >= 14 {
                    break;
                }
            }
        }
        items
    };

    let (tenor_list, giphy_list) = tokio::join!(tenor_fut, giphy_fut);
    let mut results = Vec::new();
    let mut seen = HashSet::new();
    let max_len = tenor_list.len().max(giphy_list.len());

    for i in 0..max_len {
        if results.len() >= limit {
            break;
        }
        for item in [tenor_list.get(i), giphy_list.get(i)].into_iter().flatten() {
            if results.len() >= limit {
                break;
            }
            let id = item
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if seen.insert(id) {
                results.push(item.clone());
            }
        }
    }
    results
}

pub async fn search_wallhaven(
    http: &Client,
    q: &str,
    sorting: &str,
    categories: &str,
    page: usize,
) -> Result<Value, (u16, String)> {
    let valid_sort = match sorting {
        "favorites" | "toplist" | "date_added" | "views" | "random" => sorting,
        _ => "favorites",
    };
    let page = page.max(1);
    let mut url = Url::parse("https://wallhaven.cc/api/v1/search").unwrap();
    {
        let mut pairs = url.query_pairs_mut();
        pairs.append_pair("purity", "100");
        pairs.append_pair("sorting", valid_sort);
        pairs.append_pair("categories", if categories.is_empty() { "110" } else { categories });
        pairs.append_pair("atleast", "1920x1080");
        pairs.append_pair("page", &page.to_string());
        if !q.trim().is_empty() {
            pairs.append_pair("q", q.trim());
        }
    }

    let resp = http
        .get(url.as_str())
        .header(header::USER_AGENT, "AuraCloud/2.5")
        .send()
        .await
        .map_err(|e| (500, format!("Wallhaven request failed: {e}")))?;

    let status = resp.status().as_u16();
    if status < 200 || status >= 300 {
        return Err((status, "Ошибка загрузки онлайн-обоев".into()));
    }
    let json_val: Value = resp
        .json()
        .await
        .map_err(|e| (502, format!("Wallhaven JSON error: {e}")))?;

    let items: Vec<Value> = json_val
        .get("data")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .map(|w| {
                    let wid = w.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let cat = w.get("category").and_then(|v| v.as_str()).unwrap_or("general");
                    let thumbs = w.get("thumbs");
                    let thumb = thumbs
                        .and_then(|t| t.get("large"))
                        .and_then(|v| v.as_str())
                        .or_else(|| thumbs.and_then(|t| t.get("original")).and_then(|v| v.as_str()))
                        .unwrap_or("");
                    json!({
                        "id": format!("wh-{wid}"),
                        "title": format!("{} #{wid}", if cat == "anime" { "Anime" } else { "Wallpaper" }),
                        "author": if cat == "anime" { "anime · wallhaven" } else { "wallhaven" },
                        "category": cat,
                        "resolution": w.get("resolution").and_then(|v| v.as_str()).unwrap_or(""),
                        "thumb": thumb,
                        "fullUrl": w.get("path").and_then(|v| v.as_str()).unwrap_or(""),
                        "colors": w.get("colors").cloned().unwrap_or_else(|| json!([])),
                        "likes": w.get("favorites").and_then(|v| v.as_i64()).unwrap_or(0),
                        "views": w.get("views").and_then(|v| v.as_i64()).unwrap_or(0),
                        "createdAt": w.get("created_at").and_then(|v| v.as_str()).unwrap_or("")
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let last_page = json_val
        .get("meta")
        .and_then(|m| m.get("last_page"))
        .and_then(|v| v.as_i64())
        .unwrap_or(1);
    let total = json_val
        .get("meta")
        .and_then(|m| m.get("total"))
        .and_then(|v| v.as_i64())
        .unwrap_or(items.len() as i64);

    Ok(json!({
        "items": items,
        "page": page,
        "lastPage": last_page,
        "total": total
    }))
}
