// Prevents additional console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod store_providers;
mod hardware_detector;
mod tuning_engine;
mod fps_overlay;
mod database;

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use std::{fs, path::{Path, PathBuf}};
use tauri::{AppHandle, Emitter, Manager, State};

use store_providers::{
    detect_all_store_providers, launch_store_by_id, to_canonical_game_id,
    OnlineGameDetails, OnlineMovie, OnlineSearchResultItem, OnlineStorePrice, ScanLaunchersReport,
    SteamProfileData, StoreProviderInfo, StoreScanResult,
};

#[cfg(windows)]
use std::os::windows::ffi::OsStrExt;
#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use windows::core::{PCWSTR, HSTRING, w};
#[cfg(windows)]
use windows::Win32::Foundation::{CloseHandle, RECT};
#[cfg(windows)]
use windows::Win32::System::Threading::{WaitForSingleObject, INFINITE, OpenProcess, TerminateProcess, PROCESS_TERMINATE};
#[cfg(windows)]
use windows::Win32::System::Threading::{SetPriorityClass, HIGH_PRIORITY_CLASS, ABOVE_NORMAL_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowThreadProcessId, IsWindowVisible, GetWindowRect, SetForegroundWindow, ShowWindow, BringWindowToTop, SetWindowPos, AllowSetForegroundWindow, SW_RESTORE, SW_SHOW, HWND_TOPMOST, HWND_NOTOPMOST, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW};
#[cfg(windows)]
use windows::Win32::UI::Shell::{ShellExecuteExW, ShellExecuteW, SHELLEXECUTEINFOW, SEE_MASK_NOCLOSEPROCESS};
#[cfg(windows)]
use windows::Win32::System::Registry::{HKEY_CURRENT_USER, RegOpenKeyExW, RegQueryValueExW, RegCloseKey, KEY_READ, REG_SZ, REG_DWORD, REG_VALUE_TYPE};

fn url_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 3);
    for b in s.bytes() {
        match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push('+'),
            _ => {
                out.push_str(&format!("%{:02X}", b));
            }
        }
    }
    out
}

struct Db(Mutex<Connection>);

#[derive(Clone)]
#[allow(dead_code)]
struct ActiveGameSession {
    game_id: i64,
    game_name: String,
    start_instant: Instant,
    start_rfc3339: String,
    process_pids: Vec<u32>,
    process_handle: Option<usize>,
    is_steam: bool,
    steam_app_id: u32,
    working_directory: Option<String>,
}

