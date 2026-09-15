# GameFun Controller Architecture — Final Upgrade

GameFun consumes one authoritative controller source: the external translation layer's XInput-compatible Gamepad state.

```text
PS5 / Xbox / Generic Controller
                ↓
  EXISTING XInput TRANSLATION LAYER
                ↓
              XInput
                ↓
      GameFun ControllerManager
                ↓
         Input Normalizer
                ↓
      Semantic GameFun Actions
                ↓
           FocusManager
                ↓
            GameFun UI
```

## Architecture Specifications

1. **`src/controller/ControllerManager.ts`**:
   - Owns Gamepad API polling, connection/disconnection event broadcasting, circular deadzone filtering (`0.28`), repeat timing (initial delay `380ms`, repeat interval `140ms`), button edge detection, and XInput semantic mapping.
   - Triggers haptic vibration via `gamepad.vibrationActuator` when supported by the device.
   - UI components never read physical button numbers or raw axis indices.

2. **`src/controller/FocusManager.ts`**:
   - Owns 2D spatial focus movement, active view/modal focus trapping, range slider adjustments (`<input type="range">`), select dropdown adjustments (`<select>`), backspace/back behavior, and smooth scrolling.
   - Toggles high-contrast `.controller-mode` styling on `document.documentElement` when controller/keyboard is active.

3. **`src/controller/ControllerPrompt.tsx`**:
   - Reusable prompt badge component rendering action hints for Xbox (`[A]`, `[B]`, `[X]`, `[Y]`) or PlayStation (`[✕]`, `[○]`, `[□]`, `[△]`) styles based on user preference.

4. **`src/components/VirtualKeyboard.tsx`**:
   - On-screen controller-operable QWERTY virtual keyboard for searching and text entry without a mouse or physical keyboard.

5. **`src/components/ControllerTest.tsx`**:
   - Live visual controller diagnostic screen under Settings → Controller displaying real-time button highlights, stick 2D positions, trigger progress bars, and haptic test.

## Standard XInput Semantic Mappings

- **A / Cross**: `SELECT` / `CONFIRM`
- **B / Circle**: `BACK` / `CANCEL`
- **X / Square**: `OPTIONS` / `SECONDARY`
- **Y / Triangle**: `FILTER` / `CONTEXT` (Search trigger)
- **LB / L1**: `TAB_PREVIOUS` (Category/View switch)
- **RB / R1**: `TAB_NEXT` (Category/View switch)
- **LT / L2**: `SCROLL_UP`
- **RT / R2**: `SCROLL_DOWN`
- **START / Options**: `MENU`
- **BACK / View**: `QUICK_ACCESS`
- **D-Pad & Left Stick**: Directional Navigation (`NAV_UP`, `NAV_DOWN`, `NAV_LEFT`, `NAV_RIGHT`)
- **Right Stick**: Vertical Continuous Scroll (`SCROLL_UP`, `SCROLL_DOWN`)

DirectInput is completely omitted from GameFun UI navigation. All controller interaction flows through the unified XInput pipeline above.

