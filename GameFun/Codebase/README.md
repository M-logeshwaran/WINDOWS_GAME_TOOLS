<div align="center">

<img src="../../assets/gamefun_hero.svg" alt="GameFun Codebase Banner" width="100%" />

# 💻 `GameFun/Codebase/` — Developer Guide (`v0.3.0`)

**Full source code for GameFun: a Tauri v2 desktop app combining a React 18 / TypeScript frontend with a native Rust Windows backend.**

[← Repository Root](../../README.md) • [← GameFun](../README.md) • [Frontend (`src/`)](./src/README.md) • [Backend (`src-tauri/`)](./src-tauri/README.md)

</div>

---

## 🧰 Tech Stack & Versions

| Layer | Package / Tool | Version | Role |
| :--- | :--- | :---: | :--- |
| **Desktop Shell** | Tauri | `v2` | Native frameless window (`1280×800+`, fullscreen), IPC bridge, bundler |
| **Frontend UI** | React + ReactDOM | `18.3.1` | Component-driven console UI (7 views + modals) |
| **Language (UI)** | TypeScript | `5.6.2` | Strict typing (`strict: true`, `ES2020`, bundler resolution) |
| **Bundler / Dev Server** | Vite + `@vitejs/plugin-react` | `5.4.1` | Fast dev server at `http://localhost:1420` → builds to `dist/` |
| **Backend Language** | Rust | Edition `2021` | Native performance, OS integration, thread-safe state |
| **Database** | `rusqlite` (bundled) | `0.31` | Embedded SQLite (7 tables) with zero external DLL setup |
| **Hardware & HTTP** | `sysinfo` / `reqwest` (`rustls-tls`) | `0.31` / `0.12` | System metrics + online store search, artwork & tag fetching |
| **Windows Native APIs** | `windows` crate | `0.58` | Registry, ETW tracing, GDI overlay, DWM, Shell, Threading |
| **Plugins** | `dialog` & `opener` | `v2` | Native file pickers & launching external store/web URLs |

---

## 📁 Root-Level Files in `Codebase/`

| File | Purpose |
| :--- | :--- |
| `index.html` | HTML entry point loading Google Fonts (**Space Grotesk** + **Inter**) and mounting `/src/main.tsx` into `#root`. |
| `package.json` | Defines `v0.3.0`, npm scripts (`dev`, `build`, `preview`, `tauri`), and JS dependencies. |
| `package-lock.json` | Reproducible dependency lockfile for npm. |
| `tsconfig.json` | Strict TypeScript compiler config targeting `ES2020` / `react-jsx` (`noEmit: true`). |
| `vite.config.ts` | Pins dev server to port `1420` (`strictPort: true`), exposes `VITE_` & `TAURI_` env prefixes, outputs minified `es2021` bundle to `dist/`. |
| `ARCHITECTURE.md` | Existing internal engineering architecture notes. |
| `CONTROLLER_ARCHITECTURE.md` | Existing notes on controller navigation design. |
| `V2_CHANGELOG.md` | Historical changelog for GameFun v2 updates. |
| `V_CONTROLLER_CHANGELOG.md` | Historical changelog for controller system updates. |

---

## 🏗️ Full-Stack Architecture

```mermaid
flowchart TB
    subgraph FE["Frontend — src/ (React 18 + TypeScript)"]
        MAIN["main.tsx → App.tsx (4,139 lines)"]
        VIEWS["views/ (6 views) + TuningView"]
        COMPS["components/ (ArtworkViewer, ControllerTest, VirtualKeyboard)"]
        CTRL["controller/ (ControllerManager, FocusManager, ControllerPrompt)"]
        TUNE["tuning/ (optimizer.ts + 10 adapters)"]
        SVC["services/ (audioEngine.ts)"]
        CSS["styles/ (7 CSS modules)"]
    end

    subgraph BRIDGE["Tauri v2 IPC & Events"]
        CMD["49 invoke() Commands"]
        EVT["4 Backend Events:\ngame-launched • game-window-ready\ngame-exited • game-launch-error"]
    end

    subgraph BE["Backend — src-tauri/ (Rust 2021)"]
        RMAIN["main.rs (state + 49 commands)"]
        STORE["store_providers.rs (8 stores)"]
        HW["hardware_detector.rs (Registry + sysinfo)"]
        TENG["tuning_engine.rs (backups + config I/O)"]
        FPS["fps_overlay.rs (ETW + GDI HUD)"]
        DBMOD["database/migrations.rs (7 SQLite tables)"]
    end

    MAIN --> VIEWS & COMPS & CTRL & SVC
    VIEWS --> TUNE
    MAIN <--> CMD <--> RMAIN
    RMAIN -.-> EVT -.-> MAIN
    RMAIN --> STORE & HW & TENG & FPS & DBMOD
```

---

## 🚀 Prerequisites & Build Commands

### 1. Prerequisites (Windows 10/11 x64)
- **Node.js** (LTS 18+) & **npm**
- **Rust** toolchain (`rustup` with MSVC target)
- **Visual Studio C++ Build Tools** (Desktop development with C++)
- **WebView2 Runtime** (pre-installed on Windows 11)

### 2. Development & Production Commands

```powershell
# Install frontend packages
npm install

# Run full desktop app with live reload (Vite :1420 + Rust compile)
npm run tauri dev

# Type-check & build frontend only
npm run build

# Build distributable Windows installers (.msi and .exe NSIS)
npm run tauri build
```

---

## 🔍 Subfolder Map

| Folder | What's Inside |
| :--- | :--- |
| [**`src/`**](./src/README.md) | React + TypeScript UI, controller engine, tuning adapters, audio engine, and CSS |
| [**`src-tauri/`**](./src-tauri/README.md) | Tauri v2 configuration, capabilities, icons, generated schemas, and Rust backend |

---

## 🛠️ How to Customize or Extend

1. **Add a new Tauri backend command:** Add a `#[tauri::command]` function in [`src-tauri/src/main.rs`](./src-tauri/src/README.md), register it in `tauri::generate_handler![...]`, and call `invoke("your_cmd", { ... })` from React.
2. **Add a new game tuning adapter:** Create one `.ts` file inside [`src/tuning/adapters/`](./src/tuning/adapters/README.md) implementing `GameConfigAdapter` and register it in `registry.ts`.
3. **Add a new UI view:** Add its route ID to `VIEWS` in [`src/types/index.ts`](./src/types/README.md), create the view in [`src/views/`](./src/views/README.md), and wire it into `App.tsx`.
4. **Customize theme accents:** Modify CSS custom properties in [`src/styles/base.css`](./src/styles/README.md).
