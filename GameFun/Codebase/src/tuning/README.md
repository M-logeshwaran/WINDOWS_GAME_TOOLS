<div align="center">

<img src="../../../../assets/gamefun_tuning_pipeline.svg" alt="GameFun Tuning Pipeline Animation" width="100%" />

</div>

# ⚡ `src/tuning/` — Hardware-Aware Optimization Engine

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md) • [Adapters (`adapters/`)](./adapters/README.md)

The brain behind GameFun's **Tuning** tab. Given a PC's detected hardware tier (`entry`, `mid`, `high`, or `enthusiast`), a target FPS preset, and a chosen profile (e.g., Performance / Balanced / Quality), it computes safe, game-specific config recommendations ready for `tuning_engine.rs` to back up and apply.

---

## 📁 Files & Subfolders

| Item | Lines | Key Exports & Purpose |
| :--- | :---: | :--- |
| `optimizer.ts` | ~100 | `GameFunOptimizer` class & singleton `gameFunOptimizer` — matches a game to its best adapter via `adapterRegistry`, scores hardware capability, and produces `OptimizationRecommendation` objects. |
| `types.ts` | ~145 | **15 shared types:** `GpuVendor`, `GpuInfo`, `DisplayInfo`, `HardwareInfo`, `UniversalTuningSettings`, `GameTuningCapability`, `SettingOptionDef`, `GameSettingCategory`, `GameSettingField`, `OptimizationProfileType`, `TargetFpsPreset`, `OptimizationRecommendation`, `TuningHistoryEntry`, `ConfigBackupEntry`, `SettingOptionValue`. |
| [**`adapters/`**](./adapters/README.md) | ~2,232 | **10 game/engine config adapters** (7 dedicated AAA titles + 3 universal engines) plus `registry.ts` and `types.ts`. |

---

## 🔄 How Recommendation Generation Works

1. Rust's [`hardware_detector.rs`](../../src-tauri/src/README.md) inspects GPU/VRAM, RAM, CPU cores, and display refresh rate.
2. `optimizer.ts` asks [`adapters/registry.ts`](./adapters/README.md) for the matching `GameConfigAdapter` (specific game adapter first, falling back to engine adapter).
3. `TuningView.tsx` previews every proposed key/value diff inside a confirmation modal before writing.
4. Rust's `tuning_engine.rs` **automatically creates a backup snapshot** before modifying the real config file.
