<div align="center">

<img src="../../assets/mobile_pc_controller_hero.svg" alt="NexusPad Codebase Banner" width="100%" />

# 💻 `MOBILE_PC_CONTROLLER/Codebase/` — Developer Guide (`v3.3.0`)

**Complete source code for NexusPad: a native Kotlin Android app (`minSdk 28`, `targetSdk 34`) paired with a Python PyQt5 Windows desktop companion using ViGEmBus and Win32 `SendInput`.**

[← Repository Root](../../README.md) • [← NexusPad](../README.md) • [Direct Download (`v3.3`)](../Direct_Download/README.md)

</div>

---

## 🧰 Tech Stack & Versions

| Layer | Technology | Version / Target | Role |
| :--- | :--- | :---: | :--- |
| **Android App** | Kotlin + Android Gradle Plugin | `minSdk 28` / `targetSdk 34` / `Java 17` | Portrait hub (`Connect`, `Touchpad`, `Keyboard`, `Media`) + landscape multi-touch gamepad canvas |
| **Android UI** | AppCompat + Material + Custom Canvas Views | `core-ktx 1.13.1`, `appcompat 1.7.0`, `material 1.12.0` | Dark `#0B0E17` UI, `ScanningGraphicView`, `SplashOverlayView`, freeform `GamepadCanvasView` |
| **Bluetooth Mode** | Android `BluetoothHidDevice` | `SUBCLASS2_GAMEPAD` | Standalone gamepad HID transport (paused automatically when Wi-Fi is live) |
| **PC Companion** | Python 3 + `PyQt5` | `>= 5.15.0` | 6-view desktop shell (`Dashboard`, `Pairing`, `Visual Tester`, `Button Mapping`, `Settings`, `Activity`) + system tray |
| **Virtual Xbox Pad** | `vgamepad` (ViGEmBus) | `>= 0.1.0` | Parallel `P1`–`P4` `VX360Gamepad` instances with delta-dirty updates |
| **Desktop Input** | `win_input.py` (`ctypes` `user32.SendInput`) | Zero external deps | Injects Touchpad mouse, Keyboard keys/Unicode text, and Media keys on 64-bit Windows |
| **PC Packaging** | PyInstaller (`build_exe.py`) | `--onefile --windowed` | Bundles `main.py`, `vgamepad`, and `pc_app/assets/` into a standalone `.exe` |

---

## 📁 Folder Structure

| Path | Purpose |
| :--- | :--- |
| **`pc_app/main.py`** | PyQt5 main window (`900×600` min), sidebar navigation, system tray, settings controls, and live updates. |
| **`pc_app/core.py`** | Parallel multi-player UDP router (`P1`–`P4`), `deviceId` tracking, button remapping, rumble forwarding, Windows autostart registry helper, and `SO_EXCLUSIVEADDRUSE` socket binding. |
| **`pc_app/win_input.py`** | Zero-dependency Win32 `SendInput` wrapper (`ctypes`) for mouse moves/clicks/scroll, virtual keys, Unicode text, and media keys. |
| **`pc_app/widgets.py`** | Custom Qt widgets: `SplashScreen`, `PerformanceChartWidget`, `QrPlaceholderWidget` (disabled), and `XboxControllerTesterWidget`. |
| **`pc_app/build_exe.py`** | Slim PyInstaller build script (~19.5 MB `.exe`) stripping unused Qt QML/OpenGL/WebGL binaries and outputting to `releases/`. |
| **`pc_app/requirements.txt`** | Python dependencies (`PyQt5>=5.15.0`, `vgamepad>=0.1.0`). |
| **`pc_app/assets/`** | Generated app logo (`nexuspad.png`), icon (`nexuspad.ico`), and console chime (`startup_chime.wav`). |
| **`android/app/src/main/java/com/nexusinput/pad/`** | Full Kotlin source: `MainActivity.kt`, `model/` (`ControlConfig`, `ControllerState`, `LayoutProfile`, `LayoutRepository`), `service/` (`HapticsEngine`), `transport/` (`TransportManager`, `WifiUdpTransport`, `BluetoothHidTransport`, `HidDescriptor`), and `ui/` (`GamepadCanvasView`, `Dialogs`, `ScanningGraphicView`, `SplashOverlayView`, `ThemePalette`). |
| **`android/app/src/main/res/`** | Adaptive launcher icon, dark dialog drawable, brand drawables, colors/strings/themes, and `raw/startup_chime.wav`. |
| **`android/local.properties.example`** | Template showing where to set `sdk.dir` for local Gradle builds. |
| **`tools/generate_assets.py`** | Regenerates all brand logos, `.ico`, and stereo startup chime `.wav` for both PC and Android (uses `Pillow` + `numpy`). |
| **`pc_receiver/`** | Legacy v1 CLI UDP receiver script kept for reference only — **do not run alongside `pc_app`**. |

