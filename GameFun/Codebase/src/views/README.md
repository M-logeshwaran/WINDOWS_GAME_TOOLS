# 🖥️ `src/views/` — Main Console Screens

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md)

Houses **6 of GameFun's 7 top-level screens** (the 7th tab, **Tuning**, lives in [`../components/TuningView.tsx`](../components/README.md)). Every view is designed to be crisp at couch distance (`1280×800`+) and fully navigable via D-Pad/Stick.

---

## 📁 View Inventory

| File | Lines | Screen Purpose & Key Features |
| :--- | :---: | :--- |
| `HomeView.tsx` | ~174 | **Home dashboard:** Minimal console greeting, **"Jump Back In"** recently played wide cards, and quick-launch **Store Launchers Station**. |
| `LibraryView.tsx` | ~313 | **Full game library:** Browse, sort, filter by favorites/tags/store, toggle grid/list layout, launch games, and edit/delete entries. |
| `SearchView.tsx` | ~272 | **Online discovery:** Search games across stores with live pricing/details modal, trailer previews, and one-click add-to-library. |
| `HistoryView.tsx` | ~506 | **Playtime & session history:** Live active-session banner, stat pills, date/activity filters, **Grid / List / Timeline** modes, expandable session timelines, and clear/delete modals. |
| `ProfileView.tsx` | ~186 | **Player profile:** Display name, bio, Steam profile integration, custom `ProfileBadge` stats, and quick playstyle summary. |
| `SettingsView.tsx` | ~1,156 | **Complete app control center** with **13 sections** (see below), plus integrated `ControllerTest` and direct `save_settings` persistence. |

---

## ⚙️ All 13 Sections Inside `SettingsView.tsx`

`background` • `appearance` • `sound` • `controller` • `display` • `library` • `history` • `search` • `stores` • `profile` • `data` • `advanced` • `general`

```mermaid
flowchart LR
    NAV["Top/Bottom Navigation Bar"]
    NAV --> H["HomeView"]
    NAV --> L["LibraryView"]
    NAV --> T["TuningView (in components/)"]
    NAV --> S["SearchView"]
    NAV --> HI["HistoryView"]
    NAV --> P["ProfileView"]
    NAV --> ST["SettingsView (13 sections)"]
```