struct RunningGames(Arc<Mutex<HashMap<i64, ActiveGameSession>>>);

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Game {
    pub id: i64,
    pub name: String,
    pub exe_path: String,
    pub working_directory: Option<String>,
    pub launch_arguments: Option<String>,
    pub cover_path: Option<String>,
    pub wallpaper_path: Option<String>,
    pub logo_path: Option<String>,
    pub favorite: bool,
    pub created_at: String,
    pub last_played: Option<String>,
    pub total_playtime: i64, // minutes
    pub total_playtime_seconds: i64,
    pub launch_count: i64,
    pub priority: String,
    pub save_source_path: Option<String>,
    pub backup_path: Option<String>,
    pub category: Option<String>,
    pub tags: Option<String>,
    pub backup_mode: Option<String>,
    pub canonical_game_id: Option<String>,
    pub store_id: Option<String>,
    pub store_game_id: Option<String>,
    pub install_status: Option<String>,
    pub price_info: Option<String>,
    pub developer: Option<String>,
    pub publisher: Option<String>,
    pub release_date: Option<String>,
    pub description: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct NewGame {
    pub name: String,
    pub exe_path: String,
    pub working_directory: Option<String>,
    pub launch_arguments: Option<String>,
    pub cover_path: Option<String>,
    pub wallpaper_path: Option<String>,
    pub logo_path: Option<String>,
    pub priority: Option<String>,
    pub save_source_path: Option<String>,
    pub backup_path: Option<String>,
    pub category: Option<String>,
    pub tags: Option<String>,
    pub backup_mode: Option<String>,
    pub canonical_game_id: Option<String>,
    pub store_id: Option<String>,
    pub store_game_id: Option<String>,
    pub install_status: Option<String>,
    pub price_info: Option<String>,
    pub developer: Option<String>,
    pub publisher: Option<String>,
    pub release_date: Option<String>,
    pub description: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct HistoryRow {
    pub id: i64,
    pub game_id: i64,
    pub game_name: String,
    pub start_time: String,
    pub end_time: String,
    pub duration: i64, // minutes
    pub duration_seconds: i64,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Profile {
    pub username: String,
    pub display_name: String,
    pub bio: String,
    pub profile_image: Option<String>,
    pub favorite_game: Option<i64>,
    pub banner_image: Option<String>,
    pub profile_theme: Option<String>,
    pub steam_id: Option<String>,
    pub steam_connected: Option<bool>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Settings {
    pub theme: String,
    pub accent_color: String,
    pub animation_settings: String,
    pub sound_settings: String,
    pub controller_settings: String,
    pub library_view: String,
    pub list_density: String,
    pub sort_mode: String,
    pub sort_direction: String,
    pub animation_intensity: String,
    pub background_blur: i64,
    pub ui_scale: i64,
    pub card_scale: i64,
    pub background_music: String,
    pub background_music_volume: i64,
    pub common_backup_path: Option<String>,
    pub backup_mode: Option<String>,
    pub default_library_store: Option<String>,
    pub enabled_stores: Option<String>,
    pub show_store_badges: Option<bool>,
    pub show_store_rows_home: Option<bool>,
    pub prefer_steam_big_picture: Option<bool>,
    pub search_provider: Option<String>,
    pub search_default_sort: Option<String>,
    pub steam_id: Option<String>,
    pub steam_connected: Option<bool>,
    pub profile_theme: Option<String>,
    pub profile_banner: Option<String>,
    pub show_profile_badges: Option<bool>,
    pub show_profile_stats: Option<bool>,
    pub custom_wallpaper_enabled: Option<bool>,
    pub custom_wallpaper_path: Option<String>,
    pub custom_store_paths: Option<String>,
    pub home_show_recent: Option<bool>,
    pub home_show_launchers: Option<bool>,
    pub home_show_games: Option<bool>,
    pub bg_pos_x: Option<i64>,
    pub bg_pos_y: Option<i64>,
    pub bg_scale: Option<i64>,
    pub bg_fade_left: Option<i64>,
    pub bg_fade_right: Option<i64>,
    pub bg_fade_top: Option<i64>,
    pub bg_fade_bottom: Option<i64>,
    pub bg_animation_style: Option<String>,
    pub bg_animation_speed: Option<String>,
    pub bg_animation_strength: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone)]
struct LaunchError {
    game_id: i64,
    message: String,
}

#[derive(Serialize, Deserialize, Clone)]
struct ActiveSessionDto {
    game_id: i64,
    game_name: String,
    start_time: String,
    duration_seconds: i64,
}

#[derive(Serialize)]
struct SaveStatus {
    source_path: Option<String>,
    backup_path: String,
    has_save_files: bool,
    backup_mode: String,
}

#[cfg(windows)]
fn get_steam_path_from_registry() -> Option<PathBuf> {
    unsafe {
        let mut hkey = Default::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!("Software\\Valve\\Steam"),
            0,
            KEY_READ,
            &mut hkey,
        ).is_ok() {
            let mut buf = [0u16; 512];
            let mut value_type = REG_VALUE_TYPE(0);
            let mut size = (buf.len() * 2) as u32;

            let res = RegQueryValueExW(
                hkey,
                w!("SteamPath"),
                None,
                Some(&mut value_type),
                Some(buf.as_mut_ptr() as *mut u8),
                Some(&mut size),
            );

            let _ = RegCloseKey(hkey);

            if res.is_ok() && value_type == REG_SZ {
                let len = (size as usize / 2).saturating_sub(1);
                let path_str = String::from_utf16_lossy(&buf[..len]);
                if !path_str.trim().is_empty() {
                    return Some(PathBuf::from(path_str.trim()));
                }
            }
        }
    }
    None
}

fn steam_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    for variable in ["PROGRAMFILES(X86)", "PROGRAMFILES"] {
        if let Ok(value) = std::env::var(variable) {
            roots.push(PathBuf::from(value).join("Steam"));
        }
    }
    #[cfg(windows)]
    if let Some(reg_path) = get_steam_path_from_registry() {
        roots.push(reg_path);
    }
    if let Ok(value) = std::env::var("STEAM_PATH") { roots.push(PathBuf::from(value)); }
    roots.sort();
    roots.dedup();
    roots
}

fn vdf_value(contents: &str, key: &str) -> Option<String> {
    contents.lines().find_map(|line| {
        let trimmed = line.trim();
        let prefix = format!("\"{}\"", key);
        if !trimmed.starts_with(&prefix) { return None; }
        let values: Vec<&str> = trimmed.split('"').collect();
        values.get(3).map(|value| value.replace("\\\\", "\\"))
    })
}

fn sanitize_folder_name(name: &str) -> String {
    let invalid_chars = ['<', '>', ':', '"', '/', '\\', '|', '?', '*', '\0'];
    let sanitized: String = name
        .chars()
        .map(|c| if invalid_chars.contains(&c) || c.is_control() { '_' } else { c })
        .collect();
    let trimmed = sanitized.trim().trim_matches('.').trim();
    if trimmed.is_empty() {
        "Unknown_Game".to_string()
    } else {
        trimmed.to_string()
    }
}

fn copy_directory(source: &Path, destination: &Path) -> std::io::Result<()> {
    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let target = destination.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_directory(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

fn save_candidates(game_name: &str, working_directory: Option<&str>) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    let clean_name = game_name.replace(":", "").replace("™", "").replace("®", "").trim().to_string();
    let no_punctuation = clean_name.chars().filter(|c| c.is_alphanumeric() || c.is_whitespace()).collect::<String>();
    
    let mut name_variants = vec![game_name.to_string(), clean_name, no_punctuation];
    name_variants.sort();
    name_variants.dedup();

    if let Some(directory) = working_directory.filter(|value| !value.trim().is_empty()) {
        let wd = PathBuf::from(directory);
        candidates.push(wd.join("saves"));
        candidates.push(wd.join("save"));
        candidates.push(wd.join("saved"));
        for variant in &name_variants {
            candidates.push(wd.join("saves").join(variant));
            candidates.push(wd.join("save").join(variant));
        }
    }

    for variable in ["USERPROFILE", "APPDATA", "LOCALAPPDATA"] {
        if let Ok(value) = std::env::var(variable) {
            let root = PathBuf::from(value);
            for variant in &name_variants {
                candidates.push(root.join("Saved Games").join(variant));
                candidates.push(root.join("My Games").join(variant));
                candidates.push(root.join("Documents").join("My Games").join(variant));
                candidates.push(root.join("Documents").join(variant));
                candidates.push(root.join(variant).join("saves"));
                candidates.push(root.join(variant).join("Saved").join("SaveGames"));
                candidates.push(root.join("AppData").join("Local").join(variant).join("Saved").join("SaveGames"));
                candidates.push(root.join("AppData").join("LocalLow").join(variant));
                candidates.push(root.join("AppData").join("Roaming").join(variant));
            }
        }
    }
    candidates
}

fn find_save_source(game_name: &str, configured: Option<&str>, working_directory: Option<&str>) -> Option<PathBuf> {
    configured.map(PathBuf::from).filter(|path| path.is_dir()).or_else(|| save_candidates(game_name, working_directory).into_iter().find(|path| path.is_dir()))
}

fn resolve_game_backup_dir(app: &AppHandle, game_name: &str, configured_backup: Option<&str>, common_backup: Option<&str>) -> PathBuf {
    let folder_name = sanitize_folder_name(game_name);
    if let Some(custom) = configured_backup.filter(|s| !s.trim().is_empty()) {
        PathBuf::from(custom)
    } else if let Some(common) = common_backup.filter(|s| !s.trim().is_empty()) {
        PathBuf::from(common).join(&folder_name)
    } else {
        app.path()
            .app_data_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join("game-backups")
            .join(&folder_name)
    }
}

fn init_db(conn: &Connection) {
    if let Err(e) = database::migrations::run_migrations(conn) {
        eprintln!("[GameFun Database Error] Migration failed: {}", e);
    }
}


fn row_to_game(row: &rusqlite::Row) -> rusqlite::Result<Game> {
    Ok(Game {
        id: row.get(0)?,
        name: row.get(1)?,
        exe_path: row.get(2)?,
        working_directory: row.get(3)?,
        launch_arguments: row.get(4)?,
        cover_path: row.get(5)?,
        wallpaper_path: row.get(6)?,
        logo_path: row.get(7)?,
        favorite: {
            let v: i64 = row.get(8)?;
            v != 0
        },
        created_at: row.get(9)?,
        last_played: row.get(10)?,
        total_playtime: row.get(11)?,
        launch_count: row.get(12)?,
        total_playtime_seconds: row.get(13).unwrap_or(0),
        priority: row.get(14).unwrap_or_else(|_| "normal".into()),
        save_source_path: row.get(15).unwrap_or(None),
        backup_path: row.get(16).unwrap_or(None),
        category: row.get(17).unwrap_or(None),
        tags: row.get(18).unwrap_or(None),
        backup_mode: row.get(19).unwrap_or(None),
        canonical_game_id: row.get(20).unwrap_or(None),
        store_id: row.get(21).unwrap_or(Some("custom".into())),
        store_game_id: row.get(22).unwrap_or(None),
        install_status: row.get(23).unwrap_or(Some("installed".into())),
        price_info: row.get(24).unwrap_or(None),
        developer: row.get(25).unwrap_or(None),
        publisher: row.get(26).unwrap_or(None),
        release_date: row.get(27).unwrap_or(None),
        description: row.get(28).unwrap_or(None),
    })
}

const GAME_SELECT_COLS: &str = "id,name,exe_path,working_directory,launch_arguments,cover_path,wallpaper_path,logo_path,favorite,created_at,last_played,total_playtime,launch_count,total_playtime_seconds,priority,save_source_path,backup_path,category,tags,backup_mode,canonical_game_id,store_id,store_game_id,install_status,price_info,developer,publisher,release_date,description";

#[tauri::command]
fn get_games(db: State<Db>) -> Result<Vec<Game>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(&format!("SELECT {} FROM games ORDER BY id DESC", GAME_SELECT_COLS))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], row_to_game)
        .map_err(|e| e.to_string())?;
    let mut out = vec![];
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
fn add_game(db: State<Db>, game: NewGame) -> Result<Game, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let now = chrono::Local::now().to_rfc3339();
    let canonical = game.canonical_game_id.unwrap_or_else(|| to_canonical_game_id(&game.name));
    let store = game.store_id.unwrap_or_else(|| "custom".into());
    let status = game.install_status.unwrap_or_else(|| "installed".into());

    conn.execute(
        "INSERT INTO games (name, exe_path, working_directory, launch_arguments, cover_path, wallpaper_path, logo_path, favorite, created_at, last_played, total_playtime, total_playtime_seconds, launch_count, priority, save_source_path, backup_path, category, tags, backup_mode, canonical_game_id, store_id, store_game_id, install_status, price_info, developer, publisher, release_date, description)
         VALUES (?1,?2,?3,?4,?5,?6,?7,0,?8,NULL,0,0,0,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23)",
        rusqlite::params![
            game.name, game.exe_path, game.working_directory, game.launch_arguments,
            game.cover_path, game.wallpaper_path, game.logo_path, now,
            game.priority.as_deref().unwrap_or("normal"), game.save_source_path, game.backup_path,
            game.category.as_deref().unwrap_or("Uncategorized"), game.tags.as_deref().unwrap_or(""),
            game.backup_mode.as_deref().unwrap_or("default"), canonical, store,
            game.store_game_id.as_deref().unwrap_or(""), status, game.price_info.as_deref().unwrap_or(""),
            game.developer.as_deref().unwrap_or(""), game.publisher.as_deref().unwrap_or(""),
            game.release_date.as_deref().unwrap_or(""), game.description.as_deref().unwrap_or("")
        ],
    ).map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    let mut stmt = conn
        .prepare(&format!("SELECT {} FROM games WHERE id=?1", GAME_SELECT_COLS))
        .map_err(|e| e.to_string())?;
    stmt.query_row([id], row_to_game).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_game(db: State<Db>, game: Game) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let canonical = game.canonical_game_id.unwrap_or_else(|| to_canonical_game_id(&game.name));
    conn.execute(
        "UPDATE games SET name=?1, exe_path=?2, working_directory=?3, launch_arguments=?4, cover_path=?5, wallpaper_path=?6, logo_path=?7, favorite=?8, priority=?9, save_source_path=?10, backup_path=?11, category=?12, tags=?13, backup_mode=?14, canonical_game_id=?15, store_id=?16, store_game_id=?17, install_status=?18, price_info=?19, developer=?20, publisher=?21, release_date=?22, description=?23 WHERE id=?24",
        rusqlite::params![
            game.name, game.exe_path, game.working_directory, game.launch_arguments,
            game.cover_path, game.wallpaper_path, game.logo_path, game.favorite as i64, game.priority,
            game.save_source_path, game.backup_path, game.category.as_deref().unwrap_or("Uncategorized"),
            game.tags.as_deref().unwrap_or(""), game.backup_mode.as_deref().unwrap_or("default"),
            canonical, game.store_id.as_deref().unwrap_or("custom"), game.store_game_id.as_deref().unwrap_or(""),
            game.install_status.as_deref().unwrap_or("installed"), game.price_info.as_deref().unwrap_or(""),
            game.developer.as_deref().unwrap_or(""), game.publisher.as_deref().unwrap_or(""),
            game.release_date.as_deref().unwrap_or(""), game.description.as_deref().unwrap_or(""), game.id
        ],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn delete_game(db: State<Db>, id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM games WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn toggle_favorite(db: State<Db>, id: i64) -> Result<bool, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE games SET favorite = 1 - favorite WHERE id=?1",
        [id],
    )
    .map_err(|e| e.to_string())?;
    let fav: i64 = conn
        .query_row("SELECT favorite FROM games WHERE id=?1", [id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    Ok(fav != 0)
}

#[tauri::command]
fn get_active_sessions(running_games: State<RunningGames>) -> Result<Vec<ActiveSessionDto>, String> {
    let map = running_games.0.lock().map_err(|e| e.to_string())?;
    let mut list = Vec::new();
    for (_id, sess) in map.iter() {
        list.push(ActiveSessionDto {
            game_id: sess.game_id,
            game_name: sess.game_name.clone(),
            start_time: sess.start_rfc3339.clone(),
            duration_seconds: sess.start_instant.elapsed().as_secs() as i64,
        });
    }
    Ok(list)
}

#[tauri::command]
fn clear_history(db: State<Db>) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM history", []).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn delete_history_item(db: State<Db>, id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM history WHERE id=?1", [id]).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn get_history(db: State<Db>) -> Result<Vec<HistoryRow>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT h.id, h.game_id, g.name, h.start_time, h.end_time, h.duration, COALESCE(h.duration_seconds, h.duration * 60)
             FROM history h JOIN games g ON g.id = h.game_id
             ORDER BY h.id DESC LIMIT 5000",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let duration: i64 = row.get(5)?;
            let duration_seconds: i64 = row.get(6).unwrap_or(duration * 60);
            Ok(HistoryRow {
                id: row.get(0)?,
                game_id: row.get(1)?,
                game_name: row.get(2)?,
                start_time: row.get(3)?,
                end_time: row.get(4)?,
                duration,
                duration_seconds,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = vec![];
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
fn get_profile(db: State<Db>) -> Result<Profile, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT username, display_name, bio, profile_image, favorite_game, banner_image, profile_theme, steam_id, steam_connected FROM profile WHERE id=1",
        [],
        |row| {
            Ok(Profile {
                username: row.get(0)?,
                display_name: row.get(1)?,
                bio: row.get(2)?,
                profile_image: row.get(3)?,
                favorite_game: row.get(4)?,
                banner_image: row.get(5).unwrap_or(None),
                profile_theme: row.get(6).unwrap_or(Some("default".into())),
                steam_id: row.get(7).unwrap_or(None),
                steam_connected: {
                    let v: Option<i64> = row.get(8).unwrap_or(Some(0));
                    Some(v.unwrap_or(0) != 0)
                },
            })
        },
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_profile(db: State<Db>, profile: Profile) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE profile SET username=?1, display_name=?2, bio=?3, profile_image=?4, favorite_game=?5, banner_image=?6, profile_theme=?7, steam_id=?8, steam_connected=?9 WHERE id=1",
        rusqlite::params![
            profile.username, profile.display_name, profile.bio, profile.profile_image,
            profile.favorite_game, profile.banner_image, profile.profile_theme.as_deref().unwrap_or("default"),
            profile.steam_id, profile.steam_connected.unwrap_or(false) as i64
        ],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn get_settings(db: State<Db>) -> Result<Settings, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT theme, accent_color, animation_settings, sound_settings, controller_settings,
                library_view, list_density, sort_mode, sort_direction, animation_intensity,
                background_blur, ui_scale, card_scale, background_music, background_music_volume,
                common_backup_path, backup_mode, default_library_store, enabled_stores,
                show_store_badges, show_store_rows_home, prefer_steam_big_picture,
                search_provider, search_default_sort, steam_id, steam_connected,
                profile_theme, profile_banner, show_profile_badges, show_profile_stats,
                custom_wallpaper_enabled, custom_wallpaper_path, custom_store_paths,
                home_show_recent, home_show_launchers, home_show_games,
                bg_pos_x, bg_pos_y, bg_scale, bg_fade_left, bg_fade_right,
                bg_fade_top, bg_fade_bottom, bg_animation_style, bg_animation_speed,
                bg_animation_strength
         FROM settings WHERE id=1",
        [],
        |row| {
            Ok(Settings {
                theme: row.get(0)?,
                accent_color: row.get(1)?,
                animation_settings: row.get(2)?,
                sound_settings: row.get(3)?,
                controller_settings: row.get(4)?,
                library_view: row.get(5).unwrap_or_else(|_| "grid".into()),
                list_density: row.get(6).unwrap_or_else(|_| "comfortable".into()),
                sort_mode: row.get(7).unwrap_or_else(|_| "date_added".into()),
                sort_direction: row.get(8).unwrap_or_else(|_| "descending".into()),
                animation_intensity: row.get(9).unwrap_or_else(|_| "normal".into()),
                background_blur: row.get(10).unwrap_or(1),
                ui_scale: row.get(11).unwrap_or(100),
                card_scale: row.get(12).unwrap_or(100),
                background_music: row.get(13).unwrap_or_else(|_| "".into()),
                background_music_volume: row.get(14).unwrap_or(45),
                common_backup_path: row.get(15).unwrap_or(None),
                backup_mode: row.get(16).unwrap_or_else(|_| Some("override".into())),
                default_library_store: row.get(17).unwrap_or(Some("all".into())),
                enabled_stores: row.get(18).unwrap_or(Some("steam,epic,gog,ea,ubisoft,battlenet,rockstar,xbox".into())),
                show_store_badges: row.get::<_, Option<i64>>(19).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                show_store_rows_home: row.get::<_, Option<i64>>(20).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                prefer_steam_big_picture: row.get::<_, Option<i64>>(21).map(|v| v.map(|x| x != 0)).unwrap_or(Some(false)),
                search_provider: row.get(22).unwrap_or(Some("all".into())),
                search_default_sort: row.get(23).unwrap_or(Some("relevance".into())),
                steam_id: row.get(24).unwrap_or(None),
                steam_connected: row.get::<_, Option<i64>>(25).map(|v| v.map(|x| x != 0)).unwrap_or(Some(false)),
                profile_theme: row.get(26).unwrap_or(Some("default".into())),
                profile_banner: row.get(27).unwrap_or(None),
                show_profile_badges: row.get::<_, Option<i64>>(28).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                show_profile_stats: row.get::<_, Option<i64>>(29).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                custom_wallpaper_enabled: row.get::<_, Option<i64>>(30).map(|v| v.map(|x| x != 0)).unwrap_or(Some(false)),
                custom_wallpaper_path: row.get(31).unwrap_or(None),
                custom_store_paths: row.get(32).unwrap_or(None),
                home_show_recent: row.get::<_, Option<i64>>(33).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                home_show_launchers: row.get::<_, Option<i64>>(34).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                home_show_games: row.get::<_, Option<i64>>(35).map(|v| v.map(|x| x != 0)).unwrap_or(Some(true)),
                bg_pos_x: row.get(36).unwrap_or(Some(0)),
                bg_pos_y: row.get(37).unwrap_or(Some(0)),
                bg_scale: row.get(38).unwrap_or(Some(100)),
                bg_fade_left: row.get(39).unwrap_or(Some(70)),
                bg_fade_right: row.get(40).unwrap_or(Some(20)),
                bg_fade_top: row.get(41).unwrap_or(Some(15)),
                bg_fade_bottom: row.get(42).unwrap_or(Some(50)),
                bg_animation_style: row.get(43).unwrap_or(Some("drift".into())),
                bg_animation_speed: row.get(44).unwrap_or(Some("normal".into())),
                bg_animation_strength: row.get(45).unwrap_or(Some(5)),
            })
        },
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_settings(db: State<Db>, settings: Settings) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE settings SET theme=?1, accent_color=?2, animation_settings=?3, sound_settings=?4, controller_settings=?5,
                library_view=?6, list_density=?7, sort_mode=?8, sort_direction=?9, animation_intensity=?10,
                background_blur=?11, ui_scale=?12, card_scale=?13, background_music=?14, background_music_volume=?15,
                common_backup_path=?16, backup_mode=?17, default_library_store=?18, enabled_stores=?19,
                show_store_badges=?20, show_store_rows_home=?21, prefer_steam_big_picture=?22,
                search_provider=?23, search_default_sort=?24, steam_id=?25, steam_connected=?26,
                profile_theme=?27, profile_banner=?28, show_profile_badges=?29, show_profile_stats=?30,
                custom_wallpaper_enabled=?31, custom_wallpaper_path=?32, custom_store_paths=?33,
                home_show_recent=?34, home_show_launchers=?35, home_show_games=?36,
                bg_pos_x=?37, bg_pos_y=?38, bg_scale=?39, bg_fade_left=?40, bg_fade_right=?41,
                bg_fade_top=?42, bg_fade_bottom=?43, bg_animation_style=?44, bg_animation_speed=?45,
                bg_animation_strength=?46
         WHERE id=1",
        rusqlite::params![
            settings.theme, settings.accent_color, settings.animation_settings, settings.sound_settings,
            settings.controller_settings, settings.library_view, settings.list_density, settings.sort_mode,
            settings.sort_direction, settings.animation_intensity, settings.background_blur, settings.ui_scale,
            settings.card_scale, settings.background_music, settings.background_music_volume, settings.common_backup_path,
            settings.backup_mode.as_deref().unwrap_or("override"),
            settings.default_library_store.as_deref().unwrap_or("all"),
            settings.enabled_stores.as_deref().unwrap_or("steam,epic,gog,ea,ubisoft,battlenet,rockstar,xbox"),
            settings.show_store_badges.unwrap_or(true) as i64,
            settings.show_store_rows_home.unwrap_or(true) as i64,
            settings.prefer_steam_big_picture.unwrap_or(false) as i64,
            settings.search_provider.as_deref().unwrap_or("all"),
            settings.search_default_sort.as_deref().unwrap_or("relevance"),
            settings.steam_id,
            settings.steam_connected.unwrap_or(false) as i64,
            settings.profile_theme.as_deref().unwrap_or("default"),
            settings.profile_banner,
            settings.show_profile_badges.unwrap_or(true) as i64,
            settings.show_profile_stats.unwrap_or(true) as i64,
            settings.custom_wallpaper_enabled.unwrap_or(false) as i64,
            settings.custom_wallpaper_path,
            settings.custom_store_paths,
            settings.home_show_recent.unwrap_or(true) as i64,
            settings.home_show_launchers.unwrap_or(true) as i64,
            settings.home_show_games.unwrap_or(true) as i64,
            settings.bg_pos_x.unwrap_or(0),
            settings.bg_pos_y.unwrap_or(0),
            settings.bg_scale.unwrap_or(100),
            settings.bg_fade_left.unwrap_or(70),
            settings.bg_fade_right.unwrap_or(20),
            settings.bg_fade_top.unwrap_or(15),
            settings.bg_fade_bottom.unwrap_or(50),
            settings.bg_animation_style.as_deref().unwrap_or("drift"),
            settings.bg_animation_speed.as_deref().unwrap_or("normal"),
            settings.bg_animation_strength.unwrap_or(5)
        ],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn detect_launchers(db: State<Db>) -> Result<Vec<StoreProviderInfo>, String> {
    let mut providers = detect_all_store_providers();
    if let Ok(conn) = db.0.lock() {
        if let Ok(custom_json) = conn.query_row("SELECT custom_store_paths FROM settings WHERE id=1", [], |r| r.get::<_, Option<String>>(0)) {
            if let Some(json_str) = custom_json {
                if let Ok(map) = serde_json::from_str::<std::collections::HashMap<String, String>>(&json_str) {
                    for (store_id, custom_path) in map {
                        if let Some(p) = providers.iter_mut().find(|pr| pr.id.eq_ignore_ascii_case(&store_id)) {
                            if !custom_path.trim().is_empty() && Path::new(&custom_path).exists() {
                                p.executable_path = Some(custom_path);
                                p.installed = true;
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(providers)
}

#[tauri::command]
fn launch_store(db: State<Db>, store_id: String) -> Result<(), String> {
    if let Ok(conn) = db.0.lock() {
        if let Ok(custom_json) = conn.query_row("SELECT custom_store_paths FROM settings WHERE id=1", [], |r| r.get::<_, Option<String>>(0)) {
            if let Some(json_str) = custom_json {
                if let Ok(map) = serde_json::from_str::<std::collections::HashMap<String, String>>(&json_str) {
                    if let Some(custom_path) = map.get(&store_id) {
                        if !custom_path.trim().is_empty() && Path::new(custom_path).exists() {
                            let mut cmd = Command::new(custom_path);
                            #[cfg(windows)]
                            {
                                use std::os::windows::process::CommandExt;
                                cmd.creation_flags(0x08000000);
                            }
                            cmd.spawn().map_err(|e| e.to_string())?;
                            return Ok(());
                        }
                    }
                }
            }
        }
    }
    launch_store_by_id(&store_id, false)
}

#[tauri::command]
fn launch_store_big_picture(db: State<Db>, store_id: String) -> Result<(), String> {
    if let Ok(conn) = db.0.lock() {
        if let Ok(custom_json) = conn.query_row("SELECT custom_store_paths FROM settings WHERE id=1", [], |r| r.get::<_, Option<String>>(0)) {
            if let Some(json_str) = custom_json {
                if let Ok(map) = serde_json::from_str::<std::collections::HashMap<String, String>>(&json_str) {
                    if let Some(custom_path) = map.get(&store_id) {
                        if !custom_path.trim().is_empty() && Path::new(custom_path).exists() {
                            let mut cmd = Command::new(custom_path);
                            if store_id == "steam" {
                                cmd.arg("-bigpicture");
                            }
                            #[cfg(windows)]
                            {
                                use std::os::windows::process::CommandExt;
                                cmd.creation_flags(0x08000000);
                            }
                            cmd.spawn().map_err(|e| e.to_string())?;
                            return Ok(());
                        }
                    }
                }
            }
        }
    }
    launch_store_by_id(&store_id, true)
}

#[tauri::command]
fn check_internet_connectivity() -> bool {
    let endpoints = [
        "https://1.1.1.1",
        "https://8.8.8.8",
        "https://www.google.com/generate_204",
        "https://store.steampowered.com",
    ];
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(2200))
        .build() {
            Ok(c) => c,
            Err(_) => return false,
        };

    for ep in &endpoints {
        if client.head(*ep).send().is_ok() || client.get(*ep).send().is_ok() {
            return true;
        }
    }
    false
}

fn steam_library_paths(root: &Path) -> Vec<PathBuf> {
    let mut paths = vec![root.to_path_buf()];
    let file = root.join("steamapps/libraryfolders.vdf");
    if let Ok(contents) = fs::read_to_string(file) {
        for line in contents.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("\"path\"") {
                if let Some(path) = vdf_value(trimmed, "path") { paths.push(PathBuf::from(path)); }
            }
        }
    }
    paths.sort();
    paths.dedup();
    paths
}

fn cache_steam_artwork(app: &AppHandle, app_id: &str) -> Option<String> {
    let directory = app.path().app_data_dir().ok()?.join("steam-wallpapers");
    fs::create_dir_all(&directory).ok()?;
    let target = directory.join(format!("{}.jpg", app_id));
    if !target.exists() {
        let url = format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_hero.jpg", app_id);
        let response = reqwest::blocking::get(url).ok()?.error_for_status().ok()?;
        fs::write(&target, response.bytes().ok()?).ok()?;
    }
    Some(target.to_string_lossy().into_owned())
}

fn cache_steam_cover(app: &AppHandle, app_id: &str) -> Option<String> {
    let directory = app.path().app_data_dir().ok()?.join("steam-covers");
    fs::create_dir_all(&directory).ok()?;
    let target = directory.join(format!("{}.jpg", app_id));
    if !target.exists() {
        let url = format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_600x900_2x.jpg", app_id);
        if let Ok(response) = reqwest::blocking::get(&url) {
            if response.status().is_success() {
                if let Ok(bytes) = response.bytes() {
                    let _ = fs::write(&target, bytes);
                    return Some(target.to_string_lossy().into_owned());
                }
            }
        }
        let fallback_url = format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/header.jpg", app_id);
        if let Ok(response) = reqwest::blocking::get(&fallback_url) {
            if response.status().is_success() {
                if let Ok(bytes) = response.bytes() {
                    let _ = fs::write(&target, bytes);
                    return Some(target.to_string_lossy().into_owned());
                }
            }
        }
    } else {
        return Some(target.to_string_lossy().into_owned());
    }
    None
}

#[tauri::command]
fn scan_steam_library(app: AppHandle, db: State<Db>) -> Result<usize, String> {
    let mut imported = 0;
    for root in steam_roots() {
        for library in steam_library_paths(&root) {
            let manifests = library.join("steamapps");
            let entries = match fs::read_dir(&manifests) { Ok(entries) => entries, Err(_) => continue };
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|value| value.to_str()) != Some("acf") { continue; }
                let contents = match fs::read_to_string(&path) { Ok(value) => value, Err(_) => continue };
                let app_id = match vdf_value(&contents, "appid") { Some(value) => value, None => continue };
                let name = match vdf_value(&contents, "name") { Some(value) => value, None => continue };
                let install_dir = match vdf_value(&contents, "installdir") { Some(value) => value, None => continue };
                let steam_uri = format!("steam://run/{}", app_id);
                let working_directory = library.join("steamapps/common").join(install_dir);
                let wallpaper = cache_steam_artwork(&app, &app_id);
                let cover = cache_steam_cover(&app, &app_id);
                let canonical = to_canonical_game_id(&name);

                let conn = db.0.lock().map_err(|e| e.to_string())?;
                let exists: bool = conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM games WHERE exe_path=?1 OR (canonical_game_id=?2 AND store_id='steam'))",
                    rusqlite::params![&steam_uri, &canonical],
                    |row| row.get(0),
                ).map_err(|e| e.to_string())?;

                if exists {
                    // Update install status if needed
                    let _ = conn.execute(
                        "UPDATE games SET install_status='installed', working_directory=COALESCE(NULLIF(working_directory, ''), ?1) WHERE exe_path=?2",
                        rusqlite::params![working_directory.to_string_lossy(), steam_uri],
                    );
                    continue;
                }

                conn.execute(
                    "INSERT INTO games (name, exe_path, working_directory, cover_path, wallpaper_path, favorite, created_at, total_playtime, total_playtime_seconds, launch_count, canonical_game_id, store_id, store_game_id, install_status, category)
                     VALUES (?1,?2,?3,?4,?5,0,?6,0,0,0,?7,'steam',?8,'installed','Steam')",
                    rusqlite::params![
                        name, steam_uri, working_directory.to_string_lossy(), cover, wallpaper,
                        chrono::Local::now().to_rfc3339(), canonical, app_id
                    ],
                ).map_err(|e| e.to_string())?;
                imported += 1;
            }
        }
    }
    Ok(imported)
}

#[derive(Deserialize)]
struct EpicManifest {
    #[serde(rename = "DisplayName")]
    display_name: Option<String>,
    #[serde(rename = "InstallLocation")]
    install_location: Option<String>,
    #[serde(rename = "LaunchExecutable")]
    launch_executable: Option<String>,
    #[serde(rename = "AppName")]
    app_name: Option<String>,
}

fn scan_epic_games(conn: &Connection) -> usize {
    let mut count = 0;
    let manifests_dir = PathBuf::from("C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests");
    if let Ok(entries) = fs::read_dir(manifests_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) == Some("item") {
                if let Ok(contents) = fs::read_to_string(&path) {
                    if let Ok(manifest) = serde_json::from_str::<EpicManifest>(&contents) {
                        if let (Some(name), Some(install_loc), Some(exe)) = (manifest.display_name, manifest.install_location, manifest.launch_executable) {
                            let full_exe = PathBuf::from(&install_loc).join(&exe);
                            if full_exe.exists() {
                                let exe_str = full_exe.to_string_lossy().to_string();
                                let canonical = to_canonical_game_id(&name);
                                let app_name_str = manifest.app_name.unwrap_or_default();
                                let exists: bool = conn.query_row(
                                    "SELECT EXISTS(SELECT 1 FROM games WHERE exe_path=?1 OR (canonical_game_id=?2 AND store_id='epic'))",
                                    rusqlite::params![&exe_str, &canonical],
                                    |r| r.get(0),
                                ).unwrap_or(false);

                                if !exists {
                                    let now = chrono::Local::now().to_rfc3339();
                                    let _ = conn.execute(
                                        "INSERT INTO games (name, exe_path, working_directory, category, created_at, canonical_game_id, store_id, store_game_id, install_status)
                                         VALUES (?1, ?2, ?3, 'Epic Games', ?4, ?5, 'epic', ?6, 'installed')",
                                        rusqlite::params![name, exe_str, install_loc, now, canonical, app_name_str],
                                    );
                                    count += 1;
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    count
}

#[tauri::command]
fn scan_all_launchers(app: AppHandle, db: State<Db>) -> Result<usize, String> {
    let mut total = 0;
    if let Ok(steam_count) = scan_steam_library(app, db.clone()) {
        total += steam_count;
    }
    if let Ok(conn) = db.0.lock() {
        total += scan_epic_games(&conn);
    }
    Ok(total)
}

#[tauri::command]
fn scan_all_launchers_detailed(app: AppHandle, db: State<Db>) -> Result<ScanLaunchersReport, String> {
    let providers = detect_all_store_providers();
    let mut store_results = Vec::new();
    let mut total_launchers = 0;
    let mut total_found = 0;
    let mut total_new = 0;

    // 1. Steam
    let steam_info = providers.iter().find(|p| p.id == "steam");
    let steam_detected = steam_info.map(|p| p.installed).unwrap_or(false);
    if steam_detected {
        total_launchers += 1;
        let new_steam = scan_steam_library(app, db.clone()).unwrap_or(0);
        let total_steam_in_db: usize = {
            let conn = db.0.lock().map_err(|e| e.to_string())?;
            conn.query_row("SELECT COUNT(*) FROM games WHERE store_id='steam'", [], |r| r.get(0)).unwrap_or(0)
        };
        total_found += total_steam_in_db;
        total_new += new_steam;
        store_results.push(StoreScanResult {
            store_id: "steam".to_string(),
            store_name: "Steam".to_string(),
            detected: true,
            games_count: total_steam_in_db,
            new_games_count: new_steam,
        });
    } else {
        store_results.push(StoreScanResult {
            store_id: "steam".to_string(),
            store_name: "Steam".to_string(),
            detected: false,
            games_count: 0,
            new_games_count: 0,
        });
    }

    // 2. Epic Games
    let epic_info = providers.iter().find(|p| p.id == "epic");
    let epic_detected = epic_info.map(|p| p.installed).unwrap_or(false);
    if epic_detected {
        total_launchers += 1;
        let new_epic = if let Ok(conn) = db.0.lock() {
            scan_epic_games(&conn)
        } else {
            0
        };
        let total_epic_in_db: usize = {
            let conn = db.0.lock().map_err(|e| e.to_string())?;
            conn.query_row("SELECT COUNT(*) FROM games WHERE store_id='epic'", [], |r| r.get(0)).unwrap_or(0)
        };
        total_found += total_epic_in_db;
        total_new += new_epic;
        store_results.push(StoreScanResult {
            store_id: "epic".to_string(),
            store_name: "Epic Games".to_string(),
            detected: true,
            games_count: total_epic_in_db,
            new_games_count: new_epic,
        });
    } else {
        store_results.push(StoreScanResult {
            store_id: "epic".to_string(),
            store_name: "Epic Games".to_string(),
            detected: false,
            games_count: 0,
            new_games_count: 0,
        });
    }

    // Other providers detection
    for prov in &providers {
        if prov.id != "steam" && prov.id != "epic" {
            if prov.installed {
                total_launchers += 1;
            }
            store_results.push(StoreScanResult {
                store_id: prov.id.clone(),
                store_name: prov.display_name.clone(),
                detected: prov.installed,
                games_count: 0,
                new_games_count: 0,
            });
        }
    }

    Ok(ScanLaunchersReport {
        total_launchers_detected: total_launchers,
        total_games_found: total_found,
        total_new_games: total_new,
        store_results,
    })
}

#[derive(Deserialize)]
#[allow(dead_code)]
struct SteamSearchItem {
    id: u32,
    name: String,
    #[serde(default)]
    tiny_image: String,
    #[serde(default)]
    price: Option<SteamSearchItemPrice>,
}

#[derive(Deserialize)]
#[allow(dead_code)]
struct SteamSearchItemPrice {
    #[serde(default)]
    currency: String,
    #[serde(default)]
    initial: Option<u32>,
    #[serde(default, rename = "final", alias = "final_price")]
    final_price: Option<u32>,
    #[serde(default, alias = "discount_percent")]
    discount_percent: Option<i32>,
}

#[derive(Deserialize)]
struct SteamSearchResponse {
    #[serde(default)]
    items: Vec<SteamSearchItem>,
}

fn search_steam_items(q: &str) -> Vec<OnlineSearchResultItem> {
    let mut items = Vec::new();
    let url = format!(
        "https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US",
        url_encode(q)
    );
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(2600))
        .build() {
            Ok(c) => c,
            Err(_) => return items,
        };

    if let Ok(resp) = client.get(&url).send() {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes() {
                if let Ok(parsed) = serde_json::from_slice::<SteamSearchResponse>(&bytes) {
                    for it in parsed.items {
                        let canonical = to_canonical_game_id(&it.name);
                        let app_id = it.id;
                        let cover = format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_600x900_2x.jpg", app_id);
                        let header = format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/header.jpg", app_id);
                        let bg = format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_hero.jpg", app_id);

                        let name_lower = it.name.to_lowercase();
                        let is_dlc = name_lower.contains(" dlc")
                            || name_lower.contains("soundtrack")
                            || name_lower.contains("season pass")
                            || name_lower.contains("bundle")
                            || name_lower.contains("expansion")
                            || name_lower.contains("pack")
                            || name_lower.contains("upgrade")
                            || name_lower.contains("artbook")
                            || name_lower.contains("pass");

                        let price = it.price.map(|p| {
                            let disc = p.discount_percent.unwrap_or(0);
                            let final_cents = p.final_price.unwrap_or(0);
                            let init_cents = p.initial.unwrap_or(final_cents);
                            let final_val = final_cents as f64 / 100.0;
                            let init_val = init_cents as f64 / 100.0;
                            let is_free = final_cents == 0 && init_cents == 0;
                            let formatted_price = if is_free {
                                "Free to Play".to_string()
                            } else {
                                format!("${:.2}", final_val)
                            };
                            let initial_price = if disc > 0 && init_val > final_val {
                                Some(format!("${:.2}", init_val))
                            } else {
                                None
                            };

                            OnlineStorePrice {
                                store_id: "steam".to_string(),
                                store_name: "Steam".to_string(),
                                formatted_price,
                                initial_price,
                                discount_percent: disc,
                                is_free,
                                store_url: format!("https://store.steampowered.com/app/{}", app_id),
                                direct_link: Some(format!("steam://store/{}", app_id)),
                            }
                        });

                        items.push(OnlineSearchResultItem {
                            id: app_id,
                            store_game_id: app_id.to_string(),
                            name: it.name,
                            canonical_game_id: canonical,
                            store_id: "steam".to_string(),
                            store_name: "Steam".to_string(),
                            cover_image: cover,
                            header_image: header,
                            background_image: Some(bg),
                            release_year: None,
                            price,
                            is_installed: false,
                            is_in_library: false,
                            local_game_id: None,
                            is_dlc,
                        });
                    }
                }
            }
        }
    }
    items
}

fn search_gog_items(q: &str) -> Vec<OnlineSearchResultItem> {
    let mut items = Vec::new();
    let url = format!(
        "https://catalog.gog.com/v1/catalog?query=like:{}&limit=15&order=desc:score",
        url_encode(q)
    );
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(2600))
        .build() {
            Ok(c) => c,
            Err(_) => return items,
        };

    if let Ok(resp) = client.get(&url).send() {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes() {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                    if let Some(products) = val.get("products").and_then(|v| v.as_array()) {
                        for p in products {
                            let id_str = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
                            let num_id = id_str.parse::<u32>().unwrap_or_else(|_| {
                                let mut hash: u32 = 0;
                                for b in id_str.bytes() {
                                    hash = hash.wrapping_mul(31).wrapping_add(b as u32);
                                }
                                hash
                            });
                            let name = p.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            if name.is_empty() {
                                continue;
                            }
                            let canonical = to_canonical_game_id(&name);
                            let cover = p.get("coverVertical").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            let header = p.get("coverHorizontal").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            let ptype = p.get("productType").and_then(|v| v.as_str()).unwrap_or("GAME");
                            let is_dlc = ptype.eq_ignore_ascii_case("DLC") || ptype.eq_ignore_ascii_case("PACK");

                            let price = if let Some(price_obj) = p.get("price") {
                                let final_amt = price_obj.get("finalMoney").and_then(|v| v.get("amount")).and_then(|v| v.as_str()).unwrap_or("0.00");
                                let base_amt = price_obj.get("baseMoney").and_then(|v| v.get("amount")).and_then(|v| v.as_str()).unwrap_or(final_amt);
                                let disc = price_obj.get("discount").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                                let is_free = final_amt == "0.00" || final_amt == "0";
                                let formatted_price = if is_free {
                                    "Free to Play".to_string()
                                } else {
                                    format!("${}", final_amt)
                                };
                                let initial_price = if disc > 0 {
                                    Some(format!("${}", base_amt))
                                } else {
                                    None
                                };
                                Some(OnlineStorePrice {
                                    store_id: "gog".to_string(),
                                    store_name: "GOG Galaxy".to_string(),
                                    formatted_price,
                                    initial_price,
                                    discount_percent: disc,
                                    is_free,
                                    store_url: format!("https://www.gog.com/game/{}", canonical),
                                    direct_link: Some(format!("goggalaxy://openStorePage/{}", id_str)),
                                })
                            } else {
                                None
                            };

                            items.push(OnlineSearchResultItem {
                                id: num_id,
                                store_game_id: id_str.to_string(),
                                name,
                                canonical_game_id: canonical,
                                store_id: "gog".to_string(),
                                store_name: "GOG Galaxy".to_string(),
                                cover_image: cover.clone(),
                                header_image: header.clone(),
                                background_image: Some(if !header.is_empty() { header } else { cover }),
                                release_year: None,
                                price,
                                is_installed: false,
                                is_in_library: false,
                                local_game_id: None,
                                is_dlc,
                            });
                        }
                    }
                }
            }
        }
    }
    items
}

fn search_xbox_items(q: &str) -> Vec<OnlineSearchResultItem> {
    let mut items = Vec::new();
    let url = format!(
        "https://storeedgefd.dsx.mp.microsoft.com/v9.0/pages/searchResults?market=US&locale=en-US&query={}&deviceFamily=Windows.Desktop",
        url_encode(q)
    );
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(2800))
        .build() {
            Ok(c) => c,
            Err(_) => return items,
        };

    if let Ok(resp) = client.get(&url).header("Accept", "application/json").send() {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes() {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                    fn extract_products(v: &serde_json::Value, list: &mut Vec<serde_json::Value>) {
                        if let Some(obj) = v.as_object() {
                            if obj.contains_key("ProductId") || obj.contains_key("productId") {
                                list.push(v.clone());
                            } else {
                                for val in obj.values() {
                                    extract_products(val, list);
                                }
                            }
                        } else if let Some(arr) = v.as_array() {
                            for item in arr {
                                extract_products(item, list);
                            }
                        }
                    }

                    let mut raw_products = Vec::new();
                    extract_products(&val, &mut raw_products);

                    let mut seen_ids = std::collections::HashSet::new();

                    for p in raw_products {
                        let product_id = p.get("ProductId").or_else(|| p.get("productId")).and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if product_id.is_empty() || seen_ids.contains(&product_id) {
                            continue;
                        }
                        seen_ids.insert(product_id.clone());

                        let title = p.get("Title").or_else(|| p.get("title")).and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if title.is_empty() {
                            continue;
                        }

                        let canonical = to_canonical_game_id(&title);

                        let mut cover_image = String::new();
                        if let Some(imgs) = p.get("Images").or_else(|| p.get("images")).and_then(|v| v.as_array()) {
                            if let Some(first) = imgs.first() {
                                if let Some(u) = first.get("Url").or_else(|| first.get("url")).and_then(|v| v.as_str()) {
                                    cover_image = if u.starts_with("//") { format!("https:{}", u) } else { u.to_string() };
                                }
                            }
                        }

                        let num_id = {
                            let mut hash: u32 = 0;
                            for b in product_id.bytes() {
                                hash = hash.wrapping_mul(31).wrapping_add(b as u32);
                            }
                            hash
                        };

                        let display_price = p.get("DisplayPrice").or_else(|| p.get("displayPrice")).and_then(|v| v.as_str()).unwrap_or("");
                        let strikethrough_price = p.get("StrikethroughPrice").or_else(|| p.get("strikethroughPrice")).and_then(|v| v.as_str());
                        let pass_name = p.get("PlaintextPassName").or_else(|| p.get("plaintextPassName")).and_then(|v| v.as_str());

                        let formatted_price = if !display_price.is_empty() {
                            display_price.to_string()
                        } else if pass_name.is_some() {
                            "Game Pass".to_string()
                        } else {
                            "Check Store".to_string()
                        };

                        let initial_price = strikethrough_price.map(|s| s.to_string());
                        let is_free = formatted_price.eq_ignore_ascii_case("free") || formatted_price.eq_ignore_ascii_case("free to play");

                        let price = Some(OnlineStorePrice {
                            store_id: "xbox".to_string(),
                            store_name: "Xbox / Microsoft Store".to_string(),
                            formatted_price,
                            initial_price,
                            discount_percent: if strikethrough_price.is_some() { 20 } else { 0 },
                            is_free,
                            store_url: format!("https://www.xbox.com/games/store/pdp/{}", product_id),
                            direct_link: Some(format!("ms-windows-store://pdp/?ProductId={}", product_id)),
                        });

                        items.push(OnlineSearchResultItem {
                            id: num_id,
                            store_game_id: product_id.clone(),
                            name: title,
                            canonical_game_id: canonical,
                            store_id: "xbox".to_string(),
                            store_name: "Xbox / Microsoft Store".to_string(),
                            cover_image: cover_image.clone(),
                            header_image: cover_image.clone(),
                            background_image: Some(cover_image),
                            release_year: None,
                            price,
                            is_installed: false,
                            is_in_library: false,
                            local_game_id: None,
                            is_dlc: false,
                        });
                    }
                }
            }
        }
    }
    items
}

fn search_epic_items(q: &str) -> Vec<OnlineSearchResultItem> {
    let mut items = Vec::new();
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(3500))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36")
        .build() {
            Ok(c) => c,
            Err(_) => return items,
        };

    // 1. Query CheapShark Store 25 (Epic Games Store) catalog deals
    let url = format!(
        "https://www.cheapshark.com/api/1.0/deals?storeID=25&title={}&pageSize=30",
        url_encode(q)
    );

    if let Ok(resp) = client.get(&url).send() {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes() {
                if let Ok(deals) = serde_json::from_slice::<Vec<serde_json::Value>>(&bytes) {
                    for d in deals {
                        let title = d.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if title.is_empty() {
                            continue;
                        }
                        let canonical = to_canonical_game_id(&title);
                        let deal_id = d.get("dealID").and_then(|v| v.as_str()).unwrap_or("");
                        let game_id = d.get("gameID").and_then(|v| v.as_str()).unwrap_or("0");
                        let num_id = game_id.parse::<u32>().unwrap_or_else(|_| {
                            let mut hash: u32 = 0;
                            for b in deal_id.bytes() {
                                hash = hash.wrapping_mul(31).wrapping_add(b as u32);
                            }
                            hash
                        });

                        let sale_price = d.get("salePrice").and_then(|v| v.as_str()).unwrap_or("0.00");
                        let normal_price = d.get("normalPrice").and_then(|v| v.as_str()).unwrap_or(sale_price);
                        let savings_str = d.get("savings").and_then(|v| v.as_str()).unwrap_or("0");
                        let discount_percent = savings_str.parse::<f64>().unwrap_or(0.0).round() as i32;

                        let thumb = d.get("thumb").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let is_free = sale_price == "0.00" || sale_price == "0";
                        let formatted_price = if is_free {
                            "Free".to_string()
                        } else {
                            format!("${}", sale_price)
                        };
                        let initial_price = if discount_percent > 0 {
                            Some(format!("${}", normal_price))
                        } else {
                            None
                        };

                        let store_url = format!("https://store.epicgames.com/p/{}", canonical);
                        let direct_link = Some(format!("com.epicgames.launcher://store/p/{}", canonical));

                        let price = Some(OnlineStorePrice {
                            store_id: "epic".to_string(),
                            store_name: "Epic Games Store".to_string(),
                            formatted_price,
                            initial_price,
                            discount_percent,
                            is_free,
                            store_url,
                            direct_link,
                        });

                        items.push(OnlineSearchResultItem {
                            id: num_id,
                            store_game_id: canonical.clone(),
                            name: title,
                            canonical_game_id: canonical,
                            store_id: "epic".to_string(),
                            store_name: "Epic Games Store".to_string(),
                            cover_image: thumb.clone(),
                            header_image: thumb.clone(),
                            background_image: Some(thumb),
                            release_year: None,
                            price,
                            is_installed: false,
                            is_in_library: false,
                            local_game_id: None,
                            is_dlc: false,
                        });
                    }
                }
            }
        }
    }

    // 2. Query Epic Free / Promotions Catalog Feed
    let promo_url = "https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US";
    if let Ok(resp) = client.get(promo_url).send() {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes() {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                    if let Some(elements) = val.get("data").and_then(|d| d.get("Catalog")).and_then(|c| c.get("searchStore")).and_then(|s| s.get("elements")).and_then(|e| e.as_array()) {
                        let q_lower = q.to_lowercase();
                        for elem in elements {
                            let title = elem.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            if title.is_empty() || (!q_lower.is_empty() && !title.to_lowercase().contains(&q_lower)) {
                                continue;
                            }
                            let canonical = to_canonical_game_id(&title);
                            if items.iter().any(|it| it.canonical_game_id == canonical) {
                                continue;
                            }

                            let mut cover = String::new();
                            if let Some(imgs) = elem.get("keyImages").and_then(|v| v.as_array()) {
                                for img in imgs {
                                    let itype = img.get("type").and_then(|v| v.as_str()).unwrap_or("");
                                    if itype == "Thumbnail" || itype == "DieselStoreFrontWide" || itype == "OfferImageTall" || cover.is_empty() {
                                        if let Some(u) = img.get("url").and_then(|v| v.as_str()) {
                                            cover = u.to_string();
                                        }
                                    }
                                }
                            }

                            let num_id = {
                                let mut hash: u32 = 0;
                                for b in title.bytes() {
                                    hash = hash.wrapping_mul(31).wrapping_add(b as u32);
                                }
                                hash
                            };

                            let store_url = format!("https://store.epicgames.com/p/{}", canonical);
                            let direct_link = Some(format!("com.epicgames.launcher://store/p/{}", canonical));

                            let price_obj = elem.get("price").and_then(|p| p.get("totalPrice"));
                            let original_int = price_obj.and_then(|tp| tp.get("originalPrice")).and_then(|v| v.as_i64()).unwrap_or(0);
                            let discount_int = price_obj.and_then(|tp| tp.get("discountPrice")).and_then(|v| v.as_i64()).unwrap_or(0);

                            let current_price = (discount_int as f64) / 100.0;
                            let original_price = (original_int as f64) / 100.0;

                            let formatted_price = if current_price <= 0.0 {
                                "Free".to_string()
                            } else {
                                format!("${:.2}", current_price)
                            };

                            let initial_price = if original_price > current_price {
                                Some(format!("${:.2}", original_price))
                            } else {
                                None
                            };

                            let discount_percent = if original_price > 0.0 && current_price < original_price {
                                (((original_price - current_price) / original_price) * 100.0).round() as i32
                            } else {
                                0
                            };

                            let price = Some(OnlineStorePrice {
                                store_id: "epic".to_string(),
                                store_name: "Epic Games Store".to_string(),
                                formatted_price,
                                initial_price,
                                discount_percent,
                                is_free: current_price <= 0.0,
                                store_url,
                                direct_link,
                            });

                            items.push(OnlineSearchResultItem {
                                id: num_id,
                                store_game_id: canonical.clone(),
                                name: title,
                                canonical_game_id: canonical,
                                store_id: "epic".to_string(),
                                store_name: "Epic Games Store".to_string(),
                                cover_image: cover.clone(),
                                header_image: cover.clone(),
                                background_image: if cover.is_empty() { None } else { Some(cover) },
                                release_year: None,
                                price,
                                is_installed: false,
                                is_in_library: false,
                                local_game_id: None,
                                is_dlc: false,
                            });
                        }
                    }
                }
            }
        }
    }

    // 3. Fallback game query if needed
    if items.is_empty() {
        let game_url = format!("https://www.cheapshark.com/api/1.0/games?title={}&limit=10", url_encode(q));
        if let Ok(resp) = client.get(&game_url).send() {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes() {
                    if let Ok(games) = serde_json::from_slice::<Vec<serde_json::Value>>(&bytes) {
                        for g in games {
                            let title = g.get("external").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            if title.is_empty() { continue; }
                            let canonical = to_canonical_game_id(&title);
                            if items.iter().any(|it| it.canonical_game_id == canonical) { continue; }
                            let thumb = g.get("thumb").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            let cheapest = g.get("cheapest").and_then(|v| v.as_str()).unwrap_or("0.00");
                            let num_id = g.get("gameID").and_then(|v| v.as_str()).and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);

                            items.push(OnlineSearchResultItem {
                                id: num_id,
                                store_game_id: canonical.clone(),
                                name: title,
                                canonical_game_id: canonical.clone(),
                                store_id: "epic".to_string(),
                                store_name: "Epic Games Store".to_string(),
                                cover_image: thumb.clone(),
                                header_image: thumb.clone(),
                                background_image: if thumb.is_empty() { None } else { Some(thumb) },
                                release_year: None,
                                price: Some(OnlineStorePrice {
                                    store_id: "epic".to_string(),
                                    store_name: "Epic Games Store".to_string(),
                                    formatted_price: format!("${}", cheapest),
                                    initial_price: None,
                                    discount_percent: 0,
                                    is_free: cheapest == "0.00" || cheapest == "0",
                                    store_url: format!("https://store.epicgames.com/p/{}", canonical),
                                    direct_link: Some(format!("com.epicgames.launcher://store/p/{}", canonical)),
                                }),
                                is_installed: false,
                                is_in_library: false,
                                local_game_id: None,
                                is_dlc: false,
                            });
                        }
                    }
                }
            }
        }
    }

    items
}


