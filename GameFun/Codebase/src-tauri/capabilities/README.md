# 🔐 `src-tauri/capabilities/` — Tauri v2 Window Permissions

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src-tauri/`](../README.md)

Tauri v2 uses an explicit **Access Control List (ACL)** capability model so the web frontend can only invoke the desktop APIs it truly needs.

---

## 📄 File Purpose

| File | Purpose |
| :--- | :--- |
| `default.json` | Grants the `"main"` window the exact set of Tauri core, window, dialog, and opener permissions required by GameFun. |

### Exact Permissions Granted in `default.json`

| Permission | Why GameFun Needs It |
| :--- | :--- |
| `core:default` | Standard IPC `invoke()`, event listeners, and core app utilities. |
| `core:window:allow-close` | Custom titlebar **Close** button & Exit flow (since OS window borders are disabled). |
| `core:window:allow-minimize` | Custom titlebar **Minimize** button. |
| `core:window:allow-start-dragging` | Allows dragging the frameless window via the custom top bar. |
| `core:window:allow-set-fullscreen` | Toggle fullscreen ↔ windowed mode from Display Settings. |
| `dialog:allow-open` | Native Windows file/folder pickers (adding game `.exe`, selecting custom audio/background files). |
| `opener:default` | Opening external store pages and web links in the user's default browser. |

---

## 🛠️ Extending Permissions

If you add a new Tauri plugin (e.g., `tauri-plugin-updater` or `tauri-plugin-notification`), add its matching permission string to `"permissions"` in `default.json`, then rebuild so Tauri regenerates [`../gen/schemas/`](../gen/schemas/README.md).
