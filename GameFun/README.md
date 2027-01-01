<div align="center">

<img src="../assets/gamefun_hero.svg" alt="GameFun Animated Banner" width="100%" />

# 🕹️ GameFun

**A fullscreen, controller-first PC game launcher, hardware-aware config tuner, and real-time FPS overlay for Windows.**

[← Back to Root](../README.md) • [Direct Download (`v0.1.0`)](./Direct_Download/README.md) • [Source Code (`v0.3.0`)](./Codebase/README.md)

</div>

---

## ✨ What Is GameFun?

GameFun transforms your Windows PC into a **console-style Big Picture hub**. Instead of clicking through tiny desktop windows with a mouse across 8 different storefronts, you sit back with a controller and browse, launch, back up, tune, and measure every game from one sleek dark interface.

### Key Highlights
- **Controller-First Navigation:** Spatial 2D D-Pad / Stick focus engine (`FocusManager`), adaptive Xbox/PlayStation button prompts, built-in **Virtual Keyboard**, and a **Controller Tester**.
- **8-Store Discovery & Scanning:** Automatically detects installed games via Windows registry & local manifests for **Steam, Epic Games, GOG, EA App, Ubisoft Connect, Battle.net, Rockstar Games, and Xbox**.
- **Play History & Live Sessions:** Tracks every launch inside SQLite (`history` + `game_sessions`) with Grid, List, and Timeline views.
- **Hardware-Aware Auto-Tuning:** Detects your GPU/RAM/CPU tier (`entry`, `mid`, `high`, `enthusiast`) and safely edits real game config files across **10 dedicated & engine adapters** with automatic backup & rollback.
- **Live ETW FPS Overlay:** Native Windows Event Tracing for Windows (ETW) frame tracker rendered in a lightweight GDI overlay window.
- **Custom Audio Engine:** 6 UI sound events (`nav`, `switch`, `launch`, `error`, `notification`, `startup`) with support for custom user audio files.

---

## 🧭 Choose Your Folder

| Folder | Version | Best For | Key Files |
| :--- | :---: | :--- | :--- |
| [**`Direct_Download/`**](./Direct_Download/README.md) | `0.1.0` | **Players** who just want to install or run GameFun right away | `GameFun_0.1.0_x64-setup.exe`, `GameFun_0.1.0_x64_en-US.msi`, portable `gamefun.exe`, `QUICK_START.txt` |
| [**`Codebase/`**](./Codebase/README.md) | `0.3.0` | **Developers & tinkerers** who want the latest features (v0.3.0), want to build from source, or add new game adapters | Tauri v2 + Rust backend (`src-tauri/`) + React/TypeScript frontend (`src/`) |

> [!NOTE]
> **Version Notice:** The pre-compiled executables in `Direct_Download/` are from the `v0.1.0` release, while the source code in `Codebase/` is at **`v0.3.0`** (with newer features like expanded tuning adapters, audio engine, and ETW FPS diagnostics). Build from `Codebase/` to run the newest version!

---

## 🔄 How GameFun Fits Together

```mermaid
flowchart TB
    User["🎮 Player (Controller / Keyboard / Mouse)"] --> UI["GameFun Window (1280×800+, Frameless Fullscreen)"]
    UI --> Views["7 Views: Home • Library • Tuning • Search • History • Profile • Settings"]
    Views --> IPC["Tauri v2 IPC Bridge (49 Commands)"]
    IPC --> Rust["Rust Native Core"]
    Rust --> DB[("SQLite (7 Tables)")]
    Rust --> Stores["8 PC Game Stores"]
    Rust --> Win32["Win32 APIs (Registry, ETW, GDI Overlay, Process Monitor)"]
```

---

## 💡 How You Can Use & Improve It

- **Living-room TV PC:** Set GameFun to launch on startup and pair it with a wireless controller for a clean console dashboard.
- **Safe config tweaking:** Test lower/higher graphics presets for Cyberpunk 2077, Elden Ring, RDR2, GTA V, God of War, Spider-Man, Witcher 3, Unreal, Unity, or Source games — always with one-click backup restore.
- **Contribute a new game:** Check [`Codebase/src/tuning/adapters/README.md`](./Codebase/src/tuning/adapters/README.md) to add support for your favorite title in a single TypeScript file.
- **Using a generic USB / PS2 controller?** Run [**NexusInput**](../NexusInput/README.md) alongside GameFun so Windows sees it as a native Xbox 360 gamepad.
