# 🗄️ `src-tauri/src/database/` — SQLite Schema & Migrations

> **Navigation:** [← Repository Root](../../../../../README.md) • [← `src-tauri/src/`](../README.md)

Manages GameFun's embedded **SQLite** database (powered by bundled `rusqlite 0.31`, so users never need to install a database server).

---

## 📁 Files

| File | Purpose |
| :--- | :--- |
| `mod.rs` | Declares `pub mod migrations;` so `main.rs` can run migrations cleanly at startup. |
| `migrations.rs` | Creates all **7 tables** via `CREATE TABLE IF NOT EXISTS` and safely adds newer columns to older user databases using `column_exists()` + `add_column_if_missing()`. |

---

## 🧩 Entity-Relationship Overview (7 Tables)

```mermaid
erDiagram
    games ||--o{ history : "logs sessions"
    games ||--o{ game_sessions : "tracks live runs"
    games ||--o| game_tuning : "stores prefs"
    games ||--o{ game_tuning_history : "records optimizations"

    games {
        int id PK
        text name
        text exe_path
        text working_directory
        text launch_arguments
    }
    history {
        int id PK
        int game_id FK
        text start_time
        text end_time
    }
    game_sessions {
        int id PK
        text session_uuid
        int game_id FK
    }
    game_tuning {
        int game_id PK
        int fps_limit
        text process_priority
    }
    game_tuning_history {
        int id PK
        int game_id FK
        text profile_used
    }
    profile {
        int id PK "CHECK (id = 1)"
        text username
        text display_name
        text bio
    }
    settings {
        int id PK "CHECK (id = 1)"
        text theme
        text accent_color
        text animation_settings
        text sound_settings
    }
```

### Design Highlights
- **Single-row config tables:** `profile` and `settings` enforce `CHECK (id = 1)` so there is always exactly one global profile and settings record.
- **Cascading deletes:** `history`, `game_sessions`, `game_tuning`, and `game_tuning_history` use `ON DELETE CASCADE` linked to `games(id)` so deleting a game cleans up orphan records automatically.
- **Zero-data-loss upgrades:** Using `add_column_if_missing()` lets users upgrade from older GameFun builds (`v0.1.0` → `v0.3.0`) without losing their library or playtime history!
