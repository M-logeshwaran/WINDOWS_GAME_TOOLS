# ⚛️ `src/` — React 18 & TypeScript Frontend

> **Navigation:** [← Repository Root](../../../README.md) • [← GameFun Codebase](../README.md)

The entire console-style Big Picture user interface lives here — built with **React 18.3**, **TypeScript 5.6**, and **modular CSS**. It talks to Rust purely through Tauri v2's `invoke()` IPC bridge and reacts to 4 real-time backend events.

---

## 📁 Root Files in `src/`

| File | Lines | Purpose |
| :--- | :---: | :--- |
| `main.tsx` | 10 | Mounts `<App />` inside `React.StrictMode` onto `#root` and imports `style.css`. |
| `App.tsx` | ~4,139 | Root orchestrator managing active view routing (`home`, `library`, `tuning`, `search`, `history`, `profile`, `settings`), modals, online/offline status, game launching, custom titlebar, controller wiring, and 30 Tauri `invoke()` calls. |
| `style.css` | 7 | Central CSS barrel importing all 7 stylesheets from `styles/` in cascade order. |

---

## 📂 Subfolders

| Folder | Role |
| :--- | :--- |
| [**`views/`**](./views/README.md) | 6 main pages: `HomeView`, `LibraryView`, `SearchView`, `HistoryView`, `ProfileView`, `SettingsView` |
| [**`components/`**](./components/README.md) | Shared interactive widgets including `TuningView` (the 7th main tab!), `VirtualKeyboard`, `ArtworkViewer`, and `ControllerTest` |
| [**`controller/`**](./controller/README.md) | Gamepad polling (`ControllerManager`), spatial 2D focus navigation (`FocusManager`), and Xbox/PS button glyphs (`ControllerPrompt`) |
| [**`tuning/`**](./tuning/README.md) | Hardware-aware graphics optimizer (`optimizer.ts`), tuning types, and 10 game/engine config adapters |
| [**`services/`**](./services/README.md) | Web Audio UI sound effects engine (`audioEngine.ts`) |
| [**`styles/`**](./styles/README.md) | 7 modular CSS stylesheets defining the dark console aesthetic and themes |
| [**`types/`**](./types/README.md) | Shared TypeScript interfaces, `VIEWS` constant, and formatting helpers |

---

## 🔄 Real-Time Events Listened To in `App.tsx`

```mermaid
flowchart LR
    RUST["Rust Backend\n(src-tauri/src/main.rs)"]
    RUST -->|"game-launched"| E1["Show live session banner\n& play launch sound"]
    RUST -->|"game-window-ready"| E2["Minimize / yield focus\nto active game window"]
    RUST -->|"game-exited"| E3["Refresh library playtime\n& history timeline"]
    RUST -->|"game-launch-error"| E4["Play error sound &\nshow friendly modal"]
```

---

## 🛠️ Beginner Tip: Where Should I Edit?

- **Change how a page looks?** → `views/` + `styles/`
- **Change controller button navigation?** → `controller/`
- **Add graphics tweaks for a game?** → `tuning/adapters/`
- **Add a new UI sound?** → `services/audioEngine.ts`
