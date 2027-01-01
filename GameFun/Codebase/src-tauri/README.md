# 🦀 `src-tauri/` — Tauri v2 & Rust Native Host

> **Navigation:** [← Repository Root](../../../README.md) • [← GameFun Codebase](../README.md)

This folder is the **native desktop backend** of GameFun. It packages the built web UI (`../dist`), configures the frameless fullscreen console window, declares security capabilities, and compiles the Rust binary (`gamefun.exe`).

---

## 📁 Root Files in `src-tauri/`

| File | Purpose |
| :--- | :--- |
| `Cargo.toml` | Rust manifest (`gamefun v0.3.0`, edition `2021`). Declares Tauri v2 (`protocol-asset`), plugins, `rusqlite`, `sysinfo`, `reqwest` (`rustls-tls`), `chrono`, `serde`, and Windows-specific `windows 0.58` Win32 features. |
| `Cargo.lock` | Exact locked Rust crate versions for reproducible builds. |
| `build.rs` | 3-line build script invoking `tauri_build::build()` to embed icons, manifest, and capabilities at compile time. |
| `tauri.conf.json` | Main Tauri v2 configuration: product name `GameFun`, identifier `com.gamefun.launcher`, dev URL `http://localhost:1420`, fullscreen frameless window (`1280×800`, min `1024×640`), `assetProtocol` enabled (`scope: ["**"]`), and MSI/NSIS bundle targets. |

---

## 📂 Subfolders

| Folder | Role | Edit Manually? |
| :--- | :--- | :---: |
| [**`src/`**](./src/README.md) | All Rust backend logic (49 IPC commands, store scanning, hardware detection, tuning engine, ETW FPS overlay) | ✅ Yes |
| [**`capabilities/`**](./capabilities/README.md) | Tauri v2 permission rules for the main window (`default.json`) | ✅ Yes |
| [**`icons/`**](./icons/README.md) | App icon assets (`.png` / `.ico`) used for window & installer bundling | ✅ Yes |
| [**`gen/`**](./gen/README.md) | Auto-generated Tauri build artifacts | ❌ Generated |

---

## 🪟 Window & Security Snapshot (`tauri.conf.json`)

```mermaid
flowchart LR
    CONF["tauri.conf.json"] --> WIN["Main Window\n1280×800 (min 1024×640)\nfullscreen: true • decorations: false"]
    CONF --> SEC["Security\ncsp: null\nassetProtocol: enabled (**)"]
    CONF --> BDL["Bundler\ntargets: msi, nsis\nicons: 32, 128, 128@2x, .ico"]
```

> [!TIP]
> Because `decorations` is `false`, GameFun renders its own **custom console titlebar** inside React and uses `core:window:allow-start-dragging`, `allow-minimize`, and `allow-close` permissions declared in [`capabilities/default.json`](./capabilities/README.md).
