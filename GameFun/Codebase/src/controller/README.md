# 🎮 `src/controller/` — Gamepad & Spatial Navigation Engine

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md)

This folder is what makes GameFun feel like a **real console** (PS5 / Xbox / Steam Deck) instead of a desktop webpage. It handles gamepad polling, vibration, automatic input-mode switching, spatial 2D focus movement, and adaptive button glyphs.

---

## 📁 File Breakdown

| File | Lines | Exports & Purpose |
| :--- | :---: | :--- |
| `ControllerManager.ts` | ~429 | Wraps the browser Gamepad API into a unified event emitter supporting vibration (`VibrationIntensity`), stick deadzone/sensitivity (`AnalogSensitivity`), custom button mapping (`ButtonMappingConfig`), connection events, and **20 semantic `ControllerAction`s**. |
| `FocusManager.ts` | ~474 | 2D **spatial focus engine** that calculates the closest focusable DOM element in the direction you press (`up`, `down`, `left`, `right`). Remembers the last focused tile per view (`viewLastFocusMap`), manages modal focus stacks (`focusStack`), and detects whether you're using `controller`, `mouse`, or `keyboard` (ignores tiny `<4px` pointer jitters!). |
| `ControllerPrompt.tsx` | ~69 | Renders crisp inline button prompt badges using `ControllerPromptStyle`: `"xbox"`, `"playstation"`, or `"auto"`. |

---

## 🕹️ All 20 Semantic `ControllerAction`s

| Group | Actions |
| :--- | :--- |
| **Core Actions** | `SELECT` • `BACK` • `OPTIONS` • `FILTER` • `KEYBOARD` • `MENU` • `QUICK_ACCESS` • `REFRESH_APP` |
| **Navigation** | `NAV_UP` • `NAV_DOWN` • `NAV_LEFT` • `NAV_RIGHT` |
| **Tabs & Scrolling** | `TAB_PREVIOUS` • `TAB_NEXT` • `PAGE_UP` • `PAGE_DOWN` • `SCROLL_UP` • `SCROLL_DOWN` |
| **Thumbstick Clicks** | `THUMB_LEFT` • `THUMB_RIGHT` |

---

## 🔄 Input-to-UI Flow

```mermaid
flowchart LR
    PAD["Gamepad API\n(Xbox / PS / Virtual X360)"] --> CM["ControllerManager.ts\nDeadzone & Mapping"]
    CM -->|"ControllerAction"| APP["App.tsx Action Router"]
    APP -->|"NAV_UP/DOWN/LEFT/RIGHT"| FM["FocusManager.ts\n2D Nearest-Element Search"]
    FM --> DOM["Active Focused Card / Button"]
    CM -.->|"detected style"| CP["ControllerPrompt.tsx\nAdaptive Glyph Bar"]
```

---

## 🛠️ How to Make Your Own Button Focusable

`FocusManager` automatically discovers elements matching these selectors:
`button`, `input`, `select`, `textarea`, `[tabindex]`, `[role='button']`, `.card`, `.store-card`, `.search-card`, `.navitem`, `.qmitem`, `.sw`, `.tab`, `.game-list-row`, `.histrow`, `.tag-pill`, `.hist-pill`, `.hist-view-btn`, `.hist-timeline-item`, `.hist-list-row`.
