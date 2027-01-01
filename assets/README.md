# 🎨 `assets/` — Visual Diagrams & Animated Banners

> **Navigation:** [← Repository Root](../README.md)

This folder holds **all brand-new, self-contained animated SVG graphics** used across `WINDOWS_GAME_TOOLS` documentation. Every graphic uses pure SVG + SMIL animations with **zero external scripts or CDN dependencies**, so they render crisply on GitHub in both light and dark themes.

---

## 📁 File Purpose

| File | Dimensions | Animation | Used In |
| :--- | :---: | :--- | :--- |
| `wgt_hero.svg` | `1200×340` | Ambient orbs, scanline, rotating controller rings, pulsing HUD chips | [Root `README.md`](../README.md) |
| `wgt_ecosystem_flow.svg` | `1180×340` | Animated data packets traveling from Controller → NexusInput → GameFun → Windows | [Root `README.md`](../README.md) |
| `gamefun_hero.svg` | `1160×280` | Sweeping focus ring across mock game tiles & live FPS status indicator | [`GameFun/README.md`](../GameFun/README.md), [`GameFun/Codebase/README.md`](../GameFun/Codebase/README.md) |
| `gamefun_tuning_pipeline.svg` | `1160×230` | Moving pulse dot across the 5-step Detect → Match → Compute → Apply → Measure pipeline | [`GameFun/Codebase/src/tuning/README.md`](../GameFun/Codebase/src/tuning/README.md) |
| `nexusinput_hero.svg` | `1160×280` | Synchronized DInput-to-XInput dual analog stick motion & signal bridge pulse | [`NexusInput/README.md`](../NexusInput/README.md) |
| `nexusinput_bridge_flow.svg` | `1160×220` | Continuous signal loop packet from `InputManager` to `Windows Games` | [`NexusInput/Codebase/README.md`](../NexusInput/Codebase/README.md) |
| `mobile_pc_controller_hero.svg` | `1160×280` | Pulsing Android phone scan ring & UDP `:42420` packet flowing to PC XInput | [`MOBILE_PC_CONTROLLER/README.md`](../MOBILE_PC_CONTROLLER/README.md), [`MOBILE_PC_CONTROLLER/Codebase/README.md`](../MOBILE_PC_CONTROLLER/Codebase/README.md) |

---

## 🛠️ How to Customize These Graphics

- **Colors:** Open any `.svg` in a text editor and tweak the `<linearGradient>` `<stop stop-color="...">` hex codes.
- **Animation speed:** Adjust `dur="..."` values (e.g., `dur="4s"` → `dur="2s"` for faster motion).
- **Text labels:** All text is editable plain SVG `<text>` elements — no rasterized fonts or design software needed.
