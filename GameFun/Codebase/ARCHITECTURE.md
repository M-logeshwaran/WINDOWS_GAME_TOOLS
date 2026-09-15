# 🏛 GAMEFUN Architecture & Deep Implementation Guide

This document provides a technical deep-dive into the architectural patterns, threading models, Win32 API integrations, and frontend spatial navigation engine implemented in GameFun.

---

## 1. High-Level Architecture

GameFun is designed with a high-performance **hybrid architecture**:
- **Backend (Rust / Tauri 2.0)**: Low-overhead system operations, SQLite embedded persistence, multi-process tree polling, Win32 window elevation, save backup archiving, and HTTP metadata scraping.
- **Frontend (React 18 / TypeScript / Vite)**: 60+ FPS glassmorphic console user interface, Gamepad API normalization, 2D nearest-neighbor spatial navigation, sound synthesizer, and dynamic theme engine.

```
+-------------------------------------------------------------------------+
|                              GAMEFUN UI                                 |
|   (React 18 + TypeScript + Vite + 2D Spatial Focus Navigation)          |
+--------------------+--------------------------------+-------------------+
                     |                                |
        Tauri IPC    | (JSON-RPC Invokes)             | Gamepad Events
                     v                                v
+------------------------------------+  +---------------------------------+
|          TAURI RUST CORE           |  |      XInput Gamepad Driver      |
|                                    |  +---------------------------------+
|  - SQLite Database (rusqlite)      |
|  - Process-Tree Monitor (sysinfo)  |
|  - Win32 Window Hooks (user32.dll) |
|  - Save Backup & Override Engine   |
|  - Steam Artwork & Tags Scraper    |
+------------------------------------+
```

---

## 2. Process Lifecycle & Multi-Tree Session Tracking

### The "Launcher-within-a-Launcher" Problem
Many modern games (e.g. *Neverness to Everness*, Unreal Engine / Unity games with custom launchers, Steam bootstrap games) launch a lightweight starter `.exe` which spawns the real heavy client process (`GameClient.exe`) and terminates within 1-2 seconds. Standard process monitoring (like `child.wait()`) exits prematurely, recording `0m` playtime.

### GameFun Multi-Tree Polling Engine
In `src-tauri/src/main.rs`:
1. GameFun records the process ID (`child.id()`) and the root game directory.
2. An asynchronous background worker thread initializes with `sysinfo::System`.
3. The helper function `get_process_tree_pids(parent_pid, &game_dir)` gathers:
   - Direct and recursive child PIDs spawned by the launcher process.
   - Any processes running out of the game's installation directory.
4. **Adaptive Heartbeat**: The worker thread polls the process tree every 1,000ms.
5. If the initial launcher process exits, GameFun transitions to tracking the surviving child PIDs.
6. A **tolerance threshold** (`missing_count >= 3`) prevents premature exits caused by transient process handoffs.
7. Upon confirmed termination of all child processes:
   - Total session elapsed duration (in exact seconds and formatted minutes) is calculated.
   - A row is written to SQLite `history`.
   - The game's `total_playtime_seconds`, `total_playtime`, and `launch_count` are updated.
   - Automatic save game backup is performed.
   - The main GameFun launcher window is un-minimized and restored to the foreground.

---

## 3. Win32 Window Hooking & Bring-to-Front Elevation

To ensure game windows are brought directly over the launcher into full view without repeating command prompts:
1. `FindWindowW` and `EnumWindows` scan top-level windows matching the game client PID.
2. GameFun uses Win32 thread input attachment:
   ```rust
   let current_thread = GetCurrentThreadId();
   let target_thread = GetWindowThreadProcessId(hwnd, null_mut());
   AttachThreadInput(current_thread, target_thread, TRUE);
   ShowWindow(hwnd, SW_MAXIMIZE);
   SetForegroundWindow(hwnd);
   BringWindowToTop(hwnd);
   AttachThreadInput(current_thread, target_thread, FALSE);
   ```
3. GameFun minimizes its own window seamlessly to reduce GPU/CPU overhead while the game is running.

---

## 4. Controller & 2D Spatial Navigation Architecture

### A. Normalized XInput Model (`ControllerManager.ts`)
- Gamepads are queried via `navigator.getGamepads()` inside a `requestAnimationFrame` loop.
- **Deadzone Filtering**: Left stick coordinates undergo radial deadzone scaling (`0.28` threshold) with smooth linear remapping.
- **Auto-Repeat Timing**: Initial action triggers immediately; holding in a direction initiates continuous stepping after a 380ms delay at 120ms intervals.
- **Haptic Actuation**: Emits dual-motor rumble effects for navigation (`weakMagnitude: 0.15`), selection (`strongMagnitude: 0.4`), and errors (`strongMagnitude: 0.8`).

### B. 2D Spatial Focus Algorithm (`FocusManager.ts`)
When navigation is triggered (`NAV_UP`, `NAV_DOWN`, `NAV_LEFT`, `NAV_RIGHT`):
1. Gathers all visible, enabled candidate elements matching:
   `button, input, select, textarea, [tabindex], [onclick], [role='button'], .card, .navitem, .qmitem, .sw, .tab, .game-list-row, .histrow`
2. Computes the geometric centers of the current active element (x0, y0) and target (x1, y1).
3. Calculates primary axial distance and cross-axis alignment.
4. Applies a **cross-axis penalty multiplier (4.5x)** for non-overlapping candidates to ensure intuitive row-by-row and column-by-column traversal.
5. Focuses and smoothly scrolls the nearest candidate into viewport.

### C. Modal Focus Trapping
Active modal dialogs (Game Stats Modal, Virtual Keyboard, Edit Game, Quick Menu) restrict candidate queries strictly within their bounding containers, preventing background focus escape.

---

## 5. Virtual Keyboard & React State Synchronization

Direct DOM manipulation (`input.value = "text"`) is ignored by React's internal fiber `_valueTracker`. GameFun implements `setNativeInputValue`:
```typescript
function setNativeInputValue(el: HTMLElement, val: string) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const prototype = el instanceof HTMLInputElement
      ? window.HTMLInputElement.prototype
      : window.HTMLTextAreaElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, val);
    } else {
      el.value = val;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
```
This guarantees seamless real-time updates across search bars, game editor inputs, profile fields, and tag managers.

---

## 6. Save Backup & Versioning Engine

1. **Source Discovery**: Automatically scans standard Windows save locations (`%APPDATA%`, `%LOCALAPPDATA%`, `%USERPROFILE%\Saved Games`, `Documents\My Games`).
2. **Override Mode (`default`)**: Overwrites the latest archive under `%COMMON_BACKUP_PATH%/<Game_Name>/`, preserving disk space while maintaining an always-up-to-date backup.
3. **Session Mode**: Generates timestamped versioned directories (`<Game_Name>_2026-08-30_14-30-00/`), enabling historical save-state rollbacks.