#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct EpicGameSearchResult {
    pub id: String,
    pub title: String,
    pub description: String,
    pub image_url: String,
    pub original_price: f64,
    pub current_price: f64,
    pub currency_code: String,
}

pub fn search_epic_games_graphql(search_term: &str, limit: usize) -> Result<Vec<EpicGameSearchResult>, String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(5000))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| e.to_string())?;

    let graphql_query = r#"query searchStoreQuery($keywords: String, $count: Int) { Catalog { searchStore(keywords: $keywords, count: $count) { elements { id title description keyImages { type url } price(country: "US") { totalPrice { discountPrice originalPrice currencyCode } } } } } }"#;

    let payload = serde_json::json!({
        "query": graphql_query,
        "variables": {
            "keywords": search_term,
            "count": limit
        }
    });

    let payload_str = serde_json::to_string(&payload).unwrap_or_default();
    let endpoint = "https://graphql.epicgames.com/graphql";
    let resp = client.post(endpoint)
        .header("Content-Type", "application/json")
        .body(payload_str)
        .send();

    let mut results = Vec::new();

    if let Ok(response) = resp {
        if response.status().is_success() {
            if let Ok(bytes) = response.bytes() {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                    if let Some(elements) = val.get("data")
                        .and_then(|d| d.get("Catalog"))
                        .and_then(|c| c.get("searchStore"))
                        .and_then(|s| s.get("elements"))
                        .and_then(|e| e.as_array()) {
                        for elem in elements {
                            let id = elem.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            let title = elem.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            let description = elem.get("description").and_then(|v| v.as_str()).unwrap_or("").to_string();

                            // 1. Image Selection: Thumbnail or DieselStoreFrontWide
                            let mut image_url = String::new();
                            if let Some(images) = elem.get("keyImages").and_then(|v| v.as_array()) {
                                for img in images {
                                    let img_type = img.get("type").and_then(|v| v.as_str()).unwrap_or("");
                                    let url = img.get("url").and_then(|v| v.as_str()).unwrap_or("");
                                    if !url.is_empty() {
                                        if img_type == "Thumbnail" || img_type == "DieselStoreFrontWide" {
                                            image_url = url.to_string();
                                            break;
                                        } else if image_url.is_empty() {
                                            image_url = url.to_string();
                                        }
                                    }
                                }
                            }

                            // 2. Price Parsing: divide by 100.0
                            let price_obj = elem.get("price").and_then(|p| p.get("totalPrice"));
                            let original_int = price_obj.and_then(|tp| tp.get("originalPrice")).and_then(|v| v.as_i64()).unwrap_or(0);
                            let discount_int = price_obj.and_then(|tp| tp.get("discountPrice")).and_then(|v| v.as_i64()).unwrap_or(0);
                            let currency_code = price_obj.and_then(|tp| tp.get("currencyCode")).and_then(|v| v.as_str()).unwrap_or("USD").to_string();

                            let original_price = (original_int as f64) / 100.0;
                            let current_price = (discount_int as f64) / 100.0;

                            if !title.is_empty() {
                                results.push(EpicGameSearchResult {
                                    id,
                                    title,
                                    description,
                                    image_url,
                                    original_price,
                                    current_price,
                                    currency_code,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(results)
}

#[tauri::command]
fn search_epic_games(search_term: String, limit: Option<usize>) -> Result<Vec<EpicGameSearchResult>, String> {
    let lim = limit.unwrap_or(5);
    search_epic_games_graphql(&search_term, lim)
}

#[tauri::command]
fn search_online_games(
    db: State<Db>,
    query: String,
    store_filter: Option<String>,
) -> Result<Vec<OnlineSearchResultItem>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(Vec::new());
    }

    let filter = store_filter.as_deref().unwrap_or("all");

    let (steam_res, gog_res, epic_res, xbox_res) = std::thread::scope(|s| {
        let steam_h = s.spawn(|| {
            if filter == "all" || filter == "steam" {
                search_steam_items(q)
            } else {
                Vec::new()
            }
        });
        let gog_h = s.spawn(|| {
            if filter == "all" || filter == "gog" {
                search_gog_items(q)
            } else {
                Vec::new()
            }
        });
        let epic_h = s.spawn(|| {
            if filter == "all" || filter == "epic" {
                search_epic_items(q)
            } else {
                Vec::new()
            }
        });
        let xbox_h = s.spawn(|| {
            if filter == "all" || filter == "xbox" {
                search_xbox_items(q)
            } else {
                Vec::new()
            }
        });

        (
            steam_h.join().unwrap_or_default(),
            gog_h.join().unwrap_or_default(),
            epic_h.join().unwrap_or_default(),
            xbox_h.join().unwrap_or_default(),
        )
    });

    let mut combined: Vec<OnlineSearchResultItem> = Vec::new();
    let mut seen_keys = std::collections::HashSet::new();

    // Check DB for installed / library status
    let conn_guard = db.0.lock().ok();

    let mut process_item = |mut item: OnlineSearchResultItem| {
        let dedup_key = format!("{}:{}", item.store_id, item.canonical_game_id);
        if seen_keys.contains(&dedup_key) {
            return;
        }
        seen_keys.insert(dedup_key);

        if let Some(ref conn) = conn_guard {
            let mut stmt = conn.prepare("SELECT id, install_status FROM games WHERE canonical_game_id=?1 OR store_game_id=?2 OR LOWER(name)=LOWER(?3)").ok();
            if let Some(ref mut st) = stmt {
                if let Ok(mut rows) = st.query([&item.canonical_game_id, &item.id.to_string(), &item.name]) {
                    if let Ok(Some(row)) = rows.next() {
                        let id: i64 = row.get(0).unwrap_or(0);
                        let status: String = row.get(1).unwrap_or_else(|_| "installed".into());
                        item.is_installed = status == "installed";
                        item.is_in_library = true;
                        item.local_game_id = Some(id);
                    }
                }
            }
        }
        combined.push(item);
    };

    for item in steam_res {
        process_item(item);
    }
    for item in epic_res {
        process_item(item);
    }
    for item in xbox_res {
        process_item(item);
    }
    for item in gog_res {
        process_item(item);
    }

    Ok(combined)
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ProviderDiagnostic {
    pub store_id: String,
    pub store_name: String,
    pub local_detection: bool,
    pub online_catalog: bool,
    pub game_details: bool,
    pub prices: bool,
    pub user_library: String,
    pub ownership: String,
    pub game_pass: bool,
    pub deep_links: bool,
    pub latency_ms: Option<u64>,
    pub last_checked: String,
    pub status: String,
    pub error: Option<String>,
}

#[tauri::command]
fn get_provider_diagnostics() -> Vec<ProviderDiagnostic> {
    let now = chrono::Local::now().format("%H:%M:%S").to_string();
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(2000))
        .build();

    let check_endpoint = |url: &str| -> (bool, Option<u64>, Option<String>) {
        if let Ok(ref c) = client {
            let start = std::time::Instant::now();
            match c.head(url).send().or_else(|_| c.get(url).send()) {
                Ok(resp) => {
                    let lat = start.elapsed().as_millis() as u64;
                    if resp.status().is_success() || resp.status().as_u16() == 405 || resp.status().as_u16() == 404 || resp.status().as_u16() == 403 {
                        (true, Some(lat), None)
                    } else {
                        (false, Some(lat), Some(format!("HTTP {}", resp.status())))
                    }
                }
                Err(e) => (false, None, Some(e.to_string())),
            }
        } else {
            (false, None, Some("Failed to build HTTP client".into()))
        }
    };

    let installed_stores = detect_all_store_providers();
    let is_installed = |id: &str| -> bool {
        installed_stores.iter().any(|s| s.id.eq_ignore_ascii_case(id) && s.installed)
    };

    let (steam_ok, steam_lat, steam_err) = check_endpoint("https://store.steampowered.com");
    let (epic_ok, epic_lat, epic_err) = check_endpoint("https://graphql.epicgames.com/graphql");
    let (gog_ok, gog_lat, gog_err) = check_endpoint("https://embed.gog.com");
    let (xbox_ok, xbox_lat, xbox_err) = check_endpoint("https://storeedgefd.dsx.mp.microsoft.com");

    vec![
        ProviderDiagnostic {
            store_id: "steam".to_string(),
            store_name: "Steam".to_string(),
            local_detection: is_installed("steam"),
            online_catalog: steam_ok,
            game_details: steam_ok,
            prices: steam_ok,
            user_library: "Available (Steam Web API / Local ACF)".to_string(),
            ownership: "Available".to_string(),
            game_pass: false,
            deep_links: true,
            latency_ms: steam_lat,
            last_checked: now.clone(),
            status: if steam_ok { format!("ONLINE ({}ms)", steam_lat.unwrap_or(0)) } else { "OFFLINE".to_string() },
            error: steam_err,
        },
        ProviderDiagnostic {
            store_id: "epic".to_string(),
            store_name: "Epic Games Store".to_string(),
            local_detection: is_installed("epic"),
            online_catalog: epic_ok,
            game_details: epic_ok,
            prices: epic_ok,
            user_library: "Local Manifest Scan / OAuth Required for Cloud".to_string(),
            ownership: "Local Manifest Verified".to_string(),
            game_pass: false,
            deep_links: true,
            latency_ms: epic_lat,
            last_checked: now.clone(),
            status: if epic_ok { format!("ONLINE ({}ms)", epic_lat.unwrap_or(0)) } else { "OFFLINE".to_string() },
            error: epic_err,
        },
        ProviderDiagnostic {
            store_id: "gog".to_string(),
            store_name: "GOG Galaxy".to_string(),
            local_detection: is_installed("gog"),
            online_catalog: gog_ok,
            game_details: gog_ok,
            prices: gog_ok,
            user_library: "Local Registry / Galaxy Database Scan".to_string(),
            ownership: "Available (DRM-Free)".to_string(),
            game_pass: false,
            deep_links: true,
            latency_ms: gog_lat,
            last_checked: now.clone(),
            status: if gog_ok { format!("ONLINE ({}ms)", gog_lat.unwrap_or(0)) } else { "OFFLINE".to_string() },
            error: gog_err,
        },
        ProviderDiagnostic {
            store_id: "xbox".to_string(),
            store_name: "Xbox / Microsoft Store".to_string(),
            local_detection: is_installed("xbox"),
            online_catalog: xbox_ok,
            game_details: xbox_ok,
            prices: xbox_ok,
            user_library: "Local AppX Package Scan".to_string(),
            ownership: "Authentication Required for Cloud Entitlements".to_string(),
            game_pass: true,
            deep_links: true,
            latency_ms: xbox_lat,
            last_checked: now,
            status: if xbox_ok { format!("ONLINE ({}ms)", xbox_lat.unwrap_or(0)) } else { "OFFLINE".to_string() },
            error: xbox_err,
        },
    ]
}


#[tauri::command]
fn get_game_details_online(
    db: State<Db>,
    store: String,
    store_game_id: String,
) -> Result<OnlineGameDetails, String> {
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_millis(3500))
        .build() {
            Ok(c) => c,
            Err(e) => return Err(e.to_string()),
        };

    // 1. Steam Store Details
    if store == "steam" {
        let app_id = store_game_id.trim();
        let url = format!(
            "https://store.steampowered.com/api/appdetails?appids={}&l=english&cc=US",
            app_id
        );
        if let Ok(resp) = client.get(&url).send() {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes() {
                    if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                        if let Some(app_obj) = val.get(app_id) {
                            if app_obj.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                                if let Some(data) = app_obj.get("data") {
                                    let name = data.get("name").and_then(|v| v.as_str()).unwrap_or("Unknown Game").to_string();
                                    let canonical = to_canonical_game_id(&name);

                                    let developer = data.get("developers")
                                        .and_then(|v| v.as_array())
                                        .and_then(|a| a.first())
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("Unknown Developer")
                                        .to_string();

                                    let publisher = data.get("publishers")
                                        .and_then(|v| v.as_array())
                                        .and_then(|a| a.first())
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("Unknown Publisher")
                                        .to_string();

                                    let release_date = data.get("release_date")
                                        .and_then(|v| v.get("date"))
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("Unknown Release Date")
                                        .to_string();

                                    let description = data.get("detailed_description")
                                        .and_then(|v| v.as_str())
                                        .or_else(|| data.get("about_the_game").and_then(|v| v.as_str()))
                                        .unwrap_or("")
                                        .to_string();

                                    let short_description = data.get("short_description")
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("")
                                        .to_string();

                                    let genres: Vec<String> = data.get("genres")
                                        .and_then(|v| v.as_array())
                                        .map(|arr| {
                                            arr.iter()
                                                .filter_map(|g| g.get("description").and_then(|d| d.as_str()).map(|s| s.to_string()))
                                                .collect()
                                        })
                                        .unwrap_or_default();

                                    let categories: Vec<String> = data.get("categories")
                                        .and_then(|v| v.as_array())
                                        .map(|arr| {
                                            arr.iter()
                                                .filter_map(|c| c.get("description").and_then(|d| d.as_str()).map(|s| s.to_string()))
                                                .collect()
                                        })
                                        .unwrap_or_default();

                                    let header_image = data.get("header_image")
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("")
                                        .to_string();

                                    let background_image = data.get("background")
                                        .and_then(|v| v.as_str())
                                        .or_else(|| data.get("background_raw").and_then(|v| v.as_str()))
                                        .unwrap_or(&header_image)
                                        .to_string();

                                    let mut screenshots: Vec<String> = Vec::new();
                                    if let Some(s_arr) = data.get("screenshots").and_then(|v| v.as_array()) {
                                        for s in s_arr.iter().take(8) {
                                            if let Some(path_full) = s.get("path_full").and_then(|v| v.as_str()) {
                                                screenshots.push(path_full.to_string());
                                            }
                                        }
                                    }

                                    let mut movies: Vec<OnlineMovie> = Vec::new();
                                    if let Some(m_arr) = data.get("movies").and_then(|v| v.as_array()) {
                                        for m in m_arr.iter().take(4) {
                                            let title = m.get("name").and_then(|v| v.as_str()).unwrap_or("Trailer").to_string();
                                            let thumb = m.get("thumbnail").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                            let mp4 = m.get("mp4")
                                                .and_then(|v| v.get("max").or_else(|| v.get("480")))
                                                .and_then(|v| v.as_str())
                                                .map(|s| s.to_string());
                                            let webm = m.get("webm")
                                                .and_then(|v| v.get("max").or_else(|| v.get("480")))
                                                .and_then(|v| v.as_str())
                                                .map(|s| s.to_string());

                                            if mp4.is_some() || webm.is_some() {
                                                movies.push(OnlineMovie {
                                                    id: movies.len() as u32 + 1,
                                                    name: title,
                                                    thumbnail: thumb,
                                                    mp4_url: mp4,
                                                    webm_url: webm,
                                                });
                                            }
                                        }
                                    }

                                    let mut prices: Vec<OnlineStorePrice> = Vec::new();
                                    if let Some(p_obj) = data.get("price_overview") {
                                        let disc = p_obj.get("discount_percent").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                                        let final_fmt = p_obj.get("final_formatted").and_then(|v| v.as_str()).unwrap_or("$0.00").to_string();
                                        let init_fmt = p_obj.get("initial_formatted").and_then(|v| v.as_str()).map(|s| s.to_string());

                                        prices.push(OnlineStorePrice {
                                            store_id: "steam".to_string(),
                                            store_name: "Steam".to_string(),
                                            formatted_price: final_fmt,
                                            initial_price: if disc > 0 { init_fmt } else { None },
                                            discount_percent: disc,
                                            is_free: false,
                                            store_url: format!("https://store.steampowered.com/app/{}", app_id),
                                            direct_link: Some(format!("steam://store/{}", app_id)),
                                        });
                                    } else if data.get("is_free").and_then(|v| v.as_bool()).unwrap_or(false) {
                                        prices.push(OnlineStorePrice {
                                            store_id: "steam".to_string(),
                                            store_name: "Steam".to_string(),
                                            formatted_price: "Free to Play".to_string(),
                                            initial_price: None,
                                            discount_percent: 0,
                                            is_free: true,
                                            store_url: format!("https://store.steampowered.com/app/{}", app_id),
                                            direct_link: Some(format!("steam://store/{}", app_id)),
                                        });
                                    }

                                    let (is_installed, is_in_library, local_game_id) = {
                                        let conn = db.0.lock().map_err(|e| e.to_string())?;
                                        let mut stmt = conn.prepare("SELECT id, install_status FROM games WHERE canonical_game_id=?1 OR store_game_id=?2").map_err(|e| e.to_string())?;
                                        let mut rows = stmt.query([&canonical, app_id]).map_err(|e| e.to_string())?;
                                        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
                                            let id: i64 = row.get(0).unwrap_or(0);
                                            let status: String = row.get(1).unwrap_or_else(|_| "installed".into());
                                            (status == "installed", true, Some(id))
                                        } else {
                                            (false, false, None)
                                        }
                                    };

                                    return Ok(OnlineGameDetails {
                                        store_id: "steam".to_string(),
                                        store_name: "Steam".to_string(),
                                        store_game_id: app_id.to_string(),
                                        canonical_game_id: canonical,
                                        name,
                                        developer,
                                        publisher,
                                        release_date,
                                        description,
                                        short_description,
                                        genres,
                                        categories,
                                        header_image,
                                        background_image,
                                        screenshots,
                                        movies,
                                        prices,
                                        is_installed,
                                        is_in_library,
                                        local_game_id,
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 2. GOG Store Details
    if store == "gog" {
        let url = format!("https://api.gog.com/products/{}?expand=description,screenshots,videos", store_game_id);
        if let Ok(resp) = client.get(&url).send() {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes() {
                    if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                        let title = val.get("title").and_then(|v| v.as_str()).unwrap_or("GOG Game").to_string();
                        let canonical = to_canonical_game_id(&title);
                        let desc = val.get("description").and_then(|v| v.get("full")).and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let short_desc = val.get("description").and_then(|v| v.get("lead")).and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let header = val.get("images").and_then(|v| v.get("logo2x")).and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let bg = val.get("images").and_then(|v| v.get("background")).and_then(|v| v.as_str()).unwrap_or(&header).to_string();

                        let mut screenshots = Vec::new();
                        if let Some(s_arr) = val.get("screenshots").and_then(|v| v.as_array()) {
                            for s in s_arr.iter().take(6) {
                                if let Some(url) = s.get("formatted_images").and_then(|v| v.as_array()).and_then(|a| a.first()).and_then(|f| f.get("image_url")).and_then(|i| i.as_str()) {
                                    screenshots.push(url.to_string());
                                }
                            }
                        }

                        let (is_installed, is_in_library, local_game_id) = {
                            let conn = db.0.lock().map_err(|e| e.to_string())?;
                            let mut stmt = conn.prepare("SELECT id, install_status FROM games WHERE canonical_game_id=?1 OR store_game_id=?2").map_err(|e| e.to_string())?;
                            let mut rows = stmt.query([&canonical, &store_game_id]).map_err(|e| e.to_string())?;
                            if let Some(row) = rows.next().map_err(|e| e.to_string())? {
                                let id: i64 = row.get(0).unwrap_or(0);
                                let status: String = row.get(1).unwrap_or_else(|_| "installed".into());
                                (status == "installed", true, Some(id))
                            } else {
                                (false, false, None)
                            }
                        };

                        return Ok(OnlineGameDetails {
                            store_id: "gog".to_string(),
                            store_name: "GOG Galaxy".to_string(),
                            store_game_id: store_game_id.clone(),
                            canonical_game_id: canonical.clone(),
                            name: title,
                            developer: "GOG Publisher".to_string(),
                            publisher: "GOG.com".to_string(),
                            release_date: "Available on GOG".to_string(),
                            description: desc,
                            short_description: short_desc,
                            genres: vec!["PC Game".to_string(), "DRM-Free".to_string()],
                            categories: vec!["Singleplayer".to_string()],
                            header_image: header,
                            background_image: bg,
                            screenshots,
                            movies: Vec::new(),
                            prices: vec![OnlineStorePrice {
                                store_id: "gog".to_string(),
                                store_name: "GOG Galaxy".to_string(),
                                formatted_price: "View on GOG".to_string(),
                                initial_price: None,
                                discount_percent: 0,
                                is_free: false,
                                store_url: format!("https://www.gog.com/game/{}", canonical),
                                direct_link: Some(format!("goggalaxy://openStorePage/{}", store_game_id)),
                            }],
                            is_installed,
                            is_in_library,
                            local_game_id,
                        });
                    }
                }
            }
        }
    }

    // 3. Xbox / Microsoft Store Details
    if store == "xbox" {
        let url = format!(
            "https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds={}&market=US&languages=en-US",
            store_game_id
        );
        if let Ok(resp) = client.get(&url).send() {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes() {
                    if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                        if let Some(products) = val.get("Products").and_then(|v| v.as_array()) {
                            if let Some(p) = products.first() {
                                let prop = p.get("LocalizedProperties").and_then(|v| v.as_array()).and_then(|a| a.first()).cloned().unwrap_or_default();
                                let title = prop.get("ProductTitle").and_then(|v| v.as_str()).unwrap_or("Xbox Game").to_string();
                                let developer = prop.get("DeveloperName").and_then(|v| v.as_str()).unwrap_or("Xbox Game Studios").to_string();
                                let publisher = prop.get("PublisherName").and_then(|v| v.as_str()).unwrap_or("Microsoft Corporation").to_string();
                                let description = prop.get("ProductDescription").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                let short_description = prop.get("ShortDescription").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                let canonical = to_canonical_game_id(&title);

                                let mut header_image = String::new();
                                let mut background_image = String::new();
                                let mut screenshots = Vec::new();

                                if let Some(imgs) = prop.get("Images").and_then(|v| v.as_array()) {
                                    for img in imgs {
                                        let purpose = img.get("ImagePurpose").and_then(|v| v.as_str()).unwrap_or("");
                                        let uri = img.get("Uri").and_then(|v| v.as_str()).unwrap_or("");
                                        let full_url = if uri.starts_with("//") { format!("https:{}", uri) } else { uri.to_string() };
                                        if purpose == "TitledHeroArt" || purpose == "SuperHeroArt" || purpose == "Poster" {
                                            if header_image.is_empty() {
                                                header_image = full_url.clone();
                                            }
                                            if background_image.is_empty() {
                                                background_image = full_url.clone();
                                            }
                                        } else if purpose == "Screenshot" {
                                            if screenshots.len() < 6 {
                                                screenshots.push(full_url);
                                            }
                                        }
                                    }
                                }

                                if header_image.is_empty() {
                                    header_image = background_image.clone();
                                }
                                if background_image.is_empty() {
                                    background_image = header_image.clone();
                                }

                                let price_info = p.get("DisplaySkuAvailabilities")
                                    .and_then(|v| v.as_array())
                                    .and_then(|a| a.first())
                                    .and_then(|s| s.get("Availabilities"))
                                    .and_then(|a| a.as_array())
                                    .and_then(|a| a.first())
                                    .and_then(|a| a.get("OrderManagementData"))
                                    .and_then(|o| o.get("Price"));

                                let list_price = price_info.and_then(|p| p.get("ListPrice")).and_then(|v| v.as_f64()).unwrap_or(0.0);
                                let msrp = price_info.and_then(|p| p.get("MSRP")).and_then(|v| v.as_f64()).unwrap_or(list_price);
                                let is_free = list_price == 0.0 && msrp == 0.0;
                                let disc = if msrp > list_price && msrp > 0.0 {
                                    ((msrp - list_price) / msrp * 100.0).round() as i32
                                } else {
                                    0
                                };

                                let formatted_price = if is_free {
                                    "Free to Play".to_string()
                                } else if list_price > 0.0 {
                                    format!("${:.2}", list_price)
                                } else {
                                    "Included with Game Pass".to_string()
                                };

                                let initial_price = if disc > 0 {
                                    Some(format!("${:.2}", msrp))
                                } else {
                                    None
                                };

                                let (is_installed, is_in_library, local_game_id) = {
                                    let conn = db.0.lock().map_err(|e| e.to_string())?;
                                    let mut stmt = conn.prepare("SELECT id, install_status FROM games WHERE canonical_game_id=?1 OR store_game_id=?2").map_err(|e| e.to_string())?;
                                    let mut rows = stmt.query([&canonical, &store_game_id]).map_err(|e| e.to_string())?;
                                    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
                                        let id: i64 = row.get(0).unwrap_or(0);
                                        let status: String = row.get(1).unwrap_or_else(|_| "installed".into());
                                        (status == "installed", true, Some(id))
                                    } else {
                                        (false, false, None)
                                    }
                                };

                                return Ok(OnlineGameDetails {
                                    store_id: "xbox".to_string(),
                                    store_name: "Xbox / Microsoft Store".to_string(),
                                    store_game_id: store_game_id.clone(),
                                    canonical_game_id: canonical,
                                    name: title,
                                    developer,
                                    publisher,
                                    release_date: "Available on Xbox".to_string(),
                                    description,
                                    short_description,
                                    genres: vec!["Xbox".to_string(), "PC Game".to_string()],
                                    categories: vec!["Game Pass".to_string()],
                                    header_image,
                                    background_image,
                                    screenshots,
                                    movies: Vec::new(),
                                    prices: vec![OnlineStorePrice {
                                        store_id: "xbox".to_string(),
                                        store_name: "Xbox / Microsoft Store".to_string(),
                                        formatted_price,
                                        initial_price,
                                        discount_percent: disc,
                                        is_free,
                                        store_url: format!("https://www.xbox.com/games/store/pdp/{}", store_game_id),
                                        direct_link: Some(format!("ms-windows-store://pdp/?ProductId={}", store_game_id)),
                                    }],
                                    is_installed,
                                    is_in_library,
                                    local_game_id,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. Epic Games / Generic details
    let store_name = if store == "epic" {
        "Epic Games Store".to_string()
    } else {
        store.clone()
    };
    let canonical = to_canonical_game_id(&store_game_id);

    let (is_installed, is_in_library, local_game_id) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare("SELECT id, install_status FROM games WHERE canonical_game_id=?1 OR store_game_id=?2").map_err(|e| e.to_string())?;
        let mut rows = stmt.query([&canonical, &store_game_id]).map_err(|e| e.to_string())?;
        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let id: i64 = row.get(0).unwrap_or(0);
            let status: String = row.get(1).unwrap_or_else(|_| "installed".into());
            (status == "installed", true, Some(id))
        } else {
            (false, false, None)
        }
    };

    let store_url = if store == "epic" {
        format!("https://store.epicgames.com/p/{}", canonical)
    } else {
        format!("https://www.google.com/search?q={}+game", url_encode(&store_game_id))
    };

    let direct_link = if store == "epic" {
        Some(format!("com.epicgames.launcher://store/p/{}", canonical))
    } else {
        None
    };

    Ok(OnlineGameDetails {
        store_id: store.clone(),
        store_name: store_name.clone(),
        store_game_id: store_game_id.clone(),
        canonical_game_id: canonical,
        name: store_game_id,
        developer: store_name.clone(),
        publisher: store_name.clone(),
        release_date: "Available".to_string(),
        description: format!("Available on {}. Click below to view the official store listing or launch in your platform app.", store_name),
        short_description: format!("Available on {}.", store_name),
        genres: vec!["PC Game".to_string()],
        categories: vec!["Store".to_string()],
        header_image: "".to_string(),
        background_image: "".to_string(),
        screenshots: Vec::new(),
        movies: Vec::new(),
        prices: vec![OnlineStorePrice {
            store_id: store,
            store_name,
            formatted_price: "Check Store".to_string(),
            initial_price: None,
            discount_percent: 0,
            is_free: false,
            store_url,
            direct_link,
        }],
        is_installed,
        is_in_library,
        local_game_id,
    })
}

#[tauri::command]
fn open_url_external(url: String) -> Result<(), String> {
    let clean_url = url.trim();
    if clean_url.is_empty() {
        return Ok(());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("cmd")
            .args(["/c", "start", "", clean_url])
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        std::process::Command::new("xdg-open")
            .arg(clean_url)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[tauri::command]
fn add_discovered_game(
    app: AppHandle,
    db: State<Db>,
    game: NewGame,
) -> Result<Game, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let canonical = game.canonical_game_id.unwrap_or_else(|| to_canonical_game_id(&game.name));
    let store = game.store_id.unwrap_or_else(|| "steam".into());
    let store_game_id = game.store_game_id.unwrap_or_default();

    // Check if already in library
    let existing_id: Option<i64> = conn.query_row(
        "SELECT id FROM games WHERE canonical_game_id=?1 OR (store_id=?2 AND store_game_id=?3 AND store_game_id != '')",
        rusqlite::params![&canonical, &store, &store_game_id],
        |r| r.get(0),
    ).ok();

    if let Some(id) = existing_id {
        let mut stmt = conn.prepare(&format!("SELECT {} FROM games WHERE id=?1", GAME_SELECT_COLS)).map_err(|e| e.to_string())?;
        return stmt.query_row([id], row_to_game).map_err(|e| e.to_string());
    }

    let now = chrono::Local::now().to_rfc3339();
    let exe_path = if store == "steam" && !store_game_id.is_empty() {
        format!("steam://run/{}", store_game_id)
    } else {
        game.exe_path.clone()
    };

    let wallpaper = if let Some(ref w) = game.wallpaper_path {
        Some(w.clone())
    } else if store == "steam" && !store_game_id.is_empty() {
        cache_steam_artwork(&app, &store_game_id)
    } else {
        None
    };

    let cover = if let Some(ref c) = game.cover_path {
        Some(c.clone())
    } else if store == "steam" && !store_game_id.is_empty() {
        cache_steam_cover(&app, &store_game_id)
    } else {
        None
    };

    conn.execute(
        "INSERT INTO games (name, exe_path, working_directory, launch_arguments, cover_path, wallpaper_path, logo_path, favorite, created_at, last_played, total_playtime, total_playtime_seconds, launch_count, priority, save_source_path, backup_path, category, tags, backup_mode, canonical_game_id, store_id, store_game_id, install_status, price_info, developer, publisher, release_date, description)
         VALUES (?1,?2,?3,?4,?5,?6,?7,0,?8,NULL,0,0,0,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23)",
        rusqlite::params![
            game.name, exe_path, game.working_directory, game.launch_arguments,
            cover, wallpaper, game.logo_path, now,
            game.priority.as_deref().unwrap_or("normal"), game.save_source_path, game.backup_path,
            game.category.as_deref().unwrap_or("Discovered"), game.tags.as_deref().unwrap_or(""),
            game.backup_mode.as_deref().unwrap_or("default"), canonical, store,
            store_game_id, game.install_status.as_deref().unwrap_or("owned"), game.price_info.as_deref().unwrap_or(""),
            game.developer.as_deref().unwrap_or(""), game.publisher.as_deref().unwrap_or(""),
            game.release_date.as_deref().unwrap_or(""), game.description.as_deref().unwrap_or("")
        ],
    ).map_err(|e| e.to_string())?;

    let new_id = conn.last_insert_rowid();
    let mut stmt = conn.prepare(&format!("SELECT {} FROM games WHERE id=?1", GAME_SELECT_COLS)).map_err(|e| e.to_string())?;
    stmt.query_row([new_id], row_to_game).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_steam_profile_data(
    db: State<Db>,
    steam_id: Option<String>,
) -> Result<SteamProfileData, String> {
    let resolved_id = if let Some(id) = steam_id.filter(|s| !s.trim().is_empty()) {
        id
    } else {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        let saved: Option<String> = conn.query_row("SELECT steam_id FROM profile WHERE id=1", [], |r| r.get(0)).ok().flatten();
        saved.filter(|s| !s.trim().is_empty()).ok_or("No Steam ID configured")?
    };

    let profile_url = if resolved_id.chars().all(|c| c.is_ascii_digit()) && resolved_id.len() >= 16 {
        format!("https://steamcommunity.com/profiles/{}/?xml=1", resolved_id)
    } else {
        format!("https://steamcommunity.com/id/{}/?xml=1", resolved_id)
    };

    let resp = reqwest::blocking::get(&profile_url)
        .map_err(|e| format!("Could not connect to Steam Community: {}", e))?;
    if !resp.status().is_success() {
        return Err("Steam profile is not accessible or private.".into());
    }

    let text = resp.text().map_err(|e| e.to_string())?;
    if text.contains("<response><error>") {
        return Err("Steam profile not found. Check your Steam ID or custom URL.".into());
    }

    let extract_xml = |tag: &str| -> Option<String> {
        let open_tag = format!("<{}>", tag);
        let close_tag = format!("</{}>", tag);
        let start = text.find(&open_tag)? + open_tag.len();
        let end = text.find(&close_tag)?;
        if start < end {
            Some(text[start..end].replace("<![CDATA[", "").replace("]]>", "").trim().to_string())
        } else {
            None
        }
    };

    let persona_name = extract_xml("steamID").unwrap_or_else(|| "Steam User".into());
    let avatar_url = extract_xml("avatarFull")
        .or_else(|| extract_xml("avatarMedium"))
        .unwrap_or_else(|| "https://avatars.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_full.jpg".into());
    let real_name = extract_xml("realname");
    let state_message = extract_xml("stateMessage");
    let privacy = extract_xml("privacyState").unwrap_or_default();
    let is_private = privacy != "public";

    let steam_canonical_url = if resolved_id.chars().all(|c| c.is_ascii_digit()) && resolved_id.len() >= 16 {
        format!("https://steamcommunity.com/profiles/{}", resolved_id)
    } else {
        format!("https://steamcommunity.com/id/{}", resolved_id)
    };

    // Calculate Steam playtime from local Steam games in library
    let total_steam_playtime = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        let sum: i64 = conn.query_row("SELECT COALESCE(SUM(total_playtime), 0) FROM games WHERE store_id='steam'", [], |r| r.get(0)).unwrap_or(0);
        Some(sum)
    };

    let total_games = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        let count: i64 = conn.query_row("SELECT COUNT(1) FROM games WHERE store_id='steam'", [], |r| r.get(0)).unwrap_or(0);
        Some(count as u32)
    };

    // Automatically update profile in DB
    if let Ok(conn) = db.0.lock() {
        let _ = conn.execute(
            "UPDATE profile SET steam_id=?1, steam_connected=1, profile_image=COALESCE(NULLIF(profile_image, ''), ?2) WHERE id=1",
            rusqlite::params![resolved_id, avatar_url],
        );
        let _ = conn.execute(
            "UPDATE settings SET steam_id=?1, steam_connected=1 WHERE id=1",
            rusqlite::params![resolved_id],
        );
    }

    Ok(SteamProfileData {
        steam_id: resolved_id,
        persona_name,
        avatar_url,
        profile_url: steam_canonical_url,
        real_name,
        state_message,
        total_games_count: total_games,
        is_private,
        total_steam_playtime_minutes: total_steam_playtime,
    })
}

#[derive(Deserialize)]
struct SteamSearchResultItem {
    id: u32,
}

#[derive(Deserialize)]
struct SteamSearchResult {
    items: Vec<SteamSearchResultItem>,
}

fn try_download(urls: &[String], target: &Path) -> bool {
    for url in urls {
        if let Ok(resp) = reqwest::blocking::get(url) {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes() {
                    if !bytes.is_empty() && bytes.len() > 1000 {
                        if fs::write(target, &bytes).is_ok() {
                            return true;
                        }
                    }
                }
            }
        }
    }
    false
}

#[tauri::command]
fn fetch_online_artwork(app: AppHandle, db: State<Db>, id: i64) -> Result<(String, String), String> {
    let (game_name,) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.query_row("SELECT name FROM games WHERE id=?1", [id], |row| Ok((row.get::<_, String>(0)?,))).map_err(|e| e.to_string())?
    };

    let search_url = format!("https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US", url_encode(&game_name));
    let response = reqwest::blocking::get(&search_url).map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let bytes = response.bytes().map_err(|e| e.to_string())?;
    let search_res: SteamSearchResult = serde_json::from_slice(&bytes).map_err(|e| format!("Failed to parse search results: {}", e))?;

    let item = search_res.items.first().ok_or_else(|| format!("No online artwork found for '{}'", game_name))?;
    let app_id = item.id;

    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let covers_dir = app_data.join("steam-covers");
    let wallpapers_dir = app_data.join("steam-wallpapers");
    fs::create_dir_all(&covers_dir).ok();
    fs::create_dir_all(&wallpapers_dir).ok();

    let cover_target = covers_dir.join(format!("{}.jpg", app_id));
    let wallpaper_target = wallpapers_dir.join(format!("{}.jpg", app_id));

    let cover_urls = vec![
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_600x900_2x.jpg", app_id),
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_600x900.jpg", app_id),
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/header.jpg", app_id),
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/capsule_616x353.jpg", app_id),
    ];

    let wallpaper_urls = vec![
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_hero.jpg", app_id),
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/page_bg_generated_v6.jpg", app_id),
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/header.jpg", app_id),
    ];

    let cover_downloaded = try_download(&cover_urls, &cover_target);
    let wallpaper_downloaded = try_download(&wallpaper_urls, &wallpaper_target);

    let cover_str = if cover_downloaded { cover_target.to_string_lossy().to_string() } else { "".to_string() };
    let wallpaper_str = if wallpaper_downloaded { wallpaper_target.to_string_lossy().to_string() } else { "".to_string() };

    let mut downloaded_tags = Vec::new();
    let details_url = format!("https://store.steampowered.com/api/appdetails?appids={}&l=english", app_id);
    if let Ok(details_resp) = reqwest::blocking::get(&details_url) {
        if details_resp.status().is_success() {
            if let Ok(details_bytes) = details_resp.bytes() {
                if let Ok(details_json) = serde_json::from_slice::<serde_json::Value>(&details_bytes) {
                    if let Some(data) = details_json.get(app_id.to_string()).and_then(|v| v.get("data")) {
                        if let Some(genres) = data.get("genres").and_then(|v| v.as_array()) {
                            for g in genres {
                                if let Some(desc) = g.get("description").and_then(|v| v.as_str()) {
                                    if !downloaded_tags.contains(&desc.to_string()) {
                                        downloaded_tags.push(desc.to_string());
                                    }
                                }
                            }
                        }
                        if let Some(cats) = data.get("categories").and_then(|v| v.as_array()) {
                            for c in cats {
                                if let Some(desc) = c.get("description").and_then(|v| v.as_str()) {
                                    if desc.contains("player") || desc.contains("Co-op") || desc.contains("controller") || desc.contains("PvP") || desc.contains("VR") {
                                        if !downloaded_tags.contains(&desc.to_string()) {
                                            downloaded_tags.push(desc.to_string());
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let tags_str = downloaded_tags.join(", ");

    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE games SET cover_path=COALESCE(NULLIF(?1, ''), cover_path), wallpaper_path=COALESCE(NULLIF(?2, ''), wallpaper_path), tags=CASE WHEN ?3 != '' THEN ?3 ELSE tags END WHERE id=?4",
            rusqlite::params![cover_str, wallpaper_str, tags_str, id],
        ).map_err(|e| e.to_string())?;
    }

    Ok((cover_str, wallpaper_str))
}

#[tauri::command]
fn fetch_game_tags(db: State<Db>, id: i64) -> Result<Vec<String>, String> {
    let (game_name,) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.query_row("SELECT name FROM games WHERE id=?1", [id], |row| Ok((row.get::<_, String>(0)?,))).map_err(|e| e.to_string())?
    };

    let search_url = format!("https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US", url_encode(&game_name));
    let response = reqwest::blocking::get(&search_url).map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let bytes = response.bytes().map_err(|e| e.to_string())?;
    let search_res: SteamSearchResult = serde_json::from_slice(&bytes).map_err(|e| format!("Failed to parse search results: {}", e))?;

    let item = search_res.items.first().ok_or_else(|| format!("No online metadata found for '{}'", game_name))?;
    let app_id = item.id;

    let details_url = format!("https://store.steampowered.com/api/appdetails?appids={}&l=english", app_id);
    let details_resp = reqwest::blocking::get(&details_url).map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let details_bytes = details_resp.bytes().map_err(|e| e.to_string())?;
    let details_json: serde_json::Value = serde_json::from_slice(&details_bytes).map_err(|e| e.to_string())?;

    let mut tags = Vec::new();
    if let Some(data) = details_json.get(app_id.to_string()).and_then(|v| v.get("data")) {
        if let Some(genres) = data.get("genres").and_then(|v| v.as_array()) {
            for g in genres {
                if let Some(desc) = g.get("description").and_then(|v| v.as_str()) {
                    if !tags.contains(&desc.to_string()) {
                        tags.push(desc.to_string());
                    }
                }
            }
        }
        if let Some(cats) = data.get("categories").and_then(|v| v.as_array()) {
            for c in cats {
                if let Some(desc) = c.get("description").and_then(|v| v.as_str()) {
                    if desc.contains("player") || desc.contains("Co-op") || desc.contains("controller") || desc.contains("PvP") || desc.contains("VR") {
                        if !tags.contains(&desc.to_string()) {
                            tags.push(desc.to_string());
                        }
                    }
                }
            }
        }
    }

    if tags.is_empty() {
        return Err(format!("No tags found for '{}'", game_name));
    }

    let tags_str = tags.join(", ");
    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE games SET tags=?1 WHERE id=?2",
            rusqlite::params![tags_str, id],
        ).map_err(|e| e.to_string())?;
    }

    Ok(tags)
}

#[tauri::command]
fn update_game_tags(db: State<Db>, id: i64, tags: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE games SET tags=?1 WHERE id=?2",
        rusqlite::params![tags, id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn get_save_status(app: AppHandle, db: State<Db>, id: i64) -> Result<SaveStatus, String> {
    let (name, configured_source, configured_backup, working_directory, common_backup, game_backup_mode, global_backup_mode) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT g.name, g.save_source_path, g.backup_path, g.working_directory, s.common_backup_path, g.backup_mode, s.backup_mode FROM games g, settings s WHERE g.id=?1 AND s.id=1",
            [id],
            |row| Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, Option<String>>(6)?,
            )),
        )
        .map_err(|e| e.to_string())?
    };
    let backup = resolve_game_backup_dir(&app, &name, configured_backup.as_deref(), common_backup.as_deref());
    let source = find_save_source(&name, configured_source.as_deref(), working_directory.as_deref());
    let effective_mode = match game_backup_mode.as_deref() {
        Some("override") => "override",
        Some("session") => "session",
        _ => global_backup_mode.as_deref().unwrap_or("override"),
    };
    Ok(SaveStatus {
        source_path: source.as_ref().map(|path| path.to_string_lossy().into_owned()),
        backup_path: backup.to_string_lossy().into_owned(),
        has_save_files: source.as_ref().map(|path| fs::read_dir(path).map(|mut entries| entries.next().is_some()).unwrap_or(false)).unwrap_or(false),
        backup_mode: effective_mode.to_string(),
    })
}

fn backup_game_internal(app: &AppHandle, db: &State<Db>, id: i64) -> Result<String, String> {
    let (name, configured_source, configured_backup, working_directory, common_backup, game_backup_mode, global_backup_mode) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT g.name, g.save_source_path, g.backup_path, g.working_directory, s.common_backup_path, g.backup_mode, s.backup_mode FROM games g, settings s WHERE g.id=?1 AND s.id=1",
            [id],
            |row| Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, Option<String>>(6)?,
            )),
        )
        .map_err(|e| e.to_string())?
    };

    let source = find_save_source(&name, configured_source.as_deref(), working_directory.as_deref())
        .ok_or("No save folder found. Choose the game's save folder first.")?;

    let has_files = fs::read_dir(&source)
        .map(|mut entries| entries.next().is_some())
        .unwrap_or(false);
    if !has_files {
        return Err("The selected save folder is empty.".into());
    }

    let backup_root = resolve_game_backup_dir(app, &name, configured_backup.as_deref(), common_backup.as_deref());

    let effective_mode = match game_backup_mode.as_deref() {
        Some("override") => "override",
        Some("session") => "session",
        _ => global_backup_mode.as_deref().unwrap_or("override"),
    };

    let destination = if effective_mode == "override" {
        fs::create_dir_all(&backup_root).map_err(|e| e.to_string())?;
        copy_directory(Path::new(&source), &backup_root).map_err(|e| e.to_string())?;
        backup_root
    } else {
        let timestamp_dir = backup_root.join(chrono::Local::now().format("%Y-%m-%d_%H-%M-%S").to_string());
        fs::create_dir_all(&timestamp_dir).map_err(|e| e.to_string())?;
        copy_directory(Path::new(&source), &timestamp_dir).map_err(|e| e.to_string())?;
        timestamp_dir
    };

    Ok(destination.to_string_lossy().into_owned())
}

#[tauri::command]
fn backup_game(app: AppHandle, db: State<Db>, id: i64) -> Result<String, String> {
    backup_game_internal(&app, &db, id)
}

#[tauri::command]
fn restore_latest_backup(app: AppHandle, db: State<Db>, id: i64) -> Result<(), String> {
    let (name, configured_source, configured_backup, working_directory, common_backup) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT g.name, g.save_source_path, g.backup_path, g.working_directory, s.common_backup_path FROM games g, settings s WHERE g.id=?1 AND s.id=1",
            [id],
            |row| Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
            )),
        )
        .map_err(|e| e.to_string())?
    };

    let source = find_save_source(&name, configured_source.as_deref(), working_directory.as_deref())
        .ok_or("Choose the game's save folder first.")?;

    let backup_root = resolve_game_backup_dir(&app, &name, configured_backup.as_deref(), common_backup.as_deref());
    if !backup_root.exists() {
        return Err("No backup has been created yet.".into());
    }

    let subdirs: Vec<_> = fs::read_dir(&backup_root)
        .map_err(|_| "No backup has been created yet.")?
        .flatten()
        .filter(|entry| entry.path().is_dir())
        .collect();

    let restore_from = if !subdirs.is_empty() && subdirs.iter().any(|d| d.file_name().to_string_lossy().contains('_')) {
        subdirs.into_iter().max_by_key(|e| e.file_name()).unwrap().path()
    } else {
        backup_root
    };

    copy_directory(&restore_from, Path::new(&source)).map_err(|e| e.to_string())
}

enum GameProcess {
    Child(std::process::Child),
    #[cfg(windows)]
    Elevated(usize),
}

impl GameProcess {
    fn wait(self) {
        match self {
            Self::Child(mut child) => {
                let _ = child.wait();
            }
            #[cfg(windows)]
            Self::Elevated(handle) => unsafe {
                let handle = windows::Win32::Foundation::HANDLE(handle as _);
                WaitForSingleObject(handle, INFINITE);
                let _ = CloseHandle(handle);
            },
        }
    }
}

#[cfg(windows)]
fn process_id(process: &GameProcess) -> u32 {
    let handle = match process {
        GameProcess::Child(child) => child.as_raw_handle() as *mut std::ffi::c_void,
        GameProcess::Elevated(value) => *value as *mut std::ffi::c_void,
    };
    unsafe { windows::Win32::System::Threading::GetProcessId(windows::Win32::Foundation::HANDLE(handle)) }
}

#[cfg(windows)]
fn bring_window_to_front(window: windows::Win32::Foundation::HWND) {
    unsafe {
        let _ = AllowSetForegroundWindow(0xFFFFFFFF); // ASFW_ANY
        let _ = ShowWindow(window, SW_RESTORE);
        let _ = ShowWindow(window, SW_SHOW);
        let _ = BringWindowToTop(window);
        let _ = SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        let _ = SetWindowPos(window, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        let _ = SetForegroundWindow(window);
    }
}

#[cfg(windows)]
unsafe extern "system" fn enum_game_window(
    window: windows::Win32::Foundation::HWND,
    parameter: windows::Win32::Foundation::LPARAM,
) -> windows::Win32::Foundation::BOOL {
    let state = &mut *(parameter.0 as *mut (Vec<u32>, &mut Option<windows::Win32::Foundation::HWND>));
    let mut window_pid = 0;
    GetWindowThreadProcessId(window, Some(&mut window_pid));
    if window_pid == std::process::id() {
        return windows::Win32::Foundation::BOOL(1);
    }
    if state.0.contains(&window_pid) && IsWindowVisible(window).as_bool() {
        let mut rect = RECT::default();
        let _ = GetWindowRect(window, &mut rect);
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width > 50 && height > 50 {
            *state.1 = Some(window);
            return windows::Win32::Foundation::BOOL(0);
        }
    }
    windows::Win32::Foundation::BOOL(1)
}

#[cfg(windows)]
fn find_visible_game_window(pids: &[u32]) -> Option<windows::Win32::Foundation::HWND> {
    if pids.is_empty() {
        return None;
    }
    let mut found = None;
    unsafe {
        let pid_vec = pids.to_vec();
        let parameter = windows::Win32::Foundation::LPARAM(&mut (pid_vec, &mut found) as *mut _ as isize);
        let _ = EnumWindows(Some(enum_game_window), parameter);
    }
    found
}

#[cfg(windows)]
fn apply_priority(process: &GameProcess, priority: &str) {
    let class = match priority {
        "above_normal" => ABOVE_NORMAL_PRIORITY_CLASS,
        "high" => HIGH_PRIORITY_CLASS,
        _ => NORMAL_PRIORITY_CLASS,
    };
    let handle = match process {
        GameProcess::Child(child) => child.as_raw_handle() as *mut std::ffi::c_void,
        GameProcess::Elevated(value) => *value as *mut std::ffi::c_void,
    };
    unsafe { SetPriorityClass(windows::Win32::Foundation::HANDLE(handle), class).ok(); }
}

#[cfg(windows)]
fn spawn_elevated(
    exe_path: &str,
    working_dir: Option<&str>,
    arguments: Option<&str>,
) -> Result<GameProcess, String> {
    let to_wide = |value: &str| {
        std::ffi::OsStr::new(value)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect::<Vec<u16>>()
    };
    let verb = to_wide("runas");
    let exe = to_wide(exe_path);
    let params = to_wide(arguments.unwrap_or(""));
    let directory = working_dir.map(to_wide);
    let directory_ptr = directory
        .as_ref()
        .map_or(PCWSTR::null(), |value| PCWSTR(value.as_ptr()));
    let mut info = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS,
        lpVerb: PCWSTR(verb.as_ptr()),
        lpFile: PCWSTR(exe.as_ptr()),
        lpParameters: PCWSTR(params.as_ptr()),
        lpDirectory: directory_ptr,
        nShow: 1,
        ..Default::default()
    };

    unsafe {
        ShellExecuteExW(&mut info).map_err(|error| error.to_string())?;
    }
    if info.hProcess.is_invalid() {
        return Err("Windows did not return a process handle".into());
    }
    Ok(GameProcess::Elevated(info.hProcess.0 as usize))
}

#[cfg(windows)]
fn get_steam_running_app_id() -> Option<u32> {
    unsafe {
        let mut hkey = Default::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!("Software\\Valve\\Steam"),
            0,
            KEY_READ,
            &mut hkey,
        ).is_ok() {
            let mut value: u32 = 0;
            let mut value_type = REG_VALUE_TYPE(0);
            let mut size = std::mem::size_of::<u32>() as u32;

            let res = RegQueryValueExW(
                hkey,
                w!("RunningAppID"),
                None,
                Some(&mut value_type),
                Some(&mut value as *mut u32 as *mut u8),
                Some(&mut size),
            );

            let _ = RegCloseKey(hkey);

            if res.is_ok() && value_type == REG_DWORD {
                return Some(value);
            }
        }
    }
    None
}

fn is_any_process_in_directory(sys: &mut sysinfo::System, directory: &str) -> bool {
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All);
    let dir_path = PathBuf::from(directory);
    let dir_canonical = dir_path.canonicalize().unwrap_or(dir_path);
    let dir_str = dir_canonical.to_string_lossy().to_lowercase();

    for (_, proc_) in sys.processes() {
        if let Some(exe_path) = proc_.exe() {
            let exe_str = exe_path.to_string_lossy().to_lowercase();
            if exe_str.starts_with(&dir_str) {
                return true;
            }
        }
        if let Some(cwd) = proc_.cwd() {
            let cwd_str = cwd.to_string_lossy().to_lowercase();
            if cwd_str.starts_with(&dir_str) {
                return true;
            }
        }
    }
    false
}

fn get_pids_in_directory(sys: &mut sysinfo::System, directory: &str) -> Vec<u32> {
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All);
    let dir_path = PathBuf::from(directory);
    let dir_canonical = dir_path.canonicalize().unwrap_or(dir_path);
    let dir_str = dir_canonical.to_string_lossy().to_lowercase();
    let mut pids = Vec::new();

    for (pid, proc_) in sys.processes() {
        let matches_exe = proc_.exe().map_or(false, |e| e.to_string_lossy().to_lowercase().starts_with(&dir_str));
        let matches_cwd = proc_.cwd().map_or(false, |c| c.to_string_lossy().to_lowercase().starts_with(&dir_str));
        if matches_exe || matches_cwd {
            pids.push(pid.as_u32());
        }
    }
    pids
}

fn get_steam_game_pids(sys: &mut sysinfo::System, _app_id: u32, working_dir: Option<&str>) -> Vec<u32> {
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All);
    let mut pids = Vec::new();

    if let Some(wd) = working_dir {
        if !wd.trim().is_empty() {
            pids.extend(get_pids_in_directory(sys, wd));
        }
    }

    if pids.is_empty() {
        let steam_pid = sys.processes().iter().find_map(|(pid, proc_)| {
            if proc_.name().to_string_lossy().to_lowercase().starts_with("steam") {
                Some(*pid)
            } else {
                None
            }
        });

        for (pid, proc_) in sys.processes() {
            let pid_u32 = pid.as_u32();
            if pid_u32 == std::process::id() {
                continue;
            }
            let name_str = proc_.name().to_string_lossy().to_lowercase();
            if name_str.ends_with(".exe") && !name_str.contains("gamefun") && !name_str.contains("explorer") && !name_str.contains("svchost") && !name_str.contains("csrss") && !name_str.contains("taskhost") {
                let is_steam_child = steam_pid.map_or(false, |sp| proc_.parent() == Some(sp));
                let is_in_steamapps = proc_.exe().map_or(false, |e| e.to_string_lossy().to_lowercase().contains("steamapps"));
                if is_steam_child || is_in_steamapps {
                    pids.push(pid_u32);
                }
            }
        }
    }

    pids.sort_unstable();
    pids.dedup();
    pids
}

fn get_process_tree_pids(sys: &mut sysinfo::System, root_pid: u32, exe_path: Option<&str>, working_dir: Option<&str>) -> Vec<u32> {
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All);
    let mut pids = vec![root_pid];

    let dir_str = working_dir
        .map(|d| d.to_string())
        .or_else(|| {
            exe_path.and_then(|p| Path::new(p).parent().map(|d| d.to_string_lossy().to_string()))
        });

    if let Some(ref dir) = dir_str {
        if !dir.trim().is_empty() {
            pids.extend(get_pids_in_directory(sys, dir));
        }
    }

    // Also check for processes with similar executable names (e.g. NTE.exe -> NTE-Win64-Shipping.exe)
    if let Some(exe) = exe_path {
        if let Some(stem) = Path::new(exe).file_stem().and_then(|s| s.to_str()) {
            let stem_lower = stem.to_lowercase();
            for (pid, proc_) in sys.processes() {
                let pid_u32 = pid.as_u32();
                if !pids.contains(&pid_u32) {
                    let proc_name = proc_.name().to_string_lossy().to_lowercase();
                    if proc_name.contains(&stem_lower) && proc_name.ends_with(".exe") && !proc_name.contains("gamefun") {
                        pids.push(pid_u32);
                    }
                }
            }
        }
    }

    let mut found_more = true;
    while found_more {
        found_more = false;
        for (pid, proc_) in sys.processes() {
            let pid_u32 = pid.as_u32();
            if !pids.contains(&pid_u32) {
                if let Some(parent) = proc_.parent() {
                    if pids.contains(&parent.as_u32()) {
                        pids.push(pid_u32);
                        found_more = true;
                    }
                }
            }
        }
    }

    pids.sort_unstable();
    pids.dedup();
    pids
}

