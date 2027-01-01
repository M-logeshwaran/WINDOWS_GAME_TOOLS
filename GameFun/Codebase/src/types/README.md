# 🧾 `src/types/` — Shared TypeScript Types & Formatters

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md)

Single source of truth for GameFun's frontend data models, view route list, and human-friendly date/duration formatters.

---

## 📁 File Purpose

| File | Lines | Key Exports (35+) |
| :--- | :---: | :--- |
| `index.ts` | ~369 | Mirrors Rust backend structs (`Game`, `StoreProviderInfo`, `StoreScanResult`, `ScanLaunchersReport`, `OnlineStorePrice`, `OnlineSearchResultItem`, `OnlineMovie`, `OnlineGameDetails`, `SteamProfileData`, `HistoryRow`, `ActiveSessionDto`, `Profile`, `Settings`), UI view/filter types (`VIEWS`, `View`, `LibraryView`, `SortMode`, `SortDirection`, `HistoryViewMode`, `HistoryDateFilter`, `HistoryActivityFilter`, `HistorySortMode`, `GameDraft`), and formatting helpers (`formatHistDuration`, `formatExactTime`, `formatRelativeTime`, `formatHeaderDate`). |

### Top-Level App Views (`VIEWS`)

```ts
export const VIEWS = [
  "home",
  "library",
  "tuning",
  "search",
  "history",
  "profile",
  "settings",
] as const;
```

> [!TIP]
> Whenever you add a new field to a Rust struct in [`src-tauri/src/main.rs`](../../src-tauri/src/README.md) or [`store_providers.rs`](../../src-tauri/src/README.md), update the matching interface right here so TypeScript's `strict: true` catches mismatches before runtime!
