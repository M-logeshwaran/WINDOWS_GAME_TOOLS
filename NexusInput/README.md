<div align="center">

<img src="../assets/nexusinput_hero.svg" alt="NexusInput Animated Banner" width="100%" />

# 🔌 NexusInput

**A lightweight Windows DirectInput → XInput bridge that lets almost any USB, Twin PS2 adapter, or third-party gamepad work as a native Xbox 360 controller.**

[← Back to Root](../README.md) • [Source Code (`Codebase/`)](./Codebase/README.md) • [Controller Profiles (`profiles/`)](./Codebase/profiles/README.md)

</div>

---

## 🤔 What Problem Does NexusInput Solve?

Many modern Windows games — and even some PC launchers — **only accept Xbox XInput controllers**. If you plug in a generic USB joystick, a Twin USB / PS2 adapter, or an older DirectInput gamepad, games either ignore it completely or scramble the buttons and right analog stick.

**NexusInput** sits quietly in your Windows system tray, reads raw signals from your physical controller via **`pygame`**, applies your custom remapping/deadzone/inversion profile, and feeds a **virtual Xbox 360 controller** into Windows via **`vgamepad` + ViGEmBus**. To every game on your PC, it looks 100% real!

---

## ✨ Key Features

- **5 Built-in Controller Presets:** Generic USB, Twin USB/PS2 (Axes `0,1,2,3`), Twin USB/PS2 (Axes `0,1,2,4`), Xbox Style (`A/B/X/Y`), and PlayStation Style (`✕/◯/▢/△`).
- **Visual Live Remapper:** Click a button target, press any physical button/axis/hat, and bind instantly — plus quick right-stick calibration & stick axis inversion.
- **Per-Axis Tuning:** Independent deadzone, sensitivity, and invert settings saved as clean JSON files inside [`profiles/`](./Codebase/profiles/README.md).
- **Selectable Polling Rate:** Switch smoothly between **`125 Hz`**, **`250 Hz`**, and **`500 Hz`**.
- **Auto-Switch by Game:** Optionally detects running game `.exe` processes every 2 seconds and swaps profiles automatically (requires optional `psutil`).
- **System Tray + Windows Autostart:** Minimizes cleanly to the tray (`--minimized`) and supports launching on Windows sign-in via `CurrentVersion\Run`.
- **Guided ViGEmBus Setup:** Detects if the ViGEmBus driver is missing and offers one-click installation.

---

## ⚡ Quick Start

```powershell
cd NexusInput/Codebase
pip install -r requirements.txt
pip install psutil     # Optional: enables Game Auto-Switching
python main.py
```

### Works Great With GameFun!
If you own a generic USB gamepad and want to use [**GameFun**](../GameFun/README.md) on your TV or couch, just launch NexusInput first (or enable **Start with Windows / minimized**) — GameFun immediately recognizes your pad as an Xbox 360 controller!
