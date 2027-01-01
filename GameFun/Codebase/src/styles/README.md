# 🎨 `src/styles/` — Modular CSS Design System

> **Navigation:** [← Repository Root](../../../../README.md) • [← `src/`](../README.md)

All visual styling for GameFun is split into **7 clean, purpose-built CSS files** imported in exact cascade order by [`../style.css`](../README.md).

---

## 📁 Stylesheet Map (Import Order)

| # | File | Lines | What It Styles |
| :-: | :--- | :---: | :--- |
| 1 | `base.css` | ~258 | Global CSS variables (`--bg`, `--panel`, `--line`, `--text`, `--text-dim`, `--text-faint`, `--accent-a`, `--accent-b`, `--accent-grad`, `--dur`, `--ease`), custom frameless titlebar, online/offline badge, and cinematic background scrims. |
| 2 | `home.css` | ~213 | Minimalist console greeting, horizontal "Jump Back In" wide game cards, and Home Launchers Station strip. |
| 3 | `history.css` | ~2,063 | Full Play History styling: header stat pills, live active-session banner, filter toolbar, Grid/List/Timeline views, expandable session cards, and detail/clear modals. |
| 4 | `stores.css` | ~286 | Store badges on game cards, filter rails, and Store Detail modal. |
| 5 | `discovery.css` | ~510 | Online Search & Discovery grid cards plus the rich Game Details modal. |
| 6 | `modals.css` | ~265 | Shared glassmorphic dialog boxes, overlays, confirm prompts, and focus rings. |
| 7 | `tuning.css` | ~686 | Hardware hero card, game selection rail, subtabs bar, stepper rows, Level 2 game settings grid, Level 3 optimization profile selector, backup/history list, and optimization preview modal. |

---

## 🖌️ How to Re-Theme GameFun in 10 Seconds

Open `base.css` and adjust the core design tokens at `:root`:

```css
--bg: #...;          /* Deep canvas background */
--panel: #...;       /* Elevated card surface */
--accent-a: #...;    /* Primary highlight stop */
--accent-b: #...;    /* Secondary highlight stop */
--accent-grad: ...;  /* Combined brand gradient */
--dur: ...;          /* Transition speed */
```
Every view and modal automatically inherits your new palette!
