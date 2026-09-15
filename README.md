# 🎮 Windows_Games_Tools

A comprehensive open-source suite of high-performance tools designed to transform Windows into a seamless, console-grade gaming platform.

---

## 📦 Projects Included

| Project | Description | Technology Stack |
| :--- | :--- | :--- |
| [**GameFun**](./GameFun/) | **Premium Console Gaming Launcher & Dashboard**<br>A 100% controller-navigable console interface, process-tree playtime tracker, Win32 game window elevation, automated save backups, and analytics. | **Tauri 2.0**, **Rust**, **React 18**, **TypeScript**, **SQLite** |
| [**NexusInput**](./NexusInput/) | **Universal DirectInput to XInput Controller Bridge**<br>Converts any generic USB, Bluetooth, or legacy DirectInput joystick into a native virtual Xbox 360 controller via ViGEmBus kernel driver. | **Python 3.10+**, **PyQt5**, **Pygame / SDL2**, **ViGEmBus**, **vgamepad** |

---

## 🚀 Quick Overview

### 1. GameFun (Console Launcher)
- **100% Controller-First 2D Spatial Navigation**: Seamless D-pad and analog stick traversal with modal focus trapping.
- **Multi-Tree Process Tracker**: Tracks the real game client even when bootstrap launchers (Unreal, Unity) exit early.
- **Win32 Window Elevation**: Automatically brings game windows to the front and restores GameFun on exit.
- **Save Backup & Cloud Sync Prep**: Automatic snapshots and one-click restore.
- **Console History Dashboard**: Deep playtime analytics, lifetime stats, and CSV/JSON export.

👉 [**Read GameFun Full Documentation**](./GameFun/README.md)

### 2. NexusInput (Controller Bridge)
- **Universal Hardware Translation**: Makes old/generic budget USB gamepads, flight sticks, and PS2/PS3 adapters work in all modern PC games.
- **Smart Auto-Mapping**: Instantly maps axes and buttons out-of-the-box.
- **Kernel-Level Emulation**: Creates a genuine virtual Xbox 360 controller via ViGEmBus (no anti-cheat issues).
- **Per-Game Auto-Switching**: Automatically changes controller profiles based on the active game executable.
- **Low-Latency Polling**: Configurable up to 500 Hz (2ms).

👉 [**Read NexusInput Full Documentation**](./NexusInput/README.md)

---

## 📁 Repository Layout

```
Windows_Games_Tools/
├── README.md                          # Repository root guide
├── GameFun/                           # Project 1: Console Launcher
│   ├── README.md                      # GameFun deep documentation
│   ├── Direct_Download/               # Ready-to-run installers (NSIS, MSI, Portable)
│   └── Codebase/                      # Tauri + Rust + React source code
└── NexusInput/                        # Project 2: Controller Bridge Layer
    ├── README.md                      # NexusInput deep documentation
    ├── Direct_Download/               # Ready-to-run standalone binary & ViGEmBus driver
    └── Codebase/                      # Python + PyQt5 + ViGEmBus source code
```

---

## 📄 License
Both projects are distributed under the **MIT License**.
