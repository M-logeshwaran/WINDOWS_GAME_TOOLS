<div align="center">

<img src="./assets/wgt_hero.svg" alt="WINDOWS_GAME_TOOLS Animated Banner" width="100%" />

# 🎮 WINDOWS_GAME_TOOLS

**Your all-in-one open-source toolkit for turning a Windows PC into a couch-ready, controller-first gaming machine.**

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-0ea5e9?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/M-logeshwaran/WINDOWS_GAME_TOOLS)
[![GameFun](https://img.shields.io/badge/GameFun-v0.3.0%20%7C%20Tauri%20v2-34d399?style=for-the-badge&logo=tauri&logoColor=white)](./GameFun/README.md)
[![NexusInput](https://img.shields.io/badge/NexusInput-Python%20%7C%20ViGEmBus-a78bfa?style=for-the-badge&logo=python&logoColor=white)](./NexusInput/README.md)
[![Stores](https://img.shields.io/badge/Store%20Scanners-8%20Launchers-fbbf24?style=for-the-badge)](./GameFun/Codebase/src-tauri/src/README.md)
[![Adapters](https://img.shields.io/badge/Tuning%20Adapters-10%20Engines%20%26%20Games-f472b6?style=for-the-badge)](./GameFun/Codebase/src/tuning/adapters/README.md)

[Quick Start](#-quick-start) • [Projects](#-why-this-repository-exists) • [Architecture](#-architecture--data-flow) • [Repository Map](#-complete-repository-map) • [Customize & Extend](#-how-to-use--improve-it-for-yourself)

</div>

---

## What is this?
Two free Windows apps for playing PC games with a controller:

- **GameFun**: see and launch your PC games from one full-screen menu.
- **NexusInput**: makes old or cheap USB controllers work like an Xbox controller.

## Which one do I need?
- I want a game launcher → [download GameFun](https://github.com/M-logeshwaran/WINDOWS_GAME_TOOLS/raw/HEAD/GameFun/Direct_Download/GameFun_0.1.0_x64-setup.exe)
- My controller doesn't work in games → [run NexusInput](./NexusInput/README.md) (needs Python for now)

## 🌟 Why This Repository Exists

PC gaming on Windows is awesome — until you sit back with a controller and run into two everyday headaches:

1. **Games live across 8 different launchers** (Steam, Epic, GOG, EA, Ubisoft, Battle.net, Rockstar, Xbox), and tweaking graphics `.ini`/`.xml`/`.json` files by hand is slow and risky.
2. **Older or generic USB/DirectInput controllers** (Twin USB, PS2 adapters, third-party pads) aren't recognized by modern games that only speak **Xbox XInput**.

**`WINDOWS_GAME_TOOLS`** solves both with two focused, cleanly separated desktop apps that work **independently or together**:

| Project | What It Does | Who It's For | Core Stack |
| :--- | :--- | :--- | :--- |
| [**GameFun**](./GameFun/README.md) | Fullscreen, controller-first game launcher with 8-store scanning, SQLite library/history, hardware-aware graphics tuning (10 adapters), backup/restore, UI audio engine, and live ETW FPS overlay. | Couch/TV gamers, Steam Big Picture alternatives, PC tinkerers | **Tauri v2**, **Rust 2021**, **React 18**, **TypeScript 5.6**, **Vite 5**, **SQLite** |
| [**NexusInput**](./NexusInput/README.md) | Universal DirectInput → Xbox 360 (XInput) virtual controller bridge with live visual remapping, deadzone/sensitivity tuning, presets, system tray mode, and auto-switching game profiles. | Anyone using generic USB, PS2 adapter, or non-XInput pads on Windows | **Python 3**, **PyQt5 5.15**, **pygame 2.5**, **vgamepad 0.1** (ViGEmBus) |

---

## ⚡ Quick Start

### Get the code (developers)
```powershell
git clone https://github.com/M-logeshwaran/WINDOWS_GAME_TOOLS.git
cd WINDOWS_GAME_TOOLS
```

<details open>
<summary><b>Option A — Just want to play with GameFun? (No coding needed)</b></summary>

Go straight to [`GameFun/Direct_Download/`](./GameFun/Direct_Download/README.md):
1. Run **`GameFun_0.1.0_x64-setup.exe`** (recommended wizard), **`GameFun_0.1.0_x64_en-US.msi`** (enterprise MSI), or portable **`gamefun.exe`**.
2. Plug in an Xbox or PlayStation controller and navigate with **D-Pad / Left Stick**, **A (Cross)** to select, **B (Circle)** to go back.

> **Note:** Pre-built installers in `Direct_Download/` are `v0.1.0`. The latest source code in `GameFun/Codebase/` is `v0.3.0`.
</details>

<details>
<summary><b>Option B — Build & hack on GameFun from source</b></summary>

```powershell
cd GameFun/Codebase
npm install
npm run tauri dev      # Hot-reload desktop app (Vite on :1420 + Rust backend)
npm run tauri build    # Builds MSI & NSIS Windows installers
```
See [`GameFun/Codebase/README.md`](./GameFun/Codebase/README.md) for prerequisites (Node.js, Rust, WebView2, MSVC Build Tools).
</details>

<details>
<summary><b>Option C — Run NexusInput (Controller Bridge)</b></summary>

```powershell
cd NexusInput/Codebase
pip install -r requirements.txt
pip install psutil     # Optional: enables automatic per-game profile switching
python main.py
```
On first launch, NexusInput detects if the **ViGEmBus** virtual controller driver is missing and offers guided installation. See [`NexusInput/Codebase/README.md`](./NexusInput/Codebase/README.md).
</details>

---

## 🧱 Architecture & Data Flow

<img src="./assets/wgt_ecosystem_flow.svg" alt="WINDOWS_GAME_TOOLS End-to-End Animated Flow" width="100%" />

```mermaid
flowchart LR
    subgraph Input["🎮 Hardware Input"]
        PAD1["Xbox / PlayStation Pad"]
        PAD2["Generic USB / DInput / Twin PS2"]
    end

    subgraph NI["🟣 NexusInput (Python / PyQt5)"]
        PYG["InputManager\n(pygame joystick)"]
        REMAP["RemapEngine\n(deadzone, invert, presets)"]
        VIGEM["VirtualXbox360Pad\n(vgamepad + ViGEmBus)"]
        WATCH["GameProcessWatcher\n(optional psutil)"]
        PYG --> REMAP --> VIGEM
        WATCH -.->|"auto-switch JSON profile"| REMAP
    end

    subgraph GF["🟢 GameFun (Tauri v2)"]
        UI["React 18 + TypeScript\n(7 views + FocusManager)"]
        AUDIO["AudioEngine\n(6 UI sound events)"]
        IPC["49 Tauri IPC Commands\n+ 4 Backend Events"]
        RUST["Rust Core\n(store_providers, hardware_detector,\ntuning_engine, fps_overlay)"]
        DB[("SQLite DB\n7 tables")]
        UI --> IPC --> RUST
        UI --> AUDIO
        RUST --> DB
    end

    subgraph WIN["🪟 Windows 10/11 OS"]
        STORES["8 Store Registries\n& Manifests"]
        CFG["Game Config Files\n(.ini / .xml / .json / .cfg)"]
        ETW["ETW Frame Events\n+ GDI Overlay Window"]
        GAME["Running Game Process"]
    end

    PAD2 --> PYG
    VIGEM -->|"Virtual X360"| UI
    VIGEM -->|"Virtual X360"| GAME
    PAD1 --> UI
    PAD1 --> GAME
    RUST --> STORES
    RUST --> CFG
    RUST --> ETW
    RUST -->|"spawn & track"| GAME
```

---

## 🧰 Tech Stack & Use Cases

| Layer | Technology | Why It Was Chosen |
| :--- | :--- | :--- |
| **Desktop Shell** | Tauri v2 (`protocol-asset`, `dialog`, `opener`) | Tiny binary footprint compared to Electron, with direct Rust access to Win32 APIs. |
| **Launcher Frontend** | React 18.3, TypeScript 5.6, Vite 5.4, modular CSS | Fast hot reload, strict typing across 7 views, smooth GPU-friendly 60fps UI animations. |
| **Native Backend** | Rust 2021, `rusqlite 0.31`, `sysinfo 0.31`, `reqwest 0.12`, `windows 0.58` | Bundled SQLite database, registry/ETW access, TLS HTTP fetching without external runtime DLLs. |
| **Controller Bridge** | Python 3, PyQt5 5.15, pygame 2.5, vgamepad 0.1 | Rapid GUI iteration, reliable cross-device joystick polling, and ViGEmBus kernel-level X360 emulation. |
| **Packaging** | NSIS / MSI (Tauri bundler) + PyInstaller (`GameFun.spec`) | Easy one-click install or portable USB deployment for end users. |

---

## 📂 Complete Repository Map

Click any folder link below to open its dedicated, beginner-friendly **`README.md`**:

```text
WINDOWS_GAME_TOOLS/
├── README.md                                  ← You are here (suite overview)
├── assets/                                    ← Brand-new animated SVG graphics ([README](./assets/README.md))
│   ├── wgt_hero.svg
│   ├── wgt_ecosystem_flow.svg
│   ├── gamefun_hero.svg
│   ├── gamefun_tuning_pipeline.svg
│   ├── nexusinput_hero.svg
│   └── nexusinput_bridge_flow.svg
├── GameFun/                                   ← Console-style PC Game Launcher ([README](./GameFun/README.md))
│   ├── Direct_Download/                       ← Prebuilt v0.1.0 installers & portable exe ([README](./GameFun/Direct_Download/README.md))
│   └── Codebase/                              ← Full v0.3.0 Tauri + React + Rust source ([README](./GameFun/Codebase/README.md))
│       ├── src/                               ← Frontend React + TS app ([README](./GameFun/Codebase/src/README.md))
│       │   ├── components/                    ← ArtworkViewer, ControllerTest, TuningView, VirtualKeyboard ([README](./GameFun/Codebase/src/components/README.md))
│       │   ├── controller/                    ← Gamepad polling, glyphs, spatial focus engine ([README](./GameFun/Codebase/src/controller/README.md))
│       │   ├── services/                      ← Web Audio UI sound engine ([README](./GameFun/Codebase/src/services/README.md))
│       │   ├── styles/                        ← 7 modular CSS stylesheets ([README](./GameFun/Codebase/src/styles/README.md))
│       │   ├── tuning/                        ← Optimizer & tuning types ([README](./GameFun/Codebase/src/tuning/README.md))
│       │   │   └── adapters/                  ← 10 game/engine config adapters + registry ([README](./GameFun/Codebase/src/tuning/adapters/README.md))
│       │   ├── types/                         ← Shared TS interfaces & formatters ([README](./GameFun/Codebase/src/types/README.md))
│       │   └── views/                         ← Home, Library, Search, History, Profile, Settings ([README](./GameFun/Codebase/src/views/README.md))
│       └── src-tauri/                         ← Rust & Tauri v2 host config ([README](./GameFun/Codebase/src-tauri/README.md))
│           ├── capabilities/                  ← Tauri v2 window/plugin permissions ([README](./GameFun/Codebase/src-tauri/capabilities/README.md))
│           ├── gen/                           ← Auto-generated Tauri build output ([README](./GameFun/Codebase/src-tauri/gen/README.md))
│           │   └── schemas/                   ← Generated ACL & desktop/windows JSON schemas ([README](./GameFun/Codebase/src-tauri/gen/schemas/README.md))
│           ├── icons/                         ← Bundled PNG/ICO app icons ([README](./GameFun/Codebase/src-tauri/icons/README.md))
│           └── src/                           ← Rust backend modules ([README](./GameFun/Codebase/src-tauri/src/README.md))
│               └── database/                  ← SQLite schema migrations (7 tables) ([README](./GameFun/Codebase/src-tauri/src/database/README.md))
└── NexusInput/                                ← Universal DInput → XInput Bridge ([README](./NexusInput/README.md))
    └── Codebase/                              ← Python + PyQt5 + ViGEmBus source ([README](./NexusInput/Codebase/README.md))
        └── profiles/                          ← Saved JSON controller mappings ([README](./NexusInput/Codebase/profiles/README.md))
```

---

## 🔧 How to Use & Improve It for Yourself

- **Use it daily as a gamer:** Install GameFun for a living-room launcher across all your PC stores; add NexusInput only if you own generic USB/PlayStation controllers that games ignore.
- **Add your favorite game to Auto-Tuning:** Drop one new TypeScript adapter file inside [`GameFun/Codebase/src/tuning/adapters/`](./GameFun/Codebase/src/tuning/adapters/README.md) and register it in `registry.ts` — the UI and backup engine automatically pick it up!
- **Add custom controller presets:** Edit or drop JSON mappings into [`NexusInput/Codebase/profiles/`](./NexusInput/Codebase/profiles/README.md) (or add an entry to `PRESETS` in `NexusInput/Codebase/core.py`).
- **Re-theme GameFun:** Tweak the CSS custom properties (`--bg`, `--panel`, `--accent-a`, `--accent-b`, `--accent-grad`) in [`GameFun/Codebase/src/styles/base.css`](./GameFun/Codebase/src/styles/README.md).
- **Customize UI sounds:** Drop your own `.wav`/`.mp3`/`.ogg` clips for `nav`, `switch`, `launch`, `error`, `notification`, or `startup` right from Settings — handled by [`audioEngine.ts`](./GameFun/Codebase/src/services/README.md).
- **Learn full-stack native dev:** This repo is a great hands-on reference for **Tauri v2 IPC**, **Windows ETW performance tracing**, **SQLite migrations in Rust**, **spatial controller navigation in React**, and **ViGEmBus driver integration in Python**.

---

<div align="center">

**Built for Windows gamers who love clean tools and full control.**  
Explore [`GameFun`](./GameFun/README.md) or [`NexusInput`](./NexusInput/README.md) next!

</div>
