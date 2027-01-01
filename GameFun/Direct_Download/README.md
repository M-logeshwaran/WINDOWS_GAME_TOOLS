# 📦 `GameFun/Direct_Download/` — Pre-Built Windows Installers

> **Navigation:** [← Repository Root](../../README.md) • [← GameFun](../README.md)

Ready-to-run Windows x64 binaries for **GameFun (`v0.1.0`)** — no Rust, Node.js, or coding tools required.

---

## 📁 File Breakdown

| File | Approx. Size | Format | When to Use It |
| :--- | :---: | :--- | :--- |
| `GameFun_0.1.0_x64-setup.exe` | ~4.4 MB | **NSIS Setup Wizard** | **Recommended for most users.** Installs GameFun with Start Menu & Desktop shortcuts and clean uninstall support. |
| `GameFun_0.1.0_x64_en-US.msi` | ~6.1 MB | **Enterprise MSI** | Best for IT/automated Windows Installer deployments (`msiexec /i`) or managed PCs. |
| `gamefun.exe` | ~16.7 MB | **Portable Standalone** | **Zero-install.** Run straight from any folder or USB drive — great for testing or portable rigs. |
| `QUICK_START.txt` | ~1 KB | Plain text guide | Offline reference explaining the 3 install options and basic controller buttons. |

---

## 🎮 Controller Quick Reference

From `QUICK_START.txt`, plug in your Xbox or PlayStation controller **before or after** launch:

| Action | Xbox Controller | PlayStation Controller |
| :--- | :---: | :---: |
| Navigate UI | `D-Pad` / `Left Stick` | `D-Pad` / `Left Stick` |
| Select / Confirm | `A` | `Cross (✕)` |
| Go Back / Close | `B` | `Circle (◯)` |
| Contextual Shortcuts | `X` / `Y` | `Square (▢)` / `Triangle (△)` |

*(Tip: Always watch the bottom prompt bar — it dynamically shows shortcuts for the current screen!)*

---

## 🧭 Install Flow

```mermaid
flowchart LR
    DL["Download from Direct_Download/"] --> Q{"Want shortcuts?"}
    Q -->|"Yes (Home PC)"| EXE["Run GameFun_0.1.0_x64-setup.exe"]
    Q -->|"Yes (Enterprise / Script)"| MSI["Run GameFun_0.1.0_x64_en-US.msi"]
    Q -->|"No (USB / Portable)"| PORT["Double-click gamefun.exe"]
    EXE --> PLAY["Plug in Controller & Play!"]
    MSI --> PLAY
    PORT --> PLAY
```

---

## ⚠️ Good to Know

- **Version difference:** These binaries are **`v0.1.0`**. For the latest **`v0.3.0`** features (expanded tuning adapters, updated audio engine, ETW FPS overlay improvements), build from [`../Codebase/`](../Codebase/README.md).
- **Non-XInput / generic USB pad?** Start [**NexusInput**](../../NexusInput/README.md) first so your pad emulates an Xbox 360 controller.
- **Windows SmartScreen:** Because these indie binaries are unsigned, Windows may display *"Windows protected your PC"*. Click **More info → Run anyway** only if you downloaded directly from this official repo.
