# 🧠 `src-tauri/src/` — Rust Backend Modules

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src-tauri/`](../README.md)

This is the **engine room** of GameFun — pure Rust 2021 code handling SQLite persistence, multi-store scanning, hardware detection, game config backups/writes, process lifecycle monitoring, and the real-time Windows ETW FPS overlay.

---

## 📁 Module Overview

| File / Folder | Lines | Responsibility |
| :--- | :---: | :--- |
| `main.rs` | ~4,067 | App bootstrap, managed state (`Db`, `RunningGames`), **49 `#[tauri::command]` handlers**, game launch & process tracking, online search/artwork/tag fetching, save backup/restore, audio file data-URL reader, and IPC event emitter. |
| `store_providers.rs` | ~715 | Detects & scans **8 PC game stores** via Windows Registry and manifests (`steam`, `epic`, `gog`, `ea`, `ubisoft`, `battlenet`, `rockstar`, `xbox`), canonical game IDs, store launching, and online details/Steam profile structs. |
| `hardware_detector.rs` | ~461 | Probes CPU, RAM (`sysinfo`), display metrics (Win32), and GPU/VRAM/driver info (Windows Registry) with a **60-second cache**. Classifies rigs into **`entry`**, **`mid`**, **`high`**, or **`enthusiast`** tiers. |
| `tuning_engine.rs` | ~496 | Reads/writes real game config files safely, creates automatic timestamped backups before every write, lists/restores backups, records tuning history, and opens NVIDIA/AMD/Intel GPU control panels. |
| `fps_overlay.rs` | ~1,023 | Real-time **Windows ETW** (Event Tracing for Windows) frame-event session + active game window detector + lightweight **GDI transparent overlay HUD** rendering live FPS & diagnostics. |
| [**`database/`**](./database/README.md) | ~312 | Embedded SQLite initialization and additive schema migrations across all **7 tables**. |

---

## 🧭 All 49 Tauri IPC Commands (Grouped by Domain)

<details open>
<summary><b>Library & CRUD (6)</b></summary>

`get_games` • `add_game` • `update_game` • `delete_game` • `toggle_favorite` • `update_game_tags`
</details>

<details>
<summary><b>Game Launching, Sessions & History (6)</b></summary>

`launch_game` • `get_active_sessions` • `get_history` • `delete_history_item` • `clear_history` • `exit_app`
</details>

<details>
<summary><b>Profile, Settings & Audio (5)</b></summary>

`get_profile` • `save_profile` • `get_settings` • `save_settings` • `read_audio_file_as_data_url`
</details>

<details>
<summary><b>Stores, Discovery & Artwork (16)</b></summary>

`detect_launchers` • `launch_store` • `launch_store_big_picture` • `check_internet_connectivity` • `scan_steam_library` • `scan_all_launchers` • `scan_all_launchers_detailed` • `search_epic_games` • `search_online_games` • `get_provider_diagnostics` • `get_game_details_online` • `open_url_external` • `add_discovered_game` • `get_steam_profile_data` • `fetch_online_artwork` • `fetch_game_tags`
</details>

<details>
<summary><b>Game Save Backups (3)</b></summary>

`get_save_status` • `backup_game` • `restore_latest_backup`
</details>

<details>
<summary><b>Hardware, Tuning & FPS Overlay (13)</b></summary>

`get_hardware_info` • `get_game_tuning_settings` • `save_game_tuning_settings` • `get_game_tuning_history` • `record_tuning_history` • `read_game_config_file` • `write_game_config_file` • `restore_game_config_backup` • `get_tuning_backups` • `launch_gpu_control_panel` • `toggle_fps_overlay` • `is_fps_overlay_running` • `get_fps_tracker_diagnostics`
</details>

---

## ⚙️ Backend Launch & Tracking Flow

```mermaid
sequenceDiagram
    participant UI as React Frontend
    participant Main as main.rs
    participant OS as Windows Process
    participant DB as SQLite

    UI->>Main: invoke("launch_game", { gameId })
    Main->>OS: Spawn game executable / store URI
    Main->>DB: Insert active row in game_sessions
    Main-->>UI: emit("game-launched")
    Main-->>UI: emit("game-window-ready")
    Note over Main,OS: Background watcher monitors process exit
    OS-->>Main: Process terminated
    Main->>DB: Update end_time & duration in history
    Main-->>UI: emit("game-exited")
```

> [!TIP]
> Notice `fps_overlay.rs` is guarded with `#[cfg(windows)]`, keeping Windows-only Win32/ETW calls cleanly isolated while exposing stubbed fallbacks on non-Windows targets.
