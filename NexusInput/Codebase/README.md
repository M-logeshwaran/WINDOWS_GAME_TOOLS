# 🕹️ NexusInput — Universal DirectInput to XInput Controller Bridge

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20x64-blue.svg?style=for-the-badge&logo=windows)](https://microsoft.com/windows)
[![Driver](https://img.shields.io/badge/Driver-ViGEmBus%20Kernel%20Driver-red.svg?style=for-the-badge)](https://github.com/ViGEm/ViGEmBus)
[![Language](https://img.shields.io/badge/Python-3.10+-3776AB.svg?style=for-the-badge&logo=python)](https://python.org)
[![GUI](https://img.shields.io/badge/GUI-PyQt5-41CD52.svg?style=for-the-badge&logo=qt)](https://riverbankcomputing.com)
[![Input](https://img.shields.io/badge/Input-Pygame%20%2F%20SDL2-FFD43B.svg?style=for-the-badge)](https://pygame.org)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](LICENSE)

> **NexusInput** (GameFun Controller Bridge) is a high-performance, low-latency joystick translation layer for Windows. It captures input from any legacy, generic, or non-standard **DirectInput / HID / USB / Bluetooth** joystick and converts it in real time into a native virtual **XInput (Xbox 360)** gamepad via the kernel-level ViGEmBus driver.

---

## 📖 Table of Contents
1. [The Motive & Problem Statement](#-the-motive--problem-statement)
2. [What NexusInput Does](#-what-nexusinput-does)
3. [Key Features](#-key-features)
4. [Architecture & Codebase Design](#-architecture--codebase-design)
5. [Why We Used This Architecture](#-why-we-used-this-architecture)
6. [Pre-built Direct Downloads](#-pre-built-direct-downloads)
7. [Installation & Requirements](#-installation--requirements)
8. [Running & Building from Source](#-running--building-from-source)
9. [Developer Guide & Code Contributions](#-developer-guide--code-contributions)
10. [Folder Structure](#-folder-structure)
11. [License & Acknowledgments](#-license--acknowledgments)

---

## 🎯 The Motive & Problem Statement

### The Legacy Controller Roadblock on Modern Windows
Modern Windows games overwhelmingly require the **Microsoft XInput API**. When players connect:
- Budget generic USB double-vibration gamepads (e.g. Twin USB, DragonRise, ShanWan)
- Legacy DirectInput gamepads (PlayStation 2 / 3 USB adapters, Logitech Dual Action)
- Flight simulation sticks, HOTAS systems, and arcade fighting sticks
- Older Bluetooth HID controllers

...modern games like *Elden Ring*, *Forza Horizon*, *Cyberpunk 2077*, *FIFA / EA Sports FC*, and Xbox Game Pass titles completely ignore them or produce broken axis mappings (such as looking at the ceiling constantly or inverted triggers).

Commercial software or cumbersome emulator tools (like x360ce or JoyToKey) frequently suffer from:
- Broken anti-cheat compatibility (because they hook local DLLs like `xinput1_3.dll`).
- Complex manual calibration for every single button.
- Lack of automatic per-game profile detection.
- Heavy background CPU usage.

### The NexusInput Solution
**NexusInput** resolves this at the system level. By leveraging the industry-standard **ViGEmBus (Virtual Gamepad Emulation Bus)** kernel driver, NexusInput spawns a genuine virtual Microsoft Xbox 360 controller at the OS driver level. Games and anti-cheat systems see an authentic Xbox 360 device with zero DLL hooking, while NexusInput transparently polls physical DirectInput devices, normalizes raw axes, applies radial deadzones, and feeds inputs with sub-millisecond overhead.

---

## 🌟 What NexusInput Does

1. **Hardware Ingestion**: Intercepts raw axes, buttons, hats, and D-pads from any DirectInput/HID/USB/BT joystick using SDL2/Pygame.
2. **Smart Auto-Mapping**: Automatically calculates and assigns the optimal layout out-of-the-box based on the physical device's axis and button topology.
3. **Kernel-Mode Emulation**: Communicates with the ViGEmBus kernel driver via `vgamepad`, updating a virtual Xbox 360 controller state that all Windows games natively accept.
4. **Per-Game Auto Profile Switching**: Uses background process monitoring (`psutil`) to automatically swap button layouts and calibrations the moment your game `.exe` launches.
5. **Live Diagnostics**: Visualizes physical input values side-by-side with virtual Xbox 360 output states in real time.
6. **System Tray Daemon**: Minimizes silently to the Windows system tray to keep your desktop clean while you play.

---

## ✨ Key Features

### 🔌 1. Smart Automatic Mapping (Zero Setup Required)
- Plug in any unknown generic joystick and NexusInput immediately recognizes it.
- Dynamically assigns A/B/X/Y face buttons, shoulder bumpers (LB/RB), analog triggers (LT/RT), stick push buttons (L3/R3), D-pad hats, and dual analog thumbsticks without manual calibration.

### 🕹️ 2. 1-Click Layout Presets
- Switch between battle-tested controller profiles instantly:
  - **Generic USB Joystick**: Standard 12-button dual analog controller.
  - **PlayStation-Style DInput**: PS2/PS3 USB adapters and DualShock layout mappings.
  - **Xbox-Style DInput**: Standard ABXY layout.
  - **Flight Stick / Basic**: Throttle, rudder, and flight stick button assignment.

### ⚡ 3. Ultra-Low Latency Polling Engine
- Selectable hardware polling frequencies:
  - **500 Hz (2ms)**: Ultra-fast competitive response time for fighting games and racing.
  - **250 Hz (4ms)**: Balanced low-latency gaming.
  - **125 Hz (8ms)**: Standard USB polling rate with minimal CPU consumption.

### 🎯 4. Per-Game Process Auto-Switching
- Assign custom profile layouts to specific game executables (e.g. `fifa23.exe`, `eldenring.exe`, `forza.exe`).
- An asynchronous background monitor detects active game windows and switches mappings on-the-fly without needing to open the app.

### 📊 5. Real-Time Hardware Diagnostic Visualizer
- Real-time display showing physical input states alongside virtual Xbox 360 output.
- Visual axis deviation circles, trigger pressure bars, and button actuation highlights.
- Visual calibration sliders for radial deadzones and trigger activation thresholds.

### 🔕 6. Windows System Tray Integration & UAC Driver Helper
- Runs in the background without taskbar clutter.
- Built-in detection for the ViGEmBus driver with one-click UAC-elevated installer execution if not present.

---

## 🏗 Architecture & Codebase Design

NexusInput is structured with strict separation of concerns between core device polling, driver communication, and the Qt graphical interface:

```
+-------------------------------------------------------------------------+
|                           NEXUSINPUT GUI                                |
|          (PyQt5 User Interface + QThread Worker + Tray Icon)            |
+--------------------+--------------------------------+-------------------+
                     |                                |
       Signal / Slot | Config I/O                     | User Remapping
                     v                                v
+------------------------------------+  +---------------------------------+
|            CORE ENGINE             |  |      PHYSICAL CONTROLLER        |
|            (core.py)               |  | (DirectInput / HID via Pygame)  |
|                                    |  +----------------+----------------+
|  - Axis Normalization & Deadzone   |                   |
|  - Smart Auto-Mapping Detection    |                   | SDL2 Events
|  - Profile Manager (JSON Storage)  |                   v
|  - Process Auto-Switcher (psutil)  +<------------------+
|  - vgamepad / ViGEmBus Bridge      |
+--------------------+---------------+
                     |
                     | VX360Gamepad Updates
                     v
+----------------------------------------------------+
|               ViGEmBus KERNEL DRIVER               |
|      (Creates Virtual Microsoft Xbox 360 Pad)      |
+--------------------+-------------------------------+
                     |
                     v
+----------------------------------------------------+
|               MODERN WINDOWS GAMES                 |
|             (Native XInput Compatibility)          |
+----------------------------------------------------+
```

### 1. Engine Core (`core.py`)
- **Device Management**: Initializes SDL2 joystick subsystems via `pygame.joystick`.
- **Normalization Pipeline**: Remaps non-standard physical axis ranges (`[-32768, 32767]`, `[0, 255]`, or inverted Y-axes) into standardized floating-point values `[-1.0, 1.0]`.
- **Deadzone Filtering**: Applies radial deadzone algorithms to eliminate stick drift on aging hardware.
- **ViGEmBus Driver Interface**: Directly manipulates `vgamepad.VX360Gamepad()`, translating mapped buttons to `vg.XUSB_BUTTON` bitmasks and triggers to byte values `[0, 255]`.
- **Process Auto-Switcher**: Background polling thread that queries active Windows processes using `psutil` and switches the active controller profile when a registered game EXE is running.

### 2. GUI Layer (`gui.py`)
- **`MainWindow`**: Tabbed interface built with `PyQt5`.
- **`WorkerThread` (`QThread`)**: High-frequency asynchronous loop decoupling gamepad polling from UI rendering to guarantee zero frame drops in the UI.
- **Diagnostics Canvas**: Real-time visual meters showing physical axis positions vs. virtual Xbox stick output.
- **System Tray**: Hides the main window to the notification area and provides right-click quick controls.

### 3. Application Entry (`main.py`)
- Configures global unhandled exception hooks (`sys.excepthook`) to capture errors into `gamefun_error.log`.
- Handles command-line arguments (e.g. `--minimized` for silent startup).

---

## 💡 Why We Used This Architecture

| Architectural Choice | Why We Chose It | Comparison / Alternative Rejected |
| :--- | :--- | :--- |
| **ViGEmBus Virtual Bus Driver** | **100% Anti-Cheat and Game Compatibility**. ViGEmBus operates at the Windows kernel level. Games recognize the controller as an authentic hardware Xbox 360 controller with signed Microsoft drivers. | **DLL Hooking (x360ce / xinput1_3.dll)**: Triggers anti-cheat bans in multiplayer games (Easy Anti-Cheat, BattlEye, Vanguard) and does not work on UWP / Xbox Game Pass games. |
| **Pygame (SDL2) for Hardware Input** | **Broadest controller compatibility**. SDL2 supports thousands of vintage and modern USB/BT gamepads, steering wheels, and arcade sticks without requiring vendor-specific drivers. | **Raw Windows Win32 DirectInput API**: Extremely verbose, fragile with modern multi-axis controllers, and lacks standardized axis topologies. |
| **Decoupled Engine (`core.py`) & GUI (`gui.py`)** | **Modularity and headless flexibility**. The core engine can run as a background service, CLI daemon, or be embedded into other launchers without initializing Qt. | **Coupled monolithic scripts**: Impedes unit testing, prevents headless background execution, and complicates multi-process maintenance. |
| **PyQt5 GUI with QThread Polling** | **Smooth 60FPS UI + Low latency polling**. Decoupling the input polling loop onto a dedicated worker thread ensures USB polling never stutters due to UI painting. | **Tkinter**: Limited custom rendering capabilities and poor high-DPI scaling on Windows 10/11. |

---

## 📦 Pre-built Direct Downloads

For immediate use without compiling or installing Python, ready-to-run release files are located in the `Direct_Download/` directory:

| Package File | Description | Usage |
| :--- | :--- | :--- |
| **`Direct_Download/Game_Fun.exe`** | **Standalone Windows Executable** | Double-click to run. No Python installation required! |
| **`Direct_Download/ViGEmBusSetup_x64.msi`** | **ViGEmBus Kernel Driver** | Run once to install the virtual gamepad bus driver. |
| **`Direct_Download/profiles/`** | **Preset Controller Profiles** | Pre-configured mapping profiles ready for use. |

---

## 💻 Installation & Requirements

### End-User Requirements
- **Operating System**: Windows 10 (64-bit) or Windows 11 (64-bit)
- **Driver**: **ViGEmBus Driver** (Included in `Direct_Download/ViGEmBusSetup_x64.msi`)
- **Controller**: Any generic USB/Bluetooth DirectInput gamepad, flight stick, or adapter

### Developer Build Requirements
To run or build NexusInput from source:
1. **Python**: `3.10` or higher
2. **PIP Packages**: `PyQt5`, `pygame`, `vgamepad`, `psutil`, `pyinstaller`

---

## 🔨 Running & Building from Source

### Running from Source
```powershell
# 1. Navigate into the Codebase directory
cd Codebase

# 2. (Optional) Create and activate a virtual environment
python -m venv .venv
.venv\Scripts\activate

# 3. Install required packages
pip install -r requirements.txt

# 4. Run NexusInput
python main.py
```

### Compiling Standalone Executable with PyInstaller
```powershell
# Build standalone binary using the included spec file
pyinstaller GameFun.spec
```
The resulting executable will be generated in `dist/Game_Fun.exe`.

---

## 🚀 Developer Guide & Code Contributions

We welcome enhancements from controller enthusiasts and developers!

### 1. Adding New Hardware Presets (`core.py`)
- Add device layouts to `PRESETS` in `core.py`:
  ```python
  "My New Controller Preset": {
      "buttons": {"CROSS": 0, "CIRCLE": 1, "SQUARE": 2, "TRIANGLE": 3, ...},
      "axes": {"LEFT_X": 0, "LEFT_Y": 1, "RIGHT_X": 2, "RIGHT_Y": 3, ...},
      "deadzone": 0.15
  }
  ```
- Define default axis mappings, trigger thresholds, and stick deadzones.

### 2. Extending Deadzone & Anti-Deadzone Math
- Implement non-linear response curves (exponential, sigmoid) in `core.py:normalize_axis()`.
- Add anti-deadzone compensation for games with unconfigurable built-in inner deadzones.

### 3. Coding Standards
- **Python**: Follow PEP 8 guidelines. Format code using `black` or `ruff`.
- **Type Hints**: Use Python type annotations (`str | None`, `tuple[float, float]`).
- **Threading**: Never call UI widgets directly from worker threads; always emit Qt signals.

---

## 📁 Folder Structure

```
NexusInput/
├── README.md                          # Comprehensive project documentation
├── Direct_Download/                   # Ready-to-run portable distribution
│   ├── Game_Fun.exe                   # Standalone binary
│   ├── ViGEmBusSetup_x64.msi          # Virtual gamepad kernel driver
│   ├── profiles/                      # Controller mapping profiles
│   └── QUICK_START.txt                # Quick start instructions
└── Codebase/                          # Full source code distribution
    ├── main.py                        # Application entry & crash logger
    ├── core.py                        # Input polling engine & ViGEmBus bridge
    ├── gui.py                         # PyQt5 user interface & visualizer
    ├── GameFun.spec                   # PyInstaller build specification
    ├── requirements.txt               # Python package dependencies
    ├── .gitignore                     # Git exclusions
    └── profiles/                      # Saved user controller profiles
```

---

## 📄 License & Acknowledgments

- **License**: Released under the [MIT License](LICENSE).
- **Driver**: Powered by the [ViGEmBus Driver](https://github.com/ViGEm/ViGEmBus) by Nefarius.
- **Built With**: [Pygame](https://pygame.org), [PyQt5](https://riverbankcomputing.com), [vgamepad](https://github.com/yannbouteiller/vgamepad), and [psutil](https://github.com/giampaolo/psutil).
