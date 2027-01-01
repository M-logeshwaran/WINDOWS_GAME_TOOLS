# 🗂️ `NexusInput/Codebase/profiles/` — Saved Controller Mapping Profiles

> **Navigation:** [← Repository Root](../../../README.md) • [← NexusInput](../../README.md) • [← `Codebase/`](../README.md)

Stores JSON mapping profiles loaded and saved by **`ProfileManager`** in [`../core.py`](../README.md). NexusInput saves profiles per controller slot **or** per unique hardware GUID so your mappings stick even if you plug controllers into different USB ports!

---

## 📁 Existing Profile Files

| File | Match Strategy | Layout | Notable Configuration |
| :--- | :--- | :---: | :--- |
| `controller_0.json` | Slot fallback (`#0`) | Default (Xbox) | 12 buttons (`A`–`DPAD_UP`), 4 axes (`LEFT_X/Y`, `RIGHT_X/Y`), `hats["0"] = "DPAD"`, explicit `0.08` deadzone / `1.0` sensitivity / `invert: false` on axes `0–3`. |
| `controller_1.json` | Slot fallback (`#1`) | Default (Xbox) | 10 buttons (`A`–`R3`), 6 axes including analog triggers (`4: LT`, `5: RT`), `hats["0"] = "DPAD"`. |
| `controller_030003f05e0400008e02000000007200.json` | Hardware GUID | `playstation` | Empty override shell preserving `"layout": "playstation"` for this device GUID. |
| `controller_03004f8e790000000600000000000000.json` | Hardware GUID | `playstation` | Full PlayStation face/shoulder/trigger map (`TRIANGLE`, `CIRCLE`, `CROSS`, `SQUARE`, `L1/R1/L2/R2`, `L3/R3`, `OPTIONS`, `PS`), 4 axes, D-Pad hat. |

---

## 🧾 JSON Profile Schema

```json
{
  "name": "Default",
  "layout": "playstation",
  "mappings": {
    "buttons": { "0": "A", "1": "B", "2": "X", "3": "Y" },
    "axes":    { "0": "LEFT_X", "1": "LEFT_Y", "2": "RIGHT_X", "3": "RIGHT_Y" },
    "hats":    { "0": "DPAD" }
  },
  "axis_settings": {
    "0": { "deadzone": 0.08, "sensitivity": 1.0, "invert": false }
  }
}
```

### How to Customize for Yourself
- **Fix stick drift:** Raise `"deadzone"` from `0.08` to `0.12`–`0.18` on the drifting axis.
- **Fix inverted camera:** Set `"invert": true` on `"2"` or `"3"` (`RIGHT_X` / `RIGHT_Y`) — or toggle directly in the **Visual Gamepad Mapper** tab!
- **Share a profile:** Copy any `controller_*.json` file to another PC running NexusInput and it works right away.
