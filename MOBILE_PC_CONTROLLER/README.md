<div align="center">

<img src="../assets/mobile_pc_controller_hero.svg" alt="NexusPad MOBILE_PC_CONTROLLER Animated Banner" width="100%" />

# 📱 NexusPad (`MOBILE_PC_CONTROLLER`)

**Turn any Android phone into a low-latency virtual Xbox 360 controller — plus a live Touchpad, Keyboard, and Media remote — for Windows PC over Wi-Fi (up to 4 phones in parallel) or Bluetooth HID.**

[← Back to Root](../README.md) • [Direct Download (`v3.3`)](./Direct_Download/README.md) • [Source Code (`Codebase/`)](./Codebase/README.md)

</div>

---

## ✨ What Is NexusPad?

**NexusPad** pairs a native **Android companion app** (`com.nexusinput.pad`) with a standalone **Windows PC desktop receiver** (`NexusPad-PC-v3.3.exe`) sharing the same dark cyan-and-violet design system (`#0B0E17` / `#5EE7FF` / `#7C5CFF`) and startup chime.

Switch visually between an **Xbox layout** and a **PS5 DualSense layout** on your phone — over Wi-Fi, **both always drive a single native Xbox 360 (XInput) virtual controller** on Windows via **ViGEmBus**, so every PC game works immediately with zero duplicate controllers.

### Key Highlights
- **1 Phone = 1 Controller (P1–P4 Parallel Multiplayer):** Connects 1–4 phones on the same Wi-Fi LAN simultaneously. Each phone keeps a persistent `deviceId`, gets deterministically assigned **`P1`–`P4`**, and switching between Xbox and PS5 UI **reuses the exact same virtual Xbox 360 pad**.
- **Low-Latency Input & Reliable Center Return:** Binary UDP protocol on port **`42420`** with delta-dirty ViGEmBus updates, immediate bypass + trailing confirm flush when analog sticks return to neutral (preventing stuck sticks), and sequence recovery after app restarts.
- **Full Remote Suite Beyond Gaming:** Dedicated **`Touchpad`**, **`Keyboard`** (text box, shortcuts `Copy`/`Paste`/`Undo`/`Alt+Tab`, arrows, number row, QWERTY, modifiers), and **`Media`** (Play/Pause, Prev/Next, Vol ±, Mute) tabs — all live on Windows via Win32 `SendInput`.
- **Customizable Landscape Gamepad:** Freeform drag & corner resize handles for every control, optional grid snap, custom combo/turbo/toggle buttons, **HUD Lock toggle (`🔒`)** so edit buttons stay out of the way while playing, per-stick **Analog Sensitivity (`0.5×–2.0×`)**, and **Trigger Pressure Mode ON/OFF** (analog `%` vs instant digital `0/100%`).
- **Standalone Bluetooth HID Mode:** Connect directly as a Bluetooth gamepad (`BluetoothHidDevice`) when no Wi-Fi receiver is running — automatically paused whenever Wi-Fi is active so Windows never sees duplicate pads.
- **Complete PC Companion Dashboard:** PyQt5 desktop app with **Dashboard**, **Pairing**, **Visual Tester** (live Xbox 360 visualizer + rumble test + `joy.cpl`), **Button Mapping**, **Settings** (Touchpad sensitivity, Windows Startup, System Tray, Chime, Rumble, UDP port, Firewall helper), and **Activity** log.

> [!NOTE]
> **Intentionally Disabled UI Items (No Backend Yet):** QR code scanning/display, pairing codes, and a persistent trusted-devices database are visibly shown as **disabled** placeholders in v3.3 while Wi-Fi LAN discovery, manual IP/port connection, and Bluetooth pairing work fully.

---

## 🧭 Choose Your Folder

| Folder | Version | Best For | Key Files |
| :--- | :---: | :--- | :--- |
| [**`Direct_Download/`**](./Direct_Download/README.md) | `3.3` | **Players** who want to install the Android APK and run the Windows `.exe` immediately | `NexusPad-PC-v3.3.exe` (19.5 MB), `NexusPad-v3.3.apk` (10.2 MB) |
| [**`Codebase/`**](./Codebase/README.md) | `3.3.0` | **Developers** who want to inspect, modify, or rebuild the Android app, PC companion, or brand assets | `android/`, `pc_app/`, `tools/`, legacy `pc_receiver/` |

---

## 🔄 How NexusPad Fits Together

```mermaid
flowchart LR
    subgraph Phone["📱 Android App (Kotlin, minSdk 28)"]
        CONNECT["Connect\n(LAN Scan / IP / BT HID)"]
        PAD["Landscape Gamepad\n(Xbox & PS5 UI + HUD Lock)"]
        REMOTE["Touchpad • Keyboard • Media"]
    end

    subgraph PC["🖥️ Windows PC Companion (PyQt5)"]
        UDP["UDP Receiver (:42420)\nP1–P4 Router + deviceId"]
        VIGEM["VirtualXbox360Pad\n(vgamepad + ViGEmBus)"]
        SEND["Win32 SendInput\n(win_input.py)"]
        UI["6 Sidebar Views\nDashboard • Pairing • Tester\nMapping • Settings • Activity"]
    end

    subgraph WIN["🪟 Windows 10/11 OS"]
        GAMES["PC Games (XInput)"]
        DESK["Desktop Cursor / Keys / Media"]
    end

    CONNECT <-->|"0x02–0x07\nDiscovery / Heartbeat / Slot"| UDP
    PAD -->|"0x01 State (25B)\n0x04 Mode Switch"| UDP
    UDP -->|"0x05 Rumble"| PAD
    REMOTE -->|"0x10–0x13 Mouse / Key / Text / Media"| UDP
    UDP --> VIGEM --> GAMES
    UDP --> SEND --> DESK
    UDP <--> UI
```

---

## 💡 How You Can Use It With This Repository

- **Couch PC gaming with zero cables:** Run `NexusPad-PC-v3.3.exe` alongside [**GameFun**](../GameFun/README.md) to navigate the fullscreen launcher and play games straight from your phone.
- **Local multiplayer (up to 4 friends):** Have everyone install `NexusPad-v3.3.apk` on the same Wi-Fi — PC automatically labels phones **`P1`**, **`P2`**, **`P3`**, and **`P4`** in parallel.
- **Generic USB + Phone combo:** Use [**NexusInput**](../NexusInput/README.md) for any wired DirectInput/PS2 pads you already own, and fill extra player slots with NexusPad phones.
