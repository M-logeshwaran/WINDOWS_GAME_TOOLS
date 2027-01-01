# 📦 `MOBILE_PC_CONTROLLER/Direct_Download/` — Pre-Built v3.3 Apps

> **Navigation:** [← Repository Root](../../README.md) • [← NexusPad](../README.md)

Ready-to-run **NexusPad `v3.3`** binaries for **Windows 10/11 x64** and **Android 9+** — no Python, Android Studio, or build tools required.

---

## 📁 File Breakdown

| File | Exact Size | Platform | When to Use It |
| :--- | :---: | :--- | :--- |
| `NexusPad-PC-v3.3.exe` | **19.5 MB** (`20,396,513` bytes) | **Windows 10/11 x64** | **Standalone PC receiver & dashboard.** Bundles Python, PyQt5, `vgamepad`, and brand assets in one slim executable (unused Qt QML/OpenGL/WebGL DLLs stripped). |
| `NexusPad-v3.3.apk` | **10.2 MB** (`10,711,911` bytes) | **Android 9+ (`minSdk 28`)** | **Mobile controller & remote app** (`com.nexusinput.pad`, `versionName 3.3.0`, `versionCode 6`, signed with debug keystore for direct sideloading). |

> [!TIP]
> **Windows Virtual Controller Driver:** NexusPad uses **ViGEmBus** to expose virtual Xbox 360 controllers to Windows games. If games don't detect your virtual pad yet, install the official ViGEmBus driver on your PC once and restart `NexusPad-PC-v3.3.exe`.

---

## ⚡ Quick Start (First Connection)

1. **PC:** Double-click **`NexusPad-PC-v3.3.exe`**. Keep it running (or enable **Start with Windows** / **Minimize to Tray** inside **Settings**). Allow it through **Windows Firewall** on your **Private** Wi-Fi network if prompted.
2. **Phone:** Transfer and install **`NexusPad-v3.3.apk`** (allow *"Install unknown apps"* for your file manager/browser if asked), then open **NexusPad**.
3. **Connect (Wi-Fi — Recommended):** On the **Connect** tab, keep **Wi-Fi** selected and tap **Scan LAN** (both devices must be on the same Wi-Fi network). Tap your PC card — or type the PC IP shown on the PC **Dashboard** with port `42420`.
4. **Play:** Once connected, the header displays your PC name + **`P1`** (or **`P2`–`P4`** for additional phones) and the **`PLAY`** button unlocks. Tap **`PLAY`** to rotate landscape and start gaming!
5. **Remote Control Anytime:** Use the persistent bottom nav tabs (**`Touchpad`**, **`Keyboard`**, **`Media`**) to control the Windows desktop, type text, press shortcuts, or adjust media playback.

---

## 🧭 Connection Flow

```mermaid
flowchart LR
    PC["Run NexusPad-PC-v3.3.exe"] --> FW["Allow UDP 42420\n(Private Wi-Fi)"]
    APK["Install NexusPad-v3.3.apk"] --> MODE{"Wi-Fi or Bluetooth?"}
    FW --> SCAN["Tap Scan LAN\n(or enter PC IP)"]
    MODE -->|"Wi-Fi (Recommended)"| SCAN
    MODE -->|"Bluetooth HID"| BT["Switch to Bluetooth\n& pair with PC"]
    SCAN --> PLAY["Header shows PC + P1–P4\nTap PLAY or use Remote tabs!"]
    BT --> PLAY
```

---

## 🎮 Handy Controls & Modes

| Feature | Where to Find It | Notes |
| :--- | :--- | :--- |
| **Xbox UI ↔ PS5 UI** | **Connect** tab → Profile toggle | Changes the phone skin only; over Wi-Fi, **both output Xbox 360 XInput** to the same `P1`–`P4` slot. |
| **Resize / Relocate Buttons** | Landscape Gamepad → **`EDIT`** / **`+ ADD`** | Drag freely pixel-by-pixel, pull corner resize handles, or add combo/turbo/toggle buttons. |
| **Lock Top HUD Bar** | Landscape Gamepad → **`🔒 Lock`** | Hides edit/add options while gaming so you never tap them accidentally. |
| **Analog Sensitivity** | **Settings** → Analog Sticks | Independent **`0.5×–2.0×`** scaling for Left & Right sticks. |
| **L2/LT & R2/RT Pressure** | **Settings** → Triggers | **ON** = smooth analog `%` pressure • **OFF** = instant `0% / 100%` button click. |
| **Touchpad Speed** | PC **Settings** → Pointer Sensitivity | Adjusts live Windows cursor speed for the phone Touchpad tab. |

---

## ⚠️ Good to Know

- **Windows SmartScreen:** Because `NexusPad-PC-v3.3.exe` is an unsigned indie build, Windows may show *"Windows protected your PC"*. Click **More info → Run anyway** only if downloaded directly from this official repository.
- **Port `42420` conflict:** Do not run the legacy `Codebase/pc_receiver/nexus_pad_receiver.py` script at the same time as `NexusPad-PC-v3.3.exe` — both listen on UDP port `42420`. The PC app uses `SO_EXCLUSIVEADDRUSE` on Windows to alert you immediately if the port is already busy.
- **Phone not connecting over Wi-Fi?** Check that both devices are on the same router subnet (not Guest Wi-Fi / AP isolation), and use **Copy Firewall Rule** in PC **Settings** if Windows Firewall blocks incoming UDP `42420`.