fn is_steam_game_running(sys: &mut sysinfo::System, app_id: u32, working_directory: Option<&str>) -> bool {
    #[cfg(windows)]
    if let Some(running_id) = get_steam_running_app_id() {
        if running_id == app_id && running_id != 0 {
            return true;
        }
    }
    if let Some(wd) = working_directory {
        if !wd.trim().is_empty() && is_any_process_in_directory(sys, wd) {
            return true;
        }
    }
    let pids = get_steam_game_pids(sys, app_id, working_directory);
    !pids.is_empty()
}

#[cfg(windows)]
fn launch_steam_uri(uri: &str) -> Result<(), String> {
    let app_id = uri.strip_prefix("steam://run/").ok_or("Invalid Steam game link")?;
    let steam_exe = steam_roots().into_iter().map(|root| root.join("steam.exe")).find(|path| path.exists());
    if let Some(path) = steam_exe {
        let mut child = Command::new(path)
            .arg("-applaunch")
            .arg(app_id)
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .spawn()
            .map_err(|error| error.to_string())?;
        let _ = child.wait();
        return Ok(());
    }

    unsafe {
        let uri_hstring = HSTRING::from(uri);
        let res = ShellExecuteW(
            None,
            w!("open"),
            &uri_hstring,
            None,
            None,
            SW_SHOW,
        );
        if (res.0 as usize) <= 32 {
            return Err("Failed to launch steam URI via ShellExecute".into());
        }
    }
    Ok(())
}

