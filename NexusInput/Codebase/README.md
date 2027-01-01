<div align="center">

<img src="../../assets/nexusinput_bridge_flow.svg" alt="NexusInput Real-Time Signal Loop" width="100%" />

# 🐍 `NexusInput/Codebase/` — Python Developer Guide

**Complete source code for NexusInput: a PyQt5 desktop app bridging raw `pygame` joystick inputs to virtual Xbox 360 controllers via `vgamepad` (ViGEmBus).**

[← Repository Root](../../README.md) • [← NexusInput](../README.md) • [Profiles (`profiles/`)](./profiles/README.md)

</div>

---

## 📁 File & Folder Breakdown

| File / Folder | Lines | Purpose |
| :--- | :---: | :--- |
| `main.py` | ~54 | Crash-safe entry point: installs a global `sys.excepthook` that writes tracebacks to `gamefun_error.log` and shows a friendly `QMessageBox`. Supports `--minimized` CLI flag for tray-only startup. |
| `core.py` | ~709 | Pure controller engine (**7 classes** — see below), ViGEmBus driver detector/installer, and **5 built-in presets**. Zero GUI dependency. |
| `gui.py` | ~1,131 | `MainWindow` PyQt5 GUI (**5 tabs**), system tray integration, Windows registry autostart (`CurrentVersion\Run`), theme toggle, live tester, visual binding capture, and `125 / 250 / 500 Hz` poll-rate switcher. |
| `requirements.txt` | 3 | Pinned dependencies: `PyQt5==5.15.10`, `pygame==2.5.2`, `vgamepad==0.1.0`. |
| `GameFun.spec` | ~45 | PyInstaller build spec bundling `main.py` + `vgamepad` binaries (`collect_all('vgamepad')`) into a windowed single-file `.exe` (with `upx=True`, `console=False`). |
| [**`profiles/`**](./profiles/README.md) | 4 JSONs | Saved per-controller button/axis/hat mappings and deadzone settings. |

> [!NOTE]
> **Historical naming note:** `main.py`, `gamefun_error.log`, and `GameFun.spec` still carry the original `"GameFun"` label from when both tools were created side-by-side under the same umbrella.

---

## 🧩 Core Architecture (`core.py` — 7 Classes)

| Class | Role |
| :--- | :--- |
| `NormalizedState` | Dataclass snapshot holding one poll frame: `buttons`, `axes` (`[-1.0, 1.0]`), and `hats`. |
| `PhysicalController` | Wraps a single `pygame.joystick.Joystick` and returns a `NormalizedState` on `poll()`. |
| `InputManager` | Initializes `pygame` joystick subsystem, scans hot-plugged pads, pumps OS events, and polls all controllers. |
| `VirtualXbox360Pad` | Manages one ViGEmBus virtual Xbox 360 device via `vgamepad` (`init_pad`, `set_button`, `set_axis`, `update`, `reset`). |
| `RemapEngine` | Applies profile mappings plus per-axis **deadzone**, **sensitivity**, and **invert** transforms to produce XInput state. |
| `GameProcessWatcher` | Optional background watcher polling active `.exe` names every `2.0s` (when `psutil` is installed) to auto-switch profiles. |
| `ProfileManager` | Loads/saves controller JSON profiles & game auto-switch rules inside [`profiles/`](./profiles/README.md). |

---

## 🖥️ GUI Tabs (`gui.py`)

```mermaid
flowchart LR
    MW["MainWindow (PyQt5)"]
    MW --> T1["Dashboard\n(Driver status, Tray, Autostart, Rescan)"]
    MW --> T2["Visual Gamepad Mapper\n(Presets, Invert, Calib, Click-to-Bind)"]
    MW --> T3["Live Tester\n(Real-time virtual X360 readout)"]
    MW --> T4["Game Auto-Switching\n(.exe → Profile rules)"]
    MW --> T5["Diagnostics & Settings\n(125/250/500 Hz, Theme toggle)"]
```

---

## 🛠️ Built-In Controller Presets (`core.py`)

1. `Generic USB Joystick (Standard)`
2. `Twin USB / PS2 Adapter (Axes 0,1,2,3)`
3. `Twin USB / PS2 Adapter (Axes 0,1,2,4)`
4. `Xbox Style (A/B/X/Y)`
5. `PlayStation Style (✕/◯/▢/△)`

---

## 📦 Run & Package Commands

```powershell
# Run from source
pip install -r requirements.txt
pip install psutil                  # Optional: enables GameProcessWatcher auto-switching
python main.py                      # Normal GUI launch
python main.py --minimized          # Start straight in system tray

# Build standalone Windows .exe with PyInstaller
pip install pyinstaller
pyinstaller GameFun.spec
```
