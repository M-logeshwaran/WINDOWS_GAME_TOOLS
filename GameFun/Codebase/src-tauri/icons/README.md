# 🎯 `src-tauri/icons/` — Application Icons

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src-tauri/`](../README.md)

Visual icon assets embedded into the compiled GameFun executable, Windows taskbar, Start Menu shortcut, and MSI/NSIS installers via `bundle.icon` in [`../tauri.conf.json`](../README.md).

---

## 📁 File Inventory

| File | Format / Size | Where Windows Uses It |
| :--- | :---: | :--- |
| `32x32.png` | PNG (`32×32`) | Window titlebar, small list views, taskbar overlays |
| `128x128.png` | PNG (`128×128`) | Standard high-DPI app tile & installer preview |
| `128x128@2x.png` | PNG (`256×256`) | Retina / 200% Windows display scaling |
| `icon.ico` | Multi-res ICO | Primary Windows `.exe`, Desktop & Start Menu shortcut icon |
| `icon.png` | Master PNG | Source image used to regenerate the resized icon set |

---

## 🛠️ Rebranding GameFun

Replace `icon.png` with your own square logo (ideally `1024×1024` transparent PNG) and run:

```powershell
cd GameFun/Codebase
npx tauri icon src-tauri/icons/icon.png
```
Tauri will automatically regenerate every required `.png` and `.ico` size!