fn split_windows_arguments(input: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut quoted = false;
    let mut backslashes = 0;

    for character in input.chars() {
        match character {
            '\\' => backslashes += 1,
            '"' => {
                current.extend(std::iter::repeat_n('\\', backslashes / 2));
                if backslashes % 2 == 1 {
                    current.push('"');
                } else {
                    quoted = !quoted;
                }
                backslashes = 0;
            }
            c if c.is_whitespace() && !quoted => {
                current.extend(std::iter::repeat_n('\\', backslashes));
                backslashes = 0;
                if !current.is_empty() {
                    args.push(std::mem::take(&mut current));
                }
            }
            c => {
                current.extend(std::iter::repeat_n('\\', backslashes));
                backslashes = 0;
                current.push(c);
            }
        }
    }

    current.extend(std::iter::repeat_n('\\', backslashes));
    if !current.is_empty() {
        args.push(current);
    }
    args
}

#[cfg(windows)]
fn kill_process_by_pid(pid: u32) {
    unsafe {
        if let Ok(handle) = OpenProcess(PROCESS_TERMINATE, false, pid) {
            let _ = TerminateProcess(handle, 1);
            let _ = CloseHandle(handle);
        }
    }
}

fn close_all_running_games(app: &AppHandle, running_games: &RunningGames, db: &State<Db>) {
    let sessions: Vec<ActiveGameSession> = {
        let mut map = match running_games.0.lock() {
            Ok(m) => m,
            Err(_) => return,
        };
        map.drain().map(|(_, session)| session).collect()
    };

    if sessions.is_empty() {
        return;
    }

    let mut sys = sysinfo::System::new_all();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All);

    for session in sessions {
        let elapsed_seconds = session.start_instant.elapsed().as_secs() as i64;
        let elapsed_minutes = elapsed_seconds / 60;
        let end_time = chrono::Local::now().to_rfc3339();

        // 1. Terminate all associated process PIDs
        #[cfg(windows)]
        {
            for pid in &session.process_pids {
                kill_process_by_pid(*pid);
            }
            if let Some(h) = session.process_handle {
                unsafe {
                    let handle = windows::Win32::Foundation::HANDLE(h as _);
                    let _ = TerminateProcess(handle, 1);
                    let _ = CloseHandle(handle);
                }
            }
        }

        // If directory exists, kill remaining processes in folder
        if let Some(ref wd) = session.working_directory {
            let pids = get_pids_in_directory(&mut sys, wd);
            for pid in pids {
                #[cfg(windows)]
                kill_process_by_pid(pid);
            }
        }

        // 2. Perform save backup
        let _ = backup_game_internal(app, db, session.game_id);

        // 3. Record history and playtime in DB
        if let Ok(conn) = db.0.lock() {
            let _ = conn.execute(
                "INSERT INTO history (game_id, start_time, end_time, duration, duration_seconds) VALUES (?1,?2,?3,?4,?5)",
                rusqlite::params![session.game_id, session.start_rfc3339, end_time, elapsed_minutes, elapsed_seconds],
            );
            let _ = conn.execute(
                "INSERT INTO game_sessions (game_id, start_time, end_time, duration_seconds) VALUES (?1, ?2, ?3, ?4)",
                rusqlite::params![session.game_id, session.start_rfc3339, end_time, elapsed_seconds],
            );
            let _ = conn.execute(
                "UPDATE games SET total_playtime = total_playtime + ?1, total_playtime_seconds = total_playtime_seconds + ?2, launch_count = launch_count + 1, last_played = ?3 WHERE id=?4",
                rusqlite::params![elapsed_minutes, elapsed_seconds, end_time, session.game_id],
            );
        }

        app.emit("game-exited", (session.game_id, elapsed_minutes)).ok();
    }

    #[cfg(windows)]
    fps_overlay::stop_fps_overlay();
}

