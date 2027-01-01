# 🔌 `src/tuning/adapters/` — Game & Engine Config Adapters

> **Navigation:** [← Repository Root](../../../../../README.md) • [← `tuning/`](../README.md)

Every game stores graphics settings differently (`.json`, `.xml`, `.ini`, `.settings`, `.cfg`). Instead of hard-coding file formats inside React or Rust, GameFun uses a clean **Adapter Pattern**: each file in this folder knows how to detect a game, locate its config file, expose editable graphics fields, and recommend tier-matched presets.

---

## 🧩 Core Infrastructure

| File | Purpose |
| :--- | :--- |
| `types.ts` | Defines `DetectedGameInfo` and the `GameConfigAdapter` interface that every adapter implements. |
| `registry.ts` | Exports `adapterRegistry` — registers all 10 adapters and resolves the best match for any game in your library. |

---

## 🎮 All 10 Supported Adapters

### Dedicated AAA Game Adapters (7)

| Adapter File | Game | Target Config File Path(s) |
| :--- | :--- | :--- |
| `cyberpunkAdapter.ts` | **Cyberpunk 2077** | `%LOCALAPPDATA%\CD Projekt Red\Cyberpunk 2077\UserSettings.json` |
| `eldenRingAdapter.ts` | **Elden Ring** | `%APPDATA%\EldenRing\GraphicsConfig.xml` |
| `godOfWarAdapter.ts` | **God of War (2018)** | `%USERPROFILE%\Saved Games\God of War\settings.ini` (or `%LOCALAPPDATA%`) |
| `gta5Adapter.ts` | **Grand Theft Auto V** | `%USERPROFILE%\Documents\Rockstar Games\GTA V\settings.xml` |
| `rdr2Adapter.ts` | **Red Dead Redemption 2** | `%USERPROFILE%\Documents\Rockstar Games\Red Dead Redemption 2\Settings\system.xml` |
| `spidermanAdapter.ts` | **Marvel's Spider-Man Remastered / Miles Morales** | `settings.ini` for both titles |
| `witcher3Adapter.ts` | **The Witcher 3: Wild Hunt** | `%USERPROFILE%\Documents\The Witcher 3\dx12user.settings` / `user.settings` |

### Universal Engine Adapters (3)

| Adapter File | Engine | Target Config File Path(s) |
| :--- | :--- | :--- |
| `unrealAdapter.ts` | **Unreal Engine 4 & 5** | `%LOCALAPPDATA%\<Game>\Saved\Config\WindowsNoEditor\|Windows\GameUserSettings.ini` |
| `unityAdapter.ts` | **Unity Engine** | `<ExeFolder>\<ExeName>_Data\boot.config` or `<ExeFolder>\boot.config` |
| `sourceAdapter.ts` | **Source Engine (Valve)** | `<ExeFolder>\cfg\autoexec.cfg`, `game\csgo\cfg\autoexec.cfg`, `r5apex\cfg\autoexec.cfg` |

---

## 🛠️ How to Add Your Own Game Adapter (3 Simple Steps)

1. Copy a small adapter (e.g., `godOfWarAdapter.ts` for `.ini`, `cyberpunkAdapter.ts` for `.json`, or `eldenRingAdapter.ts` for `.xml`) to `<yourGame>Adapter.ts`.
2. Update the matcher, config file path(s), setting definitions, and hardware-tier preset mapping.
3. Import and register your new adapter class inside **`registry.ts`**.

That's it — `TuningView.tsx`, `optimizer.ts`, and automatic backups all work immediately!
