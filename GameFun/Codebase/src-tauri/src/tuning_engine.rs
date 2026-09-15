use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

use crate::hardware_detector::{detect_hardware, GpuVendor};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct GameTuningSettings {
    pub id: Option<i64>,
    pub game_id: i64,
    // Universal launch & process settings
    pub fps_limit: Option<i64>,            // 0 = unlimited, 30, 40, 60, 72, 90, 120, 144, etc.
    pub process_priority: String,          // "normal", "above_normal", "high"
    pub cpu_affinity_mode: String,        // "all_cores", "performance_cores", "custom"
    pub cpu_affinity_mask: Option<i64>,    // bitmask of allowed CPU cores
    pub custom_launch_args: Option<String>,
    pub custom_working_dir: Option<String>,
    pub run_as_admin: bool,
    pub window_mode_override: Option<String>, // "default", "fullscreen", "borderless", "windowed"
    pub power_plan: Option<String>,        // "default", "high_performance", "ultimate_performance"
    // Driver-level settings (vendor aware)
    pub driver_vsync: Option<String>,      // "default", "on", "off", "adaptive"
    pub driver_latency_mode: Option<String>, // NVIDIA: "off"/"on"/"ultra" | AMD: "anti_lag"/"chill"
    pub driver_power_mode: Option<String>, // NVIDIA: "optimal"/"max_perf"
    pub driver_texture_filtering: Option<String>, // "quality", "performance", "high_quality"
    pub shader_cache_mode: Option<String>, // "default", "unlimited", "driver"
    // Optimization state
    pub active_profile: Option<String>,    // "quality", "balanced", "performance", "custom"
    pub target_fps: Option<i64>,           // target FPS for optimization (60, 120, etc.)
    pub fps_overlay_enabled: bool,         // In-Game FPS overlay tracker
    pub fps_overlay_position: Option<String>, // "top_left", "top_right", "bottom_left", "bottom_right", "top_center"
    pub last_optimized_at: Option<String>,
    pub custom_settings_json: Option<String>, // game-specific config overrides JSON
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TuningHistoryRow {
    pub id: i64,
    pub game_id: i64,
    pub profile_used: String,
    pub target_fps: i64,
    pub previous_settings: String, // JSON
    pub new_settings: String,      // JSON
    pub timestamp: String,
    pub rollback_available: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ConfigBackupEntry {
    pub backup_id: String,
    pub game_id: i64,
    pub game_name: String,
    pub file_name: String,
    pub file_path: String,
    pub backup_file_path: String,
    pub timestamp: String,
    pub size_bytes: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ConfigReadResult {
    pub success: bool,
    pub path: String,
    pub content: String,
    pub error_message: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ConfigWriteResult {
    pub success: bool,
    pub backup_created: bool,
    pub backup_path: Option<String>,
    pub error_message: Option<String>,
}

#[allow(dead_code)]
pub fn init_tuning_tables(conn: &Connection) {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS game_tuning (
            game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
            fps_limit INTEGER DEFAULT 0,
            process_priority TEXT DEFAULT 'normal',
            cpu_affinity_mode TEXT DEFAULT 'all_cores',
            cpu_affinity_mask INTEGER,
            custom_launch_args TEXT,
            custom_working_dir TEXT,
            run_as_admin INTEGER DEFAULT 0,
            window_mode_override TEXT DEFAULT 'default',
            power_plan TEXT DEFAULT 'default',
            driver_vsync TEXT DEFAULT 'default',
            driver_latency_mode TEXT DEFAULT 'default',
            driver_power_mode TEXT DEFAULT 'default',
            driver_texture_filtering TEXT DEFAULT 'default',
            shader_cache_mode TEXT DEFAULT 'default',
            active_profile TEXT DEFAULT 'balanced',
            target_fps INTEGER DEFAULT 60,
            fps_overlay_enabled INTEGER DEFAULT 0,
            fps_overlay_position TEXT DEFAULT 'top_left',
            last_optimized_at TEXT,
            custom_settings_json TEXT DEFAULT '{}'
        );

        CREATE TABLE IF NOT EXISTS game_tuning_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
            profile_used TEXT NOT NULL,
            target_fps INTEGER DEFAULT 60,
            previous_settings TEXT NOT NULL,
            new_settings TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            rollback_available INTEGER DEFAULT 1
        );
        ",
    )
    .expect("failed to create game_tuning tables");

    // Migration in case table already existed without these columns
    let _ = conn.execute("ALTER TABLE game_tuning ADD COLUMN fps_overlay_enabled INTEGER DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE game_tuning ADD COLUMN fps_overlay_position TEXT DEFAULT 'top_left'", []);
}

pub fn get_tuning_settings_internal(conn: &Connection, game_id: i64) -> Option<GameTuningSettings> {
    let mut stmt = conn
        .prepare(
            "SELECT game_id, fps_limit, process_priority, cpu_affinity_mode, cpu_affinity_mask,
                    custom_launch_args, custom_working_dir, run_as_admin, window_mode_override,
                    power_plan, driver_vsync, driver_latency_mode, driver_power_mode,
                    driver_texture_filtering, shader_cache_mode, active_profile, target_fps,
                    fps_overlay_enabled, fps_overlay_position, last_optimized_at, custom_settings_json
             FROM game_tuning WHERE game_id = ?1",
        )
        .ok()?;

    let row = stmt
        .query_row(params![game_id], |row| {
            let run_admin_int: i64 = row.get(7).unwrap_or(0);
            let fps_overlay_int: i64 = row.get(17).unwrap_or(0);
            Ok(GameTuningSettings {
                id: None,
                game_id: row.get(0)?,
                fps_limit: row.get(1)?,
                process_priority: row.get(2)?,
                cpu_affinity_mode: row.get(3)?,
                cpu_affinity_mask: row.get(4)?,
                custom_launch_args: row.get(5)?,
                custom_working_dir: row.get(6)?,
                run_as_admin: run_admin_int == 1,
                window_mode_override: row.get(8)?,
                power_plan: row.get(9)?,
                driver_vsync: row.get(10)?,
                driver_latency_mode: row.get(11)?,
                driver_power_mode: row.get(12)?,
                driver_texture_filtering: row.get(13)?,
                shader_cache_mode: row.get(14)?,
                active_profile: row.get(15)?,
                target_fps: row.get(16)?,
                fps_overlay_enabled: fps_overlay_int == 1,
                fps_overlay_position: row.get(18).ok(),
                last_optimized_at: row.get(19)?,
                custom_settings_json: row.get(20)?,
            })
        })
        .ok();

    row
}

pub fn save_tuning_settings_internal(
    conn: &Connection,
    settings: &GameTuningSettings,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO game_tuning (
            game_id, fps_limit, process_priority, cpu_affinity_mode, cpu_affinity_mask,
            custom_launch_args, custom_working_dir, run_as_admin, window_mode_override,
            power_plan, driver_vsync, driver_latency_mode, driver_power_mode,
            driver_texture_filtering, shader_cache_mode, active_profile, target_fps,
            fps_overlay_enabled, fps_overlay_position, last_optimized_at, custom_settings_json
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)
        ON CONFLICT(game_id) DO UPDATE SET
            fps_limit = excluded.fps_limit,
            process_priority = excluded.process_priority,
            cpu_affinity_mode = excluded.cpu_affinity_mode,
            cpu_affinity_mask = excluded.cpu_affinity_mask,
            custom_launch_args = excluded.custom_launch_args,
            custom_working_dir = excluded.custom_working_dir,
            run_as_admin = excluded.run_as_admin,
            window_mode_override = excluded.window_mode_override,
            power_plan = excluded.power_plan,
            driver_vsync = excluded.driver_vsync,
            driver_latency_mode = excluded.driver_latency_mode,
            driver_power_mode = excluded.driver_power_mode,
            driver_texture_filtering = excluded.driver_texture_filtering,
            shader_cache_mode = excluded.shader_cache_mode,
            active_profile = excluded.active_profile,
            target_fps = excluded.target_fps,
            fps_overlay_enabled = excluded.fps_overlay_enabled,
            fps_overlay_position = excluded.fps_overlay_position,
            last_optimized_at = excluded.last_optimized_at,
            custom_settings_json = excluded.custom_settings_json",
        params![
            settings.game_id,
            settings.fps_limit.unwrap_or(0),
            settings.process_priority,
            settings.cpu_affinity_mode,
            settings.cpu_affinity_mask,
            settings.custom_launch_args,
            settings.custom_working_dir,
            if settings.run_as_admin { 1 } else { 0 },
            settings.window_mode_override,
            settings.power_plan,
            settings.driver_vsync,
            settings.driver_latency_mode,
            settings.driver_power_mode,
            settings.driver_texture_filtering,
            settings.shader_cache_mode,
            settings.active_profile,
            settings.target_fps.unwrap_or(60),
            if settings.fps_overlay_enabled { 1 } else { 0 },
            settings.fps_overlay_position.as_deref().unwrap_or("top_left"),
            settings.last_optimized_at,
            settings.custom_settings_json.as_deref().unwrap_or("{}"),
        ],
    )
    .map_err(|e| format!("Failed to save tuning settings: {}", e))?;

    Ok(())
}

fn resolve_tuning_backup_root(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("game-tuning-backups")
}

pub fn get_tuning_backups_internal(
    app: &AppHandle,
    game_id: i64,
    game_name: &str,
) -> Vec<ConfigBackupEntry> {
    let mut entries = Vec::new();
    let sanitized = game_name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '_' { c } else { '_' })
        .collect::<String>();
    let backup_dir = resolve_tuning_backup_root(app).join(&sanitized);

    if !backup_dir.is_dir() {
        return entries;
    }

    if let Ok(read_dir) = fs::read_dir(&backup_dir) {
        for item in read_dir.flatten() {
            let path = item.path();
            if path.is_file() {
                let file_name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_string();
                let size_bytes = item.metadata().map(|m| m.len()).unwrap_or(0);
                let backup_id = file_name.clone();

                // Extract timestamp from file name format: tuning_2026-09-02T19-00-00_settings.ini
                let timestamp = if file_name.starts_with("backup_") {
                    file_name
                        .replace("backup_", "")
                        .split('_')
                        .next()
                        .unwrap_or("")
                        .replace('-', ":")
                } else {
                    chrono::Local::now().to_rfc3339()
                };

                entries.push(ConfigBackupEntry {
                    backup_id,
                    game_id,
                    game_name: game_name.to_string(),
                    file_name,
                    file_path: "".to_string(),
                    backup_file_path: path.to_string_lossy().to_string(),
                    timestamp,
                    size_bytes,
                });
            }
        }
    }

    entries.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    entries
}