#[tauri::command]
fn exit_app(app: AppHandle, db: State<Db>, running_games: State<RunningGames>) -> Result<(), String> {
    close_all_running_games(&app, &running_games, &db);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.close();
    }
    Ok(())
}

#[tauri::command]
fn launch_game(app: AppHandle, db: State<Db>, running_games: State<RunningGames>, id: i64, administrator: bool) -> Result<(), String> {
    let (exe_path, working_dir, args, name, priority, fps_overlay_enabled, fps_overlay_position) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        let (exe, wd, a, n, p) = conn.query_row(
            "SELECT exe_path, working_directory, launch_arguments, name, priority FROM games WHERE id=?1",
            [id],
            |row| {
                let exe: String = row.get(0)?;
                let wd: Option<String> = row.get(1)?;
                let a: Option<String> = row.get(2)?;
                let n: String = row.get(3)?;
                let p: String = row.get(4).unwrap_or_else(|_| "normal".to_string());
                Ok((exe, wd, a, n, p))
            },
        )
        .map_err(|e| e.to_string())?;

        let (overlay_enabled, overlay_pos) = tuning_engine::get_tuning_settings_internal(&conn, id)
            .map(|t| (t.fps_overlay_enabled, t.fps_overlay_position))
            .unwrap_or((false, Some("top_left".to_string())));

        (exe, wd, a, n, p, overlay_enabled, overlay_pos)
    };

    #[cfg(windows)]
    if exe_path.starts_with("steam://run/") {
        let app_id_str = exe_path.strip_prefix("steam://run/").unwrap_or("0");
        let app_id: u32 = app_id_str.parse().unwrap_or(0);
        
        launch_steam_uri(&exe_path).map_err(|error| {
            app.emit("game-launch-error", LaunchError { game_id: id, message: format!("Couldn't start {} through Steam: {}", name, error) }).ok();
            error
        })?;

        let start = Instant::now();
        let start_time = chrono::Local::now().to_rfc3339();

        let session = ActiveGameSession {
            game_id: id,
            game_name: name.clone(),
            start_instant: start,
            start_rfc3339: start_time.clone(),
            process_pids: Vec::new(),
            process_handle: None,
            is_steam: true,
            steam_app_id: app_id,
            working_directory: working_dir.clone(),
        };

        if let Ok(mut map) = running_games.0.lock() {
            map.insert(id, session);
        }

        let db_conn_path = {
            let conn = db.0.lock().map_err(|e| e.to_string())?;
            conn.path().map(|p| p.to_string())
        };
        let wd_clone = working_dir.clone();
        let running_games_arc = running_games.0.clone();
        let app_clone = app.clone();

        std::thread::spawn(move || {
            app_clone.emit("game-launched", id).ok();

            let mut sys = sysinfo::System::new_all();

            // Phase 1: Wait for game window to appear
            let mut game_started = false;
            let wait_start = Instant::now();

            while wait_start.elapsed().as_secs() < 180 {
                let active_pids = get_steam_game_pids(&mut sys, app_id, wd_clone.as_deref());
                if !active_pids.is_empty() {
                    game_started = true;
                    if let Ok(mut map) = running_games_arc.lock() {
                        if let Some(sess) = map.get_mut(&id) {
                            sess.process_pids = active_pids.clone();
                        }
                    }

                    if fps_overlay_enabled {
                        fps_overlay::start_fps_overlay(active_pids.clone(), fps_overlay_position.clone());
                    }

                    #[cfg(windows)]
                    {
                        if let Some(hwnd) = find_visible_game_window(&active_pids) {
                            bring_window_to_front(hwnd);
                            app_clone.emit("game-window-ready", id).ok();
                            break;
                        }
                    }
                } else if is_steam_game_running(&mut sys, app_id, wd_clone.as_deref()) {
                    game_started = true;
                }
                std::thread::sleep(std::time::Duration::from_millis(250));
            }

            // Phase 2: Monitor running process until exit
            if game_started {
                let mut missing_count = 0;
                loop {
                    std::thread::sleep(std::time::Duration::from_millis(1000));
                    let pids = get_steam_game_pids(&mut sys, app_id, wd_clone.as_deref());
                    if !pids.is_empty() {
                        if let Ok(mut map) = running_games_arc.lock() {
                            if let Some(sess) = map.get_mut(&id) {
                                sess.process_pids = pids;
                            }
                        }
                    }
                    if !is_steam_game_running(&mut sys, app_id, wd_clone.as_deref()) {
                        missing_count += 1;
                        if missing_count >= 3 {
                            break;
                        }
                    } else {
                        missing_count = 0;
                    }
                }
            } else {
                std::thread::sleep(std::time::Duration::from_secs(3));
            }

            // Remove from active running games map
            if let Ok(mut map) = running_games_arc.lock() {
                map.remove(&id);
            }

            let elapsed_seconds = start.elapsed().as_secs() as i64;
            let elapsed_minutes = elapsed_seconds / 60;
            let end_time = chrono::Local::now().to_rfc3339();

            // Auto-backup game save on exit
            if let Some(db_handle) = app_clone.try_state::<Db>() {
                let _ = backup_game_internal(&app_clone, &db_handle, id);
            }

            if let Some(path) = db_conn_path {
                if let Ok(conn) = Connection::open(path) {
                    conn.execute(
                        "INSERT INTO history (game_id, start_time, end_time, duration, duration_seconds) VALUES (?1,?2,?3,?4,?5)",
                        rusqlite::params![id, start_time, end_time, elapsed_minutes, elapsed_seconds],
                    ).ok();
                    conn.execute(
                        "INSERT INTO game_sessions (game_id, start_time, end_time, duration_seconds) VALUES (?1, ?2, ?3, ?4)",
                        rusqlite::params![id, start_time, end_time, elapsed_seconds],
                    ).ok();
                    conn.execute(
                        "UPDATE games SET total_playtime = total_playtime + ?1, total_playtime_seconds = total_playtime_seconds + ?2, launch_count = launch_count + 1, last_played = ?3 WHERE id=?4",
                        rusqlite::params![elapsed_minutes, elapsed_seconds, end_time, id],
                    ).ok();
                }
            }

            if fps_overlay_enabled {
                fps_overlay::stop_fps_overlay();
            }

            // Seamlessly restore GameFun launcher window back to display
            if let Some(main_win) = app_clone.get_webview_window("main") {
                let _ = main_win.unminimize();
                let _ = main_win.show();
                let _ = main_win.set_focus();
            }

            app_clone.emit("game-exited", (id, elapsed_minutes)).ok();
        });

        return Ok(());
    }

    let mut cmd = Command::new(&exe_path);
    if let Some(wd) = &working_dir {
        if !wd.trim().is_empty() {
            cmd.current_dir(wd);
        }
    }
    if let Some(a) = &args {
        if !a.trim().is_empty() {
            for part in split_windows_arguments(a) {
                cmd.arg(part);
            }
        }
    }

    #[cfg(windows)]
    let spawn_result = if administrator {
        spawn_elevated(&exe_path, working_dir.as_deref(), args.as_deref())
            .map_err(std::io::Error::other)
    } else {
        cmd.spawn().map(GameProcess::Child)
    };
    #[cfg(not(windows))]
    let spawn_result = cmd.spawn().map(GameProcess::Child);

    let child = match spawn_result {
        Ok(process) => process,
        Err(e) => {
            app.emit(
                "game-launch-error",
                LaunchError {
                    game_id: id,
                    message: format!("Couldn't start {}: {}", name, e),
                },
            )
            .ok();
            return Err(e.to_string());
        }
    };

    #[cfg(windows)]
    apply_priority(&child, &priority);

    let db_conn_path = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        conn.path().map(|p| p.to_string())
    };

    #[cfg(windows)]
    let process_pid = process_id(&child);

    let start = Instant::now();
    let start_time = chrono::Local::now().to_rfc3339();

    #[cfg(windows)]
    let (pids, process_handle) = match &child {
        GameProcess::Child(c) => (vec![c.id()], None),
        GameProcess::Elevated(h) => (vec![process_pid], Some(*h)),
    };
    #[cfg(not(windows))]
    let (pids, process_handle) = (vec![child.id()], None);

    let session = ActiveGameSession {
        game_id: id,
        game_name: name,
        start_instant: start,
        start_rfc3339: start_time.clone(),
        process_pids: pids,
        process_handle,
        is_steam: false,
        steam_app_id: 0,
        working_directory: working_dir.clone(),
    };

    if let Ok(mut map) = running_games.0.lock() {
        map.insert(id, session);
    }

    let running_games_arc = running_games.0.clone();
    let app_clone = app.clone();
    let exe_path_clone = exe_path.clone();
    let working_dir_clone = working_dir.clone();

    std::thread::spawn(move || {
        app_clone.emit("game-launched", id).ok();

        let mut sys = sysinfo::System::new_all();

        // Wait until the game's actual window appears to bring it to the front
        #[cfg(windows)]
        {
            let wait_start = Instant::now();
            while wait_start.elapsed().as_secs() < 180 {
                let active_pids = get_process_tree_pids(&mut sys, process_pid, Some(&exe_path_clone), working_dir_clone.as_deref());
                if let Ok(mut map) = running_games_arc.lock() {
                    if let Some(sess) = map.get_mut(&id) {
                        sess.process_pids = active_pids.clone();
                    }
                }
                if fps_overlay_enabled {
                    fps_overlay::start_fps_overlay(active_pids.clone(), fps_overlay_position.clone());
                }
                if let Some(hwnd) = find_visible_game_window(&active_pids) {
                    bring_window_to_front(hwnd);
                    app_clone.emit("game-window-ready", id).ok();
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(200));
            }
        }

        child.wait(); // unblocks if direct launcher or process exits

        // If launcher exited but child/game process is still running (e.g. NTE, Unreal/Unity launcher bootstrap)
        let mut missing_count = 0;
        loop {
            let active_pids = get_process_tree_pids(&mut sys, process_pid, Some(&exe_path_clone), working_dir_clone.as_deref());
            if !active_pids.is_empty() {
                if let Ok(mut map) = running_games_arc.lock() {
                    if let Some(sess) = map.get_mut(&id) {
                        sess.process_pids = active_pids.clone();
                    }
                }
                missing_count = 0;
            } else {
                missing_count += 1;
                if missing_count >= 3 {
                    break;
                }
            }
            std::thread::sleep(std::time::Duration::from_millis(1000));
        }

        // Remove from active running games map
        if let Ok(mut map) = running_games_arc.lock() {
            map.remove(&id);
        }

        let elapsed_seconds = start.elapsed().as_secs() as i64;
        let elapsed_minutes = elapsed_seconds / 60;
        let end_time = chrono::Local::now().to_rfc3339();

        // Auto-backup save on exit
        if let Some(db_handle) = app_clone.try_state::<Db>() {
            let _ = backup_game_internal(&app_clone, &db_handle, id);
        }

        if let Some(path) = db_conn_path {
            if let Ok(conn) = Connection::open(path) {
                conn.execute(
                    "INSERT INTO history (game_id, start_time, end_time, duration, duration_seconds) VALUES (?1,?2,?3,?4,?5)",
                    rusqlite::params![id, start_time, end_time, elapsed_minutes, elapsed_seconds],
                )
                .ok();
                conn.execute(
                    "INSERT INTO game_sessions (game_id, start_time, end_time, duration_seconds) VALUES (?1, ?2, ?3, ?4)",
                    rusqlite::params![id, start_time, end_time, elapsed_seconds],
                )
                .ok();
                conn.execute(
                    "UPDATE games SET total_playtime = total_playtime + ?1, total_playtime_seconds = total_playtime_seconds + ?2, launch_count = launch_count + 1, last_played = ?3 WHERE id=?4",
                    rusqlite::params![elapsed_minutes, elapsed_seconds, end_time, id],
                )
                .ok();
            }
        }

        if fps_overlay_enabled {
            fps_overlay::stop_fps_overlay();
        }

        // Seamlessly restore GameFun launcher window back to display
        if let Some(main_win) = app_clone.get_webview_window("main") {
            let _ = main_win.unminimize();
            let _ = main_win.show();
            let _ = main_win.set_focus();
        }

        app_clone.emit("game-exited", (id, elapsed_minutes)).ok();
    });

    Ok(())
}

