# 🎮 GameFun — Premium Console Gaming Launcher for Windows

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20x64-blue.svg?style=for-the-badge&logo=windows)](https://microsoft.com/windows)
[![Framework](https://img.shields.io/badge/Tauri-v2.0-24C8D8.svg?style=for-the-badge&logo=tauri)](https://tauri.app)
[![Backend](https://img.shields.io/badge/Rust-1.75+-DEA584.svg?style=for-the-badge&logo=rust)](https://www.rust-lang.org)
[![Frontend](https://img.shields.io/badge/React-18.x-61DAFB.svg?style=for-the-badge&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](LICENSE)

> **GameFun** is a sleek, ultra-lightweight, 100% controller-first console gaming launcher and management dashboard for PC gamers. It transforms any Windows gaming rig, living-room PC, or handheld into a seamless, high-performance console experience with zero keyboard or mouse dependency.

---

## 📖 Table of Contents
1. [The Motive & Problem Statement](#-the-motive--problem-statement)
2. [What GameFun Does](#-what-gamefun-does)
3. [Key Features](#-key-features)
4. [Architecture & Codebase Design](#-architecture--codebase-design)
5. [Why We Used This Architecture](#-why-we-used-this-architecture)
6. [Pre-built Direct Downloads](#-pre-built-direct-downloads)
7. [Installation & Build Requirements](#-installation--build-requirements)
8. [Building from Source](#-building-from-source)
9. [Developer Guide & Code Contributions](#-developer-guide--code-contributions)
10. [Folder Structure](#-folder-structure)
11. [License & Acknowledgments](#-license--acknowledgments)

---

## 🎯 The Motive & Problem Statement

### The PC Couch Gaming Dilemma
Modern PC gaming offers unmatched graphics power and library freedom across Steam, Epic Games, GOG, Ubisoft Connect, and standalone game executables. However, when connecting a PC to a living-room TV or using a Windows handheld gaming device, the desktop experience falls short:
- **Cluttered Desktop Interfaces**: Traditional launchers depend heavily on mouse pointers, tiny window buttons, and physical keyboards, making couch and handheld gaming clunky and frustrating.
- **Excessive Resource Overhead**: Popular Electron-based launchers consume 300MB to 800MB of RAM and background CPU cycles while demanding AAA games run, stealing precious hardware frames and causing thermal throttling.
- **The "Launcher-within-a-Launcher" Bug**: Modern games (e.g., Unreal Engine 5 titles, Unity games, *Neverness to Everness*, Genshin Impact, custom mod loaders) launch a lightweight starter executable that terminates in 1-2 seconds after spawning the actual game client. Generic launchers assume the game has closed, recording premature `0m` playtime and breaking play history.
- **Corrupted or Lost Save Files**: Sudden crashes or cloud-sync conflicts frequently lead to lost progression without simple, localized rollback snapshots.

### The GameFun Solution
**GameFun** bridges the gap between PC performance and console ergonomics. Engineered with a lightweight **Rust** backend and hardware-accelerated **React 18** frontend, GameFun delivers:
- Sub-35MB memory footprint.
- Native Win32 window hooking to elevate game clients smoothly into full focus.
- Multi-tier process-tree tracking that guarantees 100% accurate playtime recording.
- Automated save file backup and instant 1-click restoration.
- 2D spatial focus engine tailored specifically for directional gamepad navigation.

---

## 🌟 What GameFun Does

GameFun functions as your all-in-one console dashboard:
1. **Library Aggregator**: Organizes games from Steam, Epic, GOG, and custom standalone EXEs with high-res cover art, banners, logos, and genre tags.
2. **Controller-First Navigation**: Every screen, button, input field, and modal is 100% navigable using any standard gamepad (Xbox, PlayStation, 8BitDo, Switch Pro).
3. **Smart Game Elevation**: Elevates the launched game to the foreground, attaches thread inputs to ensure it is focused, and minimizes GameFun to eliminate background GPU/CPU overhead.
4. **Auto-Restore & Session Tracking**: The instant the game process tree closes, GameFun restores itself fullscreen, takes an automated backup of save files, and logs session duration to an embedded SQLite database.
5. **Console Activity Hub**: Displays lifetime statistics, daily/weekly playtime summaries, and an interactive history timeline with CSV/JSON export.

---

## ✨ Key Features

### 🎮 1. 100% Controller-First 2D Spatial Navigation
- Seamless XInput controller support out-of-the-box (Xbox Series/One, DualShock 4, DualSense 5, 8BitDo, Steam Deck).
- **2D Spatial Nearest-Neighbor Navigation**: Traverses interface elements geometrically using axial distance formulas with cross-axis penalty heuristics.
- **Modal Focus Trapping**: Constrains gamepad focus strictly within active dialogs, settings modals, and virtual keyboards to prevent background focus leaks.
- **Dynamic Button Glyphs**: Switch button hints dynamically between PlayStation (`[✕]`, `[○]`, `[□]`, `[△]`) and Xbox (`[A]`, `[B]`, `[X]`, `[Y]`).
- **Gamepad Diagnostic Utility**: Real-time stick coordinates, trigger pressure, button actuation, and dual-motor haptic rumble test.
- **Integrated Virtual Keyboard**: Controller-operated on-screen keyboard with shortcuts (**[A]** select, **[X]** backspace, **[Y]** clear, **[Start]** submit, **[B]** close).

### 🚀 2. Win32 Window Elevation & Process-Tree Session Tracker
- **Multi-Tree Polling Engine**: Recursively queries parent-child process relationships (`sysinfo`) to track the actual game client process even when bootstrap starters close early.
- **Win32 Elevation**: Attaches thread inputs (`AttachThreadInput`), brings the game window to foreground (`SetForegroundWindow`, `BringWindowToTop`), and maximizes it.
- **Auto-Minimize / Auto-Restore**: Hides the launcher during gameplay and instantly un-minimizes upon game exit.

### 📊 3. Console History & Lifetime Statistics
- **Capsule Statistics**: Instant overview of Total Playtime, Total Games Played, Total Sessions, Today's Playtime, and Weekly Playtime.
- **Live "PLAYING NOW" Card**: Visual pulsing status badge with live real-time elapsed duration while a game is running.
- **Multi-Layout Switcher**: Switch between **⊞ Grid**, **▦ Compact Grid**, **☰ Detailed List**, and **⏱ Chronological Timeline** views.
- **Deep Analytics Modal**: First played date, last played date, average session duration, longest session, and full historical log.
- **Data Export**: Export your complete gaming history as JSON or CSV reports.

### 💾 4. Automated Save Game Backup & Restore
- Configurable backup engine triggered automatically upon game exit.
- **Override Mode**: Maintains the latest verified backup file.
- **Session Mode**: Generates timestamped snapshot versions for complete rollback protection.
- Instant 1-click restore functionality directly from the game's menu.

### 🎨 5. Dynamic Metadata, Audio Engine & Custom Themes
- **Steam Store CDN Scraper**: Automatically downloads high-resolution vertical box art, horizontal banners, logos, and genre tags.
- **Custom Game Tuning Adapters**: Engine-level configuration presets for Cyberpunk 2077, Elden Ring, God of War, GTA V, Red Dead Redemption 2, Marvel's Spider-Man, The Witcher 3, Unreal Engine, and Unity games.
- **Interactive Audio**: Two-layer audio engine with synthesized sound effects for navigation, launch, selection, and ambient background music playback.
- **6 Console Themes**: Neon Violet, PlayStation Blue, Xbox Green, Cyberpunk Red, Solar Gold, and OLED Dark.

---

## 🏗 Architecture & Codebase Design

GameFun implements a high-performance **hybrid architecture** combining native system capabilities in Rust with a fluid, hardware-accelerated frontend:

```
+-------------------------------------------------------------------------+
|                              GAMEFUN UI                                 |
|          (React 18 + TypeScript + Vite + 2D Spatial Focus Engine)       |
+--------------------+--------------------------------+-------------------+
                     |                                |
        Tauri IPC    | (JSON-RPC Invokes)             | Gamepad API Loop
                     v                                v
+------------------------------------+  +---------------------------------+
|          TAURI RUST CORE           |  |     Physical XInput Gamepad     |
|                                    |  +---------------------------------+
|  - SQLite Database (rusqlite)      |
|  - Process-Tree Monitor (sysinfo)  |
|  - Win32 Window Hooks (user32.dll) |
|  - Save Backup & Override Engine   |
|  - Steam Artwork & Tags Scraper    |
|  - Hardware Detection & Overlay    |
+------------------------------------+
```

### 1. Backend Core (`src-tauri/src/`)
- **`main.rs`**: Application entry point, Tauri setup, IPC command dispatcher, Win32 window elevation hooks, and background process tree monitor thread.
- **`hardware_detector.rs`**: Queries CPU, GPU, RAM, and display specs for system diagnostics.
- **`fps_overlay.rs`**: In-game performance and frame-rate HUD overlay helper.
- **`tuning_engine.rs`**: Game configuration file parser and graphics optimization engine.
- **`store_providers.rs`**: Steam library scanner and store metadata fetcher.
- **`database/migrations.rs`**: Embedded SQLite database schema initialization and migrations (`games`, `history`, `profile`, `settings`).

### 2. Frontend Layer (`src/`)
- **`App.tsx`**: Central application state machine, active view router, global shortcuts, and modal controllers.
- **`controller/ControllerManager.ts`**: High-frequency Gamepad API poller with deadzone filtering, action mapping, and haptic feedback triggers.
- **`controller/FocusManager.ts`**: Spatial navigation engine performing 2D nearest-neighbor candidate calculation with cross-axis penalty math.
- **`components/`**: Modular console UI widgets:
  - `VirtualKeyboard.tsx`: Controller-operated on-screen keyboard with React fiber state synchronization.
  - `ControllerTest.tsx`: Live controller input diagnostics and rumble motor testing.
  - `TuningView.tsx`: Graphics presets and configuration optimization view.
  - `ArtworkViewer.tsx`: Fullscreen artwork and wallpaper inspector.
- **`views/`**: Primary console pages (`HomeView.tsx`, `LibraryView.tsx`, `HistoryView.tsx`, `SearchView.tsx`, `ProfileView.tsx`, `SettingsView.tsx`).
- **`services/audioEngine.ts`**: Web Audio API synthesizer for UI sound effects and BGM.

---

## 💡 Why We Used This Architecture

| Architectural Choice | Why We Chose It | Comparison / Alternative Rejected |
| :--- | :--- | :--- |
| **Tauri 2.0 (Rust) instead of Electron** | **Resource efficiency & raw speed**. While running AAA games, memory and CPU overhead must be minimized. Tauri uses the native Windows WebView2 control and compiles to a native Rust binary, consuming **~30MB RAM** vs. Electron's **300MB–800MB**. | **Electron**: Heavy Chromium + Node.js bundle creates unnecessary thermal and memory contention during intensive gaming. |
| **Native Rust Win32 Hooks** | **Direct OS control**. Rust communicates directly with `windows-sys` (`user32.dll`, `kernel32.dll`) to perform thread input attachment, window elevation, and low-level process enumeration with zero C++ bridge latency. | **Node-ffi / Python wrappers**: Slower, unstable across Windows updates, and adds unnecessary runtime dependencies. |
| **Embedded SQLite (`rusqlite`)** | **Reliability & zero maintenance**. SQLite writes to a single file in `%APPDATA%`, providing ACID compliance, rapid querying across thousands of play sessions, and zero external database service requirements. | **JSON files / LocalStorage**: Prone to corruption during abrupt power-offs, crashes, and lacks structured indexing for complex queries. |
| **Custom 2D Spatial Focus Manager** | **True console navigation feel**. HTML standard tab-ordering is linear and completely unsuited for 2D grid interfaces. Our spatial manager calculates 2D geometric distances and cross-axis alignment penalties for intuitive navigation. | **Standard Tab Index**: Jumps erratically across 2D cards and fails to handle dynamic grid sizes properly. |

---

## 📦 Pre-built Direct Downloads

For immediate installation without setting up a build environment, ready-to-run release files are located in the `Direct_Download/` directory:

| Package File | Type | Recommended For |
| :--- | :--- | :--- |
| **`Direct_Download/GameFun_0.1.0_x64-setup.exe`** | **NSIS Installer** | Standard Windows setup with Desktop & Start Menu shortcuts. *(Recommended)* |
| **`Direct_Download/GameFun_0.1.0_x64_en-US.msi`** | **MSI Package** | Windows enterprise and silent deployment environments. |
| **`Direct_Download/gamefun.exe`** | **Portable Binary** | Standalone zero-install executable. Runs directly from any folder or USB drive. |

---

## 💻 Installation & Build Requirements

### End-User Requirements
- **Operating System**: Windows 10 (64-bit) or Windows 11 (64-bit)
- **Runtime**: Microsoft Edge WebView2 Evergreen Runtime (pre-installed on modern Windows)
- **Gamepad**: Any XInput-compatible controller (Xbox, PlayStation, 8BitDo, or generic USB gamepad via bridge)

### Developer Build Requirements
To compile GameFun from source, ensure the following tools are installed:
1. **Node.js**: `v18.0.0` or higher (LTS recommended)
2. **Rust Toolchain**: `v1.75.0` or higher (`rustup default stable-x86_64-pc-windows-msvc`)
3. **C++ Build Tools**: Visual Studio 2022 C++ Build Tools (with Windows 10/11 SDK)
4. **Tauri CLI**: Installed automatically via `package.json` dependencies

---

## 🔨 Building from Source

Follow these steps to build GameFun locally:

```powershell
# 1. Navigate into the Codebase directory
cd Codebase

# 2. Install frontend dependencies
npm install

# 3. Launch in development mode (hot-reloading frontend + compiled Rust backend)
npm run tauri dev

# 4. Build optimized production release bundles (NSIS, MSI, and Portable EXE)
npm run tauri build
```

The compiled binaries will be output to:
`Codebase/src-tauri/target/release/bundle/`

---

## 🚀 Developer Guide & Code Contributions

We welcome contributions! Here are guidelines for extending GameFun:

### 1. Adding New Win32 Commands (`src-tauri/src/main.rs`)
- Implement new commands using the `#[tauri::command]` attribute.
- Ensure thread safety: wrap shared states in `Arc<Mutex<T>>`.
- Always expose non-blocking asynchronous operations for file I/O or network requests.
- Register new commands in the `tauri::generate_handler![...]` macro inside `main()`.

### 2. Extending Game Tuning Adapters (`src/tuning/adapters/`)
- Create a new adapter file implementing the `GameTuningAdapter` interface.
- Define config file locations (e.g. `%LOCALAPPDATA%`, Documents folder, registry keys).
- Add options for Field of View (FOV), Motion Blur toggle, FPS limit uncapping, and Anti-Aliasing adjustments.
- Register the adapter in `src/tuning/adapters/registry.ts`.

### 3. Spatial Navigation Best Practices (`src/controller/FocusManager.ts`)
- Any interactive element intended for controller selection MUST include an accessible class or attribute (e.g., `button`, `input`, `.card`, `tabindex="0"`).
- When creating modals, apply `.modal-container` to lock controller focus strictly within the dialog until dismissed.

### 4. Coding Standards & Tooling
- **TypeScript**: Strict type checking enabled (`strict: true`). Avoid using `any`.
- **Rust**: Run `cargo clippy` and `cargo fmt` before submitting pull requests.
- **CSS**: Glassmorphic theme variables defined in `src/styles/base.css`. Use CSS variables (`var(--accent)`, `var(--bg-glass)`) rather than hard-coded colors.

---

## 📁 Folder Structure

```
GameFun/
├── README.md                          # Comprehensive project documentation
├── Direct_Download/                   # Ready-to-run installation binaries
│   ├── GameFun_0.1.0_x64-setup.exe    # NSIS Windows setup wizard
│   ├── GameFun_0.1.0_x64_en-US.msi    # MSI enterprise installer
│   ├── gamefun.exe                    # Portable standalone executable
│   └── QUICK_START.txt                # Quick launch instructions
└── Codebase/                          # Full source code distribution
    ├── package.json                   # Frontend scripts and dependencies
    ├── tsconfig.json                  # TypeScript compiler settings
    ├── vite.config.ts                 # Vite bundler configuration
    ├── index.html                     # Frontend entry HTML
    ├── .gitignore                     # Git exclusions
    ├── src/                           # React 18 + TypeScript application
    │   ├── App.tsx                    # Main state machine & router
    │   ├── controller/                # Controller input & 2D spatial navigation
    │   ├── components/                # Modular UI components & modals
    │   ├── views/                     # Main views (Home, Library, History, etc.)
    │   ├── services/                  # Web Audio synthesizer & services
    │   ├── styles/                    # Modular console stylesheets
    │   └── tuning/                    # Game graphics tuning adapters
    └── src-tauri/                     # Rust backend & Tauri 2.0 configuration
        ├── Cargo.toml                 # Rust dependencies
        ├── tauri.conf.json            # Tauri window and packaging settings
        ├── icons/                     # Application icons
        └── src/                       # Rust source modules (Win32, SQLite, IPC)
```

---

## 📄 License & Acknowledgments

- **License**: Released under the [MIT License](LICENSE).
- **Built With**: [Tauri](https://tauri.app), [React](https://react.dev), [sysinfo](https://github.com/GuillaumeGomez/sysinfo), and [rusqlite](https://github.com/rusqlite/rusqlite).
- Designed with passion for PC gamers who love the console couch experience.