pub fn create_file_backup(
    app: &AppHandle,
    game_name: &str,
    target_path: &Path,
) -> Result<PathBuf, String> {
    let sanitized = game_name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '_' { c } else { '_' })
        .collect::<String>();
    let backup_dir = resolve_tuning_backup_root(app).join(&sanitized);
    fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Failed to create backup directory: {}", e))?;

    let file_stem = target_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("config");
    let now_str = chrono::Local::now().format("%Y%m%d_%H%M%S").to_string();
    let backup_file_name = format!("backup_{}_{}", now_str, file_stem);
    let backup_file_path = backup_dir.join(backup_file_name);

    if target_path.exists() {
        fs::copy(target_path, &backup_file_path)
            .map_err(|e| format!("Failed to copy configuration for backup: {}", e))?;
    }

    Ok(backup_file_path)
}

pub fn read_game_config_internal(target_path_str: &str) -> ConfigReadResult {
    let path = PathBuf::from(target_path_str);
    if !path.exists() {
        return ConfigReadResult {
            success: false,
            path: target_path_str.to_string(),
            content: String::new(),
            error_message: Some(format!("Configuration file not found at: {}", target_path_str)),
        };
    }

    match fs::read_to_string(&path) {
        Ok(content) => ConfigReadResult {
            success: true,
            path: target_path_str.to_string(),
            content,
            error_message: None,
        },
        Err(err) => ConfigReadResult {
            success: false,
            path: target_path_str.to_string(),
            content: String::new(),
            error_message: Some(format!("Failed to read file: {}", err)),
        },
    }
}