fn to_base64(data: &[u8]) -> String {
    const CHARSET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut result = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0];
        let b1 = if chunk.len() > 1 { chunk[1] } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] } else { 0 };

        result.push(CHARSET[(b0 >> 2) as usize] as char);
        result.push(CHARSET[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);

        if chunk.len() > 1 {
            result.push(CHARSET[(((b1 & 0x0F) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            result.push('=');
        }

        if chunk.len() > 2 {
            result.push(CHARSET[(b2 & 0x3F) as usize] as char);
        } else {
            result.push('=');
        }
    }
    result
}

#[tauri::command]
fn read_audio_file_as_data_url(path: String) -> Result<String, String> {
    let path_buf = PathBuf::from(&path);
    if !path_buf.exists() {
        return Err(format!("File not found: {}", path));
    }
    let bytes = fs::read(&path_buf).map_err(|e| format!("Failed to read audio file: {}", e))?;
    let ext = path_buf.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    let mime = match ext.as_str() {
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "flac" => "audio/flac",
        "m4a" | "aac" => "audio/mp4",
        _ => "audio/mpeg",
    };
    let b64 = to_base64(&bytes);
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command]
fn get_hardware_info(force_refresh: Option<bool>) -> Result<hardware_detector::HardwareInfo, String> {
    Ok(hardware_detector::detect_hardware(force_refresh.unwrap_or(false)))
}

#[tauri::command]
fn get_game_tuning_settings(db: State<Db>, game_id: i64) -> Result<Option<tuning_engine::GameTuningSettings>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    Ok(tuning_engine::get_tuning_settings_internal(&conn, game_id))
}

#[tauri::command]
fn save_game_tuning_settings(db: State<Db>, settings: tuning_engine::GameTuningSettings) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tuning_engine::save_tuning_settings_internal(&conn, &settings)
}

#[tauri::command]
fn get_game_tuning_history(db: State<Db>, game_id: i64) -> Result<Vec<tuning_engine::TuningHistoryRow>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT id, game_id, profile_used, target_fps, previous_settings, new_settings, timestamp, rollback_available
         FROM game_tuning_history WHERE game_id = ?1 ORDER BY id DESC LIMIT 50"
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map(rusqlite::params![game_id], |row| {
        let rb: i64 = row.get(7).unwrap_or(1);
        Ok(tuning_engine::TuningHistoryRow {
            id: row.get(0)?,
            game_id: row.get(1)?,
            profile_used: row.get(2)?,
            target_fps: row.get(3)?,
            previous_settings: row.get(4)?,
            new_settings: row.get(5)?,
            timestamp: row.get(6)?,
            rollback_available: rb == 1,
        })
    }).map_err(|e| e.to_string())?;

    let mut result = Vec::new();
    for r in rows {
        if let Ok(item) = r {
            result.push(item);
        }
    }
    Ok(result)
}

