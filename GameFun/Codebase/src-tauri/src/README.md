# GameFun Rust Backend (`src-tauri/src/`)

| File / Folder | Role |
| :--- | :--- |
| `main.rs` | Tauri 2.0 application entry point, IPC command registration, window lifecycle |
| `hardware_detector.rs` | Detects CPU, GPU, RAM, and system capabilities for tuning |
| `store_providers.rs` | Scans and discovers installed games across PC game stores |
| `fps_overlay.rs` | Real-time performance / FPS overlay integration |
| `tuning_engine.rs` | Applies hardware-aware graphics config profiles |
| `database/mod.rs` | SQLite connection & CRUD operations |
| `database/migrations.rs` | Schema versioning and database migrations |
