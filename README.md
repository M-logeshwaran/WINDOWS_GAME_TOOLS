<p align="center">
  <img src="./assets/banner.svg" alt="WINDOWS_GAME_TOOLS Animated Banner" width="100%" />
</p>

# WINDOWS_GAME_TOOLS
## GameFun Console Launcher & NexusInput Universal Controller Bridge

[![Platform](https://img.shields.io/badge/Platform-Windows_10_%7C_11_x64-0078D6.svg?style=flat-square&logo=windows)](https://microsoft.com/windows)
[![Tauri](https://img.shields.io/badge/Tauri-v2.0-24C8D8.svg?style=flat-square&logo=tauri)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Backend-Rust-DEA584.svg?style=flat-square&logo=rust)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/Frontend-React_18_+_TypeScript-61DAFB.svg?style=flat-square&logo=react)](https://react.dev)
[![Python](https://img.shields.io/badge/NexusInput-Python_+_PyQt5_+_ViGEmBus-3776AB.svg?style=flat-square&logo=python)](https://python.org)

---

## Table of Contents
1. [Executive Summary](#1-executive-summary)
2. [System Architecture](#2-system-architecture)
3. [Projects Included](#3-projects-included)
4. [End-to-End Controller & Launch Flow](#4-end-to-end-controller--launch-flow)
5. [Repository Structure](#5-repository-structure)
6. [Sub-Folder Documentation Map](#6-sub-folder-documentation-map)
7. [Direct Downloads & Build Instructions](#7-direct-downloads--build-instructions)
8. [Status & License](#8-status--license)

---

## 1. Executive Summary

**WINDOWS_GAME_TOOLS** bundles two complementary Windows gaming utilities designed to deliver a seamless, **100% controller-first living-room console experience**:

1. **[`GameFun`](./GameFun/README.md)** — Ultra-lightweight **Tauri 2.0 + Rust + React 18** console gaming launcher featuring 2D spatial controller navigation, multi-tree process playtime tracking, Win32 game window elevation, game-specific tuning adapters (12 adapters), FPS overlay, and SQLite analytics.
2. **[`NexusInput`](./NexusInput/Codebase/README.md)** — Real-time **DirectInput → XInput** controller bridge powered by Python, PyQt5, Pygame/SDL2, and the kernel-level **ViGEmBus** driver, turning any generic USB/Bluetooth controller into a native virtual Xbox 360 gamepad.

<p align="center">
  <img src="./assets/architecture.svg" alt="WINDOWS_GAME_TOOLS Animated Flow" width="100%" />
</p>

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph HARDWARE ["Input Hardware"]
        PAD["Legacy / USB / Bluetooth Controller"]
    end

    subgraph NEXUS ["NexusInput (Python + PyQt5 + ViGEmBus)"]
        CORE["core.py (SDL2 Event Loop & Mapping)"]
        GUI["gui.py (Live Visual Mapper)"]
        PROF["profiles/*.json (Saved Device Layouts)"]
        VIGEM["Virtual Xbox 360 Gamepad (XInput)"]
        PAD --> CORE
        CORE <--> GUI
        CORE <--> PROF
        CORE --> VIGEM
    end

    subgraph GAMEFUN ["GameFun (Tauri 2.0 + Rust + React 18)"]
        CTRL["src/controller/ (ControllerManager & FocusManager)"]
        VIEWS["src/views/ (Home, Library, History, Profile, Search, Settings)"]
        TUNING["src/tuning/ (optimizer.ts + 12 Game/Engine Adapters)"]
        RUST["src-tauri/src/ (hardware_detector, store_providers, fps_overlay, tuning_engine)"]
        DB["src-tauri/src/database/ (SQLite Migrations & Storage)"]
        VIGEM --> CTRL --> VIEWS
        VIEWS <--> TUNING
        VIEWS <--> RUST <--> DB
    end
```

---

## 3. Projects Included

| Project | Role | Primary Tech Stack | Full Docs |
| :--- | :--- | :--- | :---: |
| **`GameFun`** | Console Gaming Launcher, Playtime Tracker & Performance Tuner | Tauri 2.0, Rust, React 18, TypeScript, SQLite | [Read Docs](./GameFun/README.md) |
| **`NexusInput`** | Universal DirectInput-to-XInput Virtual Gamepad Bridge | Python 3.10+, PyQt5, Pygame/SDL2, ViGEmBus, vgamepad | [Read Docs](./NexusInput/Codebase/README.md) |

---

## 4. End-to-End Controller & Launch Flow

```mermaid
sequenceDiagram
    autonumber
    actor Gamer
    participant NI as NexusInput (ViGEmBus)
    participant UI as GameFun Frontend (React 18)
    participant Core as GameFun Backend (Rust)
    participant Game as Game Executable

    Gamer->>NI: Press D-pad / Analog / Buttons
    NI-->>UI: Emulate XInput Xbox 360 events
    UI->>UI: FocusManager moves 2D spatial selection
    Gamer->>UI: Press A to launch game
    UI->>Core: Tauri IPC invoke("launch_game")
    Core->>Game: Spawn process tree & elevate Win32 window
    Core-->>UI: Track playtime, FPS overlay & save to SQLite
```

---

## 5. Repository Structure

```text
WINDOWS_GAME_TOOLS/
├── README.md                                   # Master suite documentation (this file)
├── assets/
│   ├── banner.svg                              # Animated hero banner
│   └── architecture.svg                        # Animated suite pipeline diagram
│
├── GameFun/
│   ├── README.md                               # Full GameFun documentation
│   ├── Direct_Download/                        # Pre-built .exe & .msi installers + QUICK_START.txt
│   └── Codebase/
│       ├── ARCHITECTURE.md                     # Core architecture notes
│       ├── CONTROLLER_ARCHITECTURE.md          # Spatial navigation architecture
│       ├── src-tauri/src/                      # Rust backend + SQLite database (+ README.md)
│       ├── src/components/                     # Shared UI widgets (+ README.md)
│       ├── src/controller/                     # Gamepad & focus managers (+ README.md)
│       ├── src/tuning/                         # Optimizer & 12 game/engine adapters (+ README.md)
│       ├── src/views/                          # 6 app views (+ README.md)
│       └── src/styles/                         # Modular CSS themes
│
└── NexusInput/
    └── Codebase/
        ├── README.md                           # Full NexusInput documentation
        ├── main.py / core.py / gui.py          # App entry, translation engine & PyQt5 GUI
        ├── GameFun.spec                        # PyInstaller packaging spec
        ├── requirements.txt
        └── profiles/                           # 4 saved controller mapping JSON profiles
```

---

## 6. Sub-Folder Documentation Map
- [`GameFun/README.md`](./GameFun/README.md) — Full GameFun launcher documentation.
- [`GameFun/Codebase/src-tauri/src/README.md`](./GameFun/Codebase/src-tauri/src/README.md) — Rust backend & SQLite modules.
- [`GameFun/Codebase/src/views/README.md`](./GameFun/Codebase/src/views/README.md) — Frontend React views.
- [`GameFun/Codebase/src/components/README.md`](./GameFun/Codebase/src/components/README.md) — Reusable UI components.
- [`GameFun/Codebase/src/controller/README.md`](./GameFun/Codebase/src/controller/README.md) — Gamepad focus & prompt system.
- [`GameFun/Codebase/src/tuning/README.md`](./GameFun/Codebase/src/tuning/README.md) — Optimizer & 12 game/engine adapters.
- [`NexusInput/Codebase/README.md`](./NexusInput/Codebase/README.md) — Full NexusInput bridge documentation.

---

## 7. Direct Downloads & Build Instructions

### Pre-Built Windows Installers (`GameFun/Direct_Download/`)
- `GameFun_0.1.0_x64-setup.exe` (NSIS installer)
- `GameFun_0.1.0_x64_en-US.msi` (MSI package)
- `gamefun.exe` (Standalone binary)

### Build from Source
```bash
# GameFun (Tauri 2.0)
cd GameFun/Codebase
npm install
npm run tauri dev

# NexusInput (Python + PyQt5)
cd NexusInput/Codebase
pip install -r requirements.txt
python main.py
```

---

## 8. Status & License
> [!NOTE]
> Maintained by **M-logeshwaran** under the MIT License.