pub fn write_game_config_internal(
    app: &AppHandle,
    game_name: &str,
    target_path_str: &str,
    content: &str,
    backup_first: bool,
) -> ConfigWriteResult {
    let target_path = PathBuf::from(target_path_str);

    let mut backup_path_str = None;
    if backup_first && target_path.exists() {
        match create_file_backup(app, game_name, &target_path) {
            Ok(p) => backup_path_str = Some(p.to_string_lossy().to_string()),
            Err(e) => {
                return ConfigWriteResult {
                    success: false,
                    backup_created: false,
                    backup_path: None,
                    error_message: Some(format!("Pre-write backup failed: {}", e)),
                };
            }
        }
    }

    if let Some(parent) = target_path.parent() {
        if let Err(e) = fs::create_dir_all(parent) {
            return ConfigWriteResult {
                success: false,
                backup_created: backup_path_str.is_some(),
                backup_path: backup_path_str,
                error_message: Some(format!("Failed to create parent folder: {}", e)),
            };
        }
    }

    match fs::write(&target_path, content) {
        Ok(_) => ConfigWriteResult {
            success: true,
            backup_created: backup_path_str.is_some(),
            backup_path: backup_path_str,
            error_message: None,
        },
        Err(e) => ConfigWriteResult {
            success: false,
            backup_created: backup_path_str.is_some(),
            backup_path: backup_path_str,
            error_message: Some(format!("Failed to write configuration: {}", e)),
        },
    }
}