#[tauri::command]
fn record_tuning_history(
    db: State<Db>,
    game_id: i64,
    profile_used: String,
    target_fps: i64,
    previous_settings: String,
    new_settings: String,
) -> Result<i64, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let now = chrono::Local::now().to_rfc3339();
    conn.execute(
        "INSERT INTO game_tuning_history (game_id, profile_used, target_fps, previous_settings, new_settings, timestamp, rollback_available)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)",
        rusqlite::params![game_id, profile_used, target_fps, previous_settings, new_settings, now],
    ).map_err(|e| e.to_string())?;
    Ok(conn.last_insert_rowid())
}

#[tauri::command]
fn read_game_config_file(target_path: String) -> Result<tuning_engine::ConfigReadResult, String> {
    Ok(tuning_engine::read_game_config_internal(&target_path))
}

#[tauri::command]
fn write_game_config_file(
    app: AppHandle,
    game_name: String,
    target_path: String,
    content: String,
    backup_first: bool,
) -> Result<tuning_engine::ConfigWriteResult, String> {
    Ok(tuning_engine::write_game_config_internal(&app, &game_name, &target_path, &content, backup_first))
}

#[tauri::command]
fn restore_game_config_backup(backup_file_path: String, target_path: String) -> Result<(), String> {
    tuning_engine::restore_config_backup_internal(&backup_file_path, &target_path)
}

#[tauri::command]
fn get_tuning_backups(app: AppHandle, game_id: i64, game_name: String) -> Result<Vec<tuning_engine::ConfigBackupEntry>, String> {
    Ok(tuning_engine::get_tuning_backups_internal(&app, game_id, &game_name))
}

#[tauri::command]
fn launch_gpu_control_panel() -> Result<String, String> {
    tuning_engine::open_gpu_control_panel_internal()
}

#[tauri::command]
fn toggle_fps_overlay(enable: bool, position: Option<String>) -> Result<bool, String> {
    if enable {
        fps_overlay::start_fps_overlay(Vec::new(), position);
    } else {
        fps_overlay::stop_fps_overlay();
    }
    Ok(enable)
}

#[tauri::command]
fn is_fps_overlay_running() -> Result<bool, String> {
    Ok(fps_overlay::is_fps_overlay_active())
}

#[tauri::command]
fn get_fps_tracker_diagnostics() -> Result<fps_overlay::FpsTrackerDiagnostics, String> {
    Ok(fps_overlay::get_diagnostics())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let handle = app.handle();
            let app_dir = handle
                .path()
                .app_data_dir()
                .expect("could not resolve app data dir");
            std::fs::create_dir_all(&app_dir).ok();
            let db_path = app_dir.join("gamefun.db");
            let conn = Connection::open(db_path).expect("failed to open database");
            init_db(&conn);
            app.manage(Db(Mutex::new(conn)));
            app.manage(RunningGames(Arc::new(Mutex::new(HashMap::new()))));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                let app = window.app_handle();
                if let (Some(running), Some(db)) = (app.try_state::<RunningGames>(), app.try_state::<Db>()) {
                    close_all_running_games(&app, &running, &db);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_games,
            add_game,
            update_game,
            delete_game,
            toggle_favorite,
            get_history,
            clear_history,
            delete_history_item,
            get_active_sessions,
            get_profile,
            save_profile,
            get_settings,
            save_settings,
            detect_launchers,
            launch_store,
            launch_store_big_picture,
            scan_steam_library,
            scan_all_launchers,
            scan_all_launchers_detailed,
            search_online_games,
            get_game_details_online,
            get_provider_diagnostics,
            add_discovered_game,
            open_url_external,
            get_steam_profile_data,
            fetch_online_artwork,
            fetch_game_tags,
            update_game_tags,
            get_save_status,
            backup_game,
            restore_latest_backup,
            launch_game,
            check_internet_connectivity,
            search_epic_games,
            read_audio_file_as_data_url,
            exit_app,
            get_hardware_info,
            get_game_tuning_settings,
            save_game_tuning_settings,
            get_game_tuning_history,
            record_tuning_history,
            read_game_config_file,
            write_game_config_file,
            restore_game_config_backup,
            get_tuning_backups,
            launch_gpu_control_panel,
            toggle_fps_overlay,
            is_fps_overlay_running,
            get_fps_tracker_diagnostics,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
