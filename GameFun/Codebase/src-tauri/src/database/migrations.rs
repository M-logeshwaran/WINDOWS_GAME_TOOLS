use rusqlite::{params, Connection, Result};
use crate::store_providers::to_canonical_game_id;

fn column_exists(conn: &Connection, table: &str, column: &str) -> bool {
    let query = format!("PRAGMA table_info({})", table);
    if let Ok(mut stmt) = conn.prepare(&query) {
        if let Ok(rows) = stmt.query_map([], |row| row.get::<_, String>(1)) {
            for col in rows.flatten() {
                if col.eq_ignore_ascii_case(column) {
                    return true;
                }
            }
        }
    }
    false
}

fn add_column_if_missing(conn: &Connection, table: &str, column: &str, col_def: &str) -> Result<()> {
    if !column_exists(conn, table, column) {
        let sql = format!("ALTER TABLE {} ADD COLUMN {} {}", table, column, col_def);
        conn.execute(&sql, [])?;
    }
    Ok(())
}

pub fn run_migrations(conn: &Connection) -> Result<(), String> {
    let current_version: i32 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|e| format!("Failed to read user_version: {}", e))?;

    // Migration 1: Base Tables
    if current_version < 1 {
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS games (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                exe_path TEXT NOT NULL,
                working_directory TEXT,
                launch_arguments TEXT,
                cover_path TEXT,
                wallpaper_path TEXT,
                logo_path TEXT,
                favorite INTEGER DEFAULT 0,
                created_at TEXT,
                last_played TEXT,
                total_playtime INTEGER DEFAULT 0,
                launch_count INTEGER DEFAULT 0,
                priority TEXT DEFAULT 'normal',
                save_source_path TEXT,
                backup_path TEXT
            );

            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
                start_time TEXT,
                end_time TEXT,
                duration INTEGER
            );

            CREATE TABLE IF NOT EXISTS profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                username TEXT DEFAULT 'Player',
                display_name TEXT DEFAULT 'Player',
                bio TEXT DEFAULT '',
                profile_image TEXT,
                favorite_game INTEGER
            );

            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                theme TEXT,
                accent_color TEXT,
                animation_settings TEXT,
                sound_settings TEXT,
                controller_settings TEXT
            );
            ",
        )
        .map_err(|e| format!("Migration v1 failed: {}", e))?;

        conn.execute("PRAGMA user_version = 1", [])
            .map_err(|e| e.to_string())?;
    }

    // Migration 2: Playtime Precision
    if current_version < 2 {
        add_column_if_missing(conn, "games", "total_playtime_seconds", "INTEGER DEFAULT 0")
            .map_err(|e| format!("Migration v2 failed on games: {}", e))?;
        add_column_if_missing(conn, "history", "duration_seconds", "INTEGER DEFAULT 0")
            .map_err(|e| format!("Migration v2 failed on history: {}", e))?;

        conn.execute(
            "UPDATE games SET total_playtime_seconds = total_playtime * 60 WHERE total_playtime_seconds = 0 AND total_playtime > 0",
            [],
        ).ok();
        conn.execute(
            "UPDATE history SET duration_seconds = duration * 60 WHERE duration_seconds = 0 AND duration > 0",
            [],
        ).ok();

        conn.execute("PRAGMA user_version = 2", [])
            .map_err(|e| e.to_string())?;
    }

    // Migration 3: Extended Store & Display Settings
    if current_version < 3 {
        // Profile extensions
        add_column_if_missing(conn, "profile", "banner_image", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "profile", "profile_theme", "TEXT DEFAULT 'default'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "profile", "steam_id", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "profile", "steam_connected", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;

        // Game extensions
        add_column_if_missing(conn, "games", "category", "TEXT DEFAULT 'Uncategorized'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "tags", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "backup_mode", "TEXT DEFAULT 'default'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "canonical_game_id", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "store_id", "TEXT DEFAULT 'custom'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "store_game_id", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "install_status", "TEXT DEFAULT 'installed'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "price_info", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "developer", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "publisher", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "release_date", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "games", "description", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;

        // Settings extensions
        add_column_if_missing(conn, "settings", "common_backup_path", "TEXT").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "backup_mode", "TEXT DEFAULT 'override'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "library_view", "TEXT DEFAULT 'grid'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "list_density", "TEXT DEFAULT 'comfortable'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "sort_mode", "TEXT DEFAULT 'date_added'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "sort_direction", "TEXT DEFAULT 'descending'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "animation_intensity", "TEXT DEFAULT 'normal'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "background_blur", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "ui_scale", "INTEGER DEFAULT 100").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "card_scale", "INTEGER DEFAULT 100").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "background_music", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "background_music_volume", "INTEGER DEFAULT 45").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "default_library_store", "TEXT DEFAULT 'all'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "enabled_stores", "TEXT DEFAULT 'steam,epic,gog,ea,ubisoft,battlenet,rockstar,xbox'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "show_store_badges", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "show_store_rows_home", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "prefer_steam_big_picture", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "search_provider", "TEXT DEFAULT 'all'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "search_default_sort", "TEXT DEFAULT 'relevance'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "steam_id", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "steam_connected", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "profile_theme", "TEXT DEFAULT 'default'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "profile_banner", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "show_profile_badges", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "show_profile_stats", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "custom_wallpaper_enabled", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "custom_wallpaper_path", "TEXT DEFAULT ''").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "custom_store_paths", "TEXT DEFAULT '{}'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "home_show_recent", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "home_show_launchers", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "home_show_games", "INTEGER DEFAULT 1").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_pos_x", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_pos_y", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_scale", "INTEGER DEFAULT 100").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_fade_left", "INTEGER DEFAULT 70").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_fade_right", "INTEGER DEFAULT 20").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_fade_top", "INTEGER DEFAULT 15").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_fade_bottom", "INTEGER DEFAULT 50").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_animation_style", "TEXT DEFAULT 'drift'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_animation_speed", "TEXT DEFAULT 'normal'").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "settings", "bg_animation_strength", "INTEGER DEFAULT 5").map_err(|e| e.to_string())?;

        conn.execute("PRAGMA user_version = 3", [])
            .map_err(|e| e.to_string())?;
    }

    // Migration 4: Tuning Tables
    if current_version < 4 {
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
        .map_err(|e| format!("Migration v4 failed: {}", e))?;

        add_column_if_missing(conn, "game_tuning", "fps_overlay_enabled", "INTEGER DEFAULT 0").map_err(|e| e.to_string())?;
        add_column_if_missing(conn, "game_tuning", "fps_overlay_position", "TEXT DEFAULT 'top_left'").map_err(|e| e.to_string())?;

        conn.execute("PRAGMA user_version = 4", [])
            .map_err(|e| e.to_string())?;
    }

    // Migration 5: GameFun v0.3 Telemetry & Game Session History
    if current_version < 5 {
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS game_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_uuid TEXT NOT NULL,
                game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
                game_name TEXT NOT NULL,
                root_pid INTEGER,
                game_pid INTEGER,
                start_time TEXT NOT NULL,
                end_time TEXT,
                duration_seconds INTEGER DEFAULT 0,
                avg_fps REAL DEFAULT 0.0,
                low_1_fps REAL DEFAULT 0.0,
                low_01_fps REAL DEFAULT 0.0,
                avg_frametime_ms REAL DEFAULT 0.0,
                exit_code INTEGER,
                status TEXT DEFAULT 'completed'
            );

            CREATE INDEX IF NOT EXISTS idx_game_sessions_game_id ON game_sessions(game_id);
            CREATE INDEX IF NOT EXISTS idx_game_sessions_start_time ON game_sessions(start_time);
            ",
        )
        .map_err(|e| format!("Migration v5 failed: {}", e))?;

        conn.execute("PRAGMA user_version = 5", [])
            .map_err(|e| e.to_string())?;
    }

    // Baseline Seeds & Legacy Data Fixups
    conn.execute(
        "INSERT OR IGNORE INTO profile (id, username, display_name, bio, favorite_game)
         VALUES (1, 'Player', 'Player', '', NULL)",
        [],
    ).map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT OR IGNORE INTO settings (id, theme, accent_color, animation_settings, sound_settings, controller_settings,
         library_view, list_density, sort_mode, sort_direction, animation_intensity, background_blur, ui_scale, card_scale,
         background_music, background_music_volume, backup_mode, default_library_store, enabled_stores, show_store_badges,
         show_store_rows_home, prefer_steam_big_picture, search_provider, search_default_sort, show_profile_badges, show_profile_stats)
         VALUES (1, 'dark', '#4c7dff,#9b5cff', 'full', 'on', '{}', 'grid', 'comfortable', 'date_added', 'descending', 'normal', 1, 100, 100, '', 45, 'override', 'all', 'steam,epic,gog,ea,ubisoft,battlenet,rockstar,xbox', 1, 1, 0, 'all', 'relevance', 1, 1)",
        [],
    ).map_err(|e| e.to_string())?;

    // Fix canonical IDs for any existing rows that lack them
    if let Ok(mut stmt) = conn.prepare("SELECT id, name, exe_path, store_id FROM games WHERE canonical_game_id IS NULL OR canonical_game_id = ''") {
        let rows = stmt.query_map([], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, Option<String>>(3)?,
            ))
        });
        if let Ok(records) = rows {
            let mut updates = Vec::new();
            for item in records.flatten() {
                let (id, name, exe, store) = item;
                let canonical = to_canonical_game_id(&name);
                let detected_store = if store.as_deref().unwrap_or("custom") != "custom" {
                    store.unwrap_or_else(|| "custom".into())
                } else if exe.starts_with("steam://") {
                    "steam".to_string()
                } else if exe.to_lowercase().contains("epic games") {
                    "epic".to_string()
                } else if exe.to_lowercase().contains("gog galaxy") {
                    "gog".to_string()
                } else {
                    "custom".to_string()
                };
                updates.push((id, canonical, detected_store));
            }
            for (id, canonical, store) in updates {
                let _ = conn.execute(
                    "UPDATE games SET canonical_game_id=?1, store_id=?2 WHERE id=?3",
                    params![canonical, store, id],
                );
            }
        }
    }

    Ok(())
}