pub fn restore_config_backup_internal(
    backup_file_path: &str,
    target_path_str: &str,
) -> Result<(), String> {
    let backup_path = PathBuf::from(backup_file_path);
    let target_path = PathBuf::from(target_path_str);

    if !backup_path.exists() {
        return Err(format!("Backup snapshot not found: {}", backup_file_path));
    }

    if let Some(parent) = target_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create target folder: {}", e))?;
    }

    fs::copy(&backup_path, &target_path)
        .map_err(|e| format!("Failed to restore backup snapshot: {}", e))?;

    Ok(())
}

pub fn open_gpu_control_panel_internal() -> Result<String, String> {
    let hw = detect_hardware(false);

    #[cfg(windows)]
    {
        match hw.primary_gpu.vendor {
            GpuVendor::Nvidia => {
                // Try standard NVIDIA Control Panel paths
                let paths = [
                    "C:\\Program Files\\NVIDIA Corporation\\Control Panel Client\\nvcplui.exe",
                    "C:\\Windows\\System32\\nvcplui.exe",
                ];
                for path in &paths {
                    if Path::new(path).exists() {
                        if Command::new(path).spawn().is_ok() {
                            return Ok("NVIDIA Control Panel opened.".to_string());
                        }
                    }
                }
                // Fallback to ShellExecute or Windows Settings
                if Command::new("nvcplui.exe").spawn().is_ok() {
                    return Ok("NVIDIA Control Panel opened.".to_string());
                }
            }
            GpuVendor::Amd => {
                // Try AMD Radeon Software / Adrenalin paths
                let paths = [
                    "C:\\Program Files\\AMD\\CNext\\CNext\\RadeonSoftware.exe",
                    "C:\\Program Files\\AMD\\CNext\\CNext\\RadeonSettings.exe",
                ];
                for path in &paths {
                    if Path::new(path).exists() {
                        if Command::new(path).spawn().is_ok() {
                            return Ok("AMD Radeon Software opened.".to_string());
                        }
                    }
                }
                if Command::new("RadeonSoftware.exe").spawn().is_ok() {
                    return Ok("AMD Radeon Software opened.".to_string());
                }
            }
            GpuVendor::Intel => {
                // Intel Graphics Command Center or Arc Control
                let paths = [
                    "C:\\Program Files\\Intel\\Intel Graphics Command Center\\IGCC.exe",
                    "C:\\Program Files\\Intel\\ArcControl\\ArcControl.exe",
                ];
                for path in &paths {
                    if Path::new(path).exists() {
                        if Command::new(path).spawn().is_ok() {
                            return Ok("Intel Graphics Command Center opened.".to_string());
                        }
                    }
                }
            }
            GpuVendor::Unknown => {}
        }

        // Universal Windows Graphics Settings fallback
        if Command::new("explorer.exe")
            .arg("ms-settings:display-advancedgraphics")
            .spawn()
            .is_ok()
        {
            return Ok("Windows Graphics Settings opened.".to_string());
        }
    }

    Err("Could not automatically launch GPU Control Panel on this system.".to_string())
}
