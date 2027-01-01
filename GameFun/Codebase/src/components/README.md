# 🧩 `src/components/` — Interactive Console Widgets

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md)

Reusable, controller-friendly React components that plug into `App.tsx` and `SettingsView.tsx`.

---

## 📁 Component Breakdown

| File | Lines | Purpose & Key Features |
| :--- | :---: | :--- |
| `TuningView.tsx` | ~1,482 | Full hardware-aware performance & graphics tuning hub (**4 subtabs**: `universal`, `game_settings`, `optimize`, `history`). Invokes **12 Tauri commands** including hardware info, config read/write, backup restore, GPU control panel launch, and live ETW FPS overlay toggle/diagnostics. |
| `VirtualKeyboard.tsx` | ~318 | On-screen keyboard built for pure controller text entry (search queries, game names, profile bio) with live `ControllerPrompt` hints so couch gamers never need a physical keyboard. |
| `ControllerTest.tsx` | ~170 | Live diagnostic screen displaying real-time button presses, trigger pressure, and analog stick positions straight from `ControllerManager`. Accessible from Settings → Controller. |
| `ArtworkViewer.tsx` | ~83 | Fullscreen lightbox viewer for inspecting game cover art, hero banners, and screenshots with controller prev/next/close support. |

---

## 🔄 How `TuningView` Connects the Frontend & Backend

```mermaid
flowchart LR
    TV["TuningView.tsx\n4 subtabs"] -->|"get_hardware_info"| HW["Rust hardware_detector"]
    TV -->|"read/write/restore config"| TE["Rust tuning_engine"]
    TV -->|"toggle_fps_overlay"| FPS["Rust fps_overlay (ETW)"]
    TV --> OPT["tuning/optimizer.ts"]
    OPT --> REG["adapters/registry.ts\n(10 Adapters)"]
```

> [!TIP]
> Each component imports `ControllerPrompt` so button hints automatically switch between **Xbox (`A/B/X/Y`)** and **PlayStation (`✕/◯/▢/△`)** icons based on the active gamepad!