---

## 📡 Binary UDP Wire Protocol (Port `42420`)

Little-endian binary frames starting with magic **`"NP"`** (`0x4E 0x50`) and protocol version **`1`**:

| Opcode | Packet | Direction | Format / Notes |
| :---: | :--- | :---: | :--- |
| `0x01` | State Report | Phone → PC | 21 B legacy or **25 B** (`seq u16`, `mode u8`, `buttons u32`, `lt/rt u8`, `lx/ly/rx/ry i16`, `deviceId u32`) |
| `0x02` | Discovery Ping | Phone → LAN | 4 B header broadcast to locate active PC receivers |
| `0x03` | Discovery Pong | PC → Phone | 4 B header + UTF-8 PC hostname |
| `0x04` | Mode Switch | Phone → PC | 5 B (or 9 B with `deviceId`) — switches UI metadata without creating a second pad |
| `0x05` | Rumble Feedback | PC → Phone | 6 B (`largeMotor u8`, `smallMotor u8`) |
| `0x06` | Heartbeat | Phone → PC | 12 B (or 16 B with `deviceId`) — tracks live RTT latency |
| `0x07` | Player Assign | PC → Phone | 5 B (`slot u8` in `1..4` for `P1`–`P4`) |
| `0x10` | Mouse / Touchpad | Phone → PC | 9 B (`action u8`, `dx i16`, `dy i16`) |
| `0x11` | Keyboard Key | Phone → PC | 6 B (`modFlags u8`, `vkCode u8`) |
| `0x12` | Unicode Text | Phone → PC | 6 B header + UTF-8 payload |
| `0x13` | Media Control | Phone → PC | 5 B (`mediaCmd u8`) |

---

## 🛠️ Build & Run From Source

### 1. Windows PC Companion (`pc_app/`)
```powershell
cd MOBILE_PC_CONTROLLER/Codebase/pc_app
pip install -r requirements.txt
python main.py                    # Launch desktop GUI directly

# Optional: build standalone .exe
pip install pyinstaller
python build_exe.py
```

### 2. Android App (`android/`)
Prerequisites: **JDK 17**, **Android SDK 34** (`platform-tools`, `platforms;android-34`, `build-tools;34.0.0`), and **Gradle 8.7+** (or Android Studio).

```powershell
cd MOBILE_PC_CONTROLLER/Codebase/android
Copy-Item local.properties.example local.properties
# Edit local.properties and set sdk.dir to your Android SDK path

gradle assembleRelease
# Output: app/build/outputs/apk/release/app-release.apk
```
*(In `app/build.gradle.kts`, release builds sign with the debug keystore by default so APKs install directly without external keystore setup.)*

### 3. Regenerate Brand Assets (`tools/`)
```powershell
cd MOBILE_PC_CONTROLLER/Codebase
pip install pillow numpy
python tools/generate_assets.py
```

---

## 🔌 Feature Status Note

- **Implemented & live:** Wi-Fi UDP `P1`–`P4` XInput, `deviceId` single-pad persistence, Bluetooth HID standalone mode, Touchpad (`0x10`), Keyboard/Text (`0x11`/`0x12`), Media (`0x13`), Analog stick sensitivity (`0.5×–2.0×`), Trigger pressure ON/OFF, freeform layout editor + HUD Lock toggle, Visual Tester, Rumble test, Windows Startup & System Tray.
- **Disabled placeholders (no backend yet):** QR code scan/display, pairing code generation, persistent trusted-devices database, and Windows OS permission status cards.
