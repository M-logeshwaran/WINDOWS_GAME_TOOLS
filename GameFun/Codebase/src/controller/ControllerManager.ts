export type ControllerAction =
  | "SELECT"
  | "BACK"
  | "OPTIONS"
  | "FILTER"
  | "KEYBOARD"
  | "MENU"
  | "QUICK_ACCESS"
  | "REFRESH_APP"
  | "NAV_UP"
  | "NAV_DOWN"
  | "NAV_LEFT"
  | "NAV_RIGHT"
  | "TAB_PREVIOUS"
  | "TAB_NEXT"
  | "PAGE_UP"
  | "PAGE_DOWN"
  | "SCROLL_UP"
  | "SCROLL_DOWN"
  | "THUMB_LEFT"
  | "THUMB_RIGHT";

export type ControllerEvent = {
  action: ControllerAction;
  value?: number;
};

export type ControllerSnapshot = {
  connected: boolean;
  index: number | null;
  id: string;
  axes: readonly number[];
  buttons: readonly boolean[];
  buttonValues: readonly number[];
  leftTrigger: number;
  rightTrigger: number;
};

export type ControllerConnectionEvent = {
  connected: boolean;
  index: number | null;
  id: string;
};

export type VibrationIntensity = "low" | "medium" | "high";
export type AnalogSensitivity = "low" | "normal" | "high";

export type ButtonMappingConfig = Partial<Record<number, ControllerAction>>;

type ActionListener = (event: ControllerEvent) => void;
type StatusListener = (snapshot: ControllerSnapshot) => void;
type ConnectionListener = (event: ControllerConnectionEvent) => void;

/**
 * Authoritative XInput Gamepad Semantic Mappings:
 * 0: A / Cross        -> SELECT / CONFIRM
 * 1: B / Circle       -> BACK / CANCEL
 * 2: X / Square       -> OPTIONS / SECONDARY
 * 3: Y / Triangle     -> FILTER / SEARCH
 * 4: LB / L1          -> TAB_PREVIOUS
 * 5: RB / R1          -> TAB_NEXT
 * 8: View / Share     -> REFRESH_APP
 * 9: Menu / Options   -> MENU
 * 16: Guide / Home    -> MENU
 * 17: Touchpad Click  -> REFRESH_APP
 */
const DEFAULT_BUTTON_MAP: Record<number, ControllerAction> = {
  0: "SELECT",
  1: "BACK",
  2: "OPTIONS",
  3: "FILTER",
  4: "TAB_PREVIOUS",
  5: "TAB_NEXT",
  8: "REFRESH_APP",
  9: "MENU",
  16: "MENU",
  17: "REFRESH_APP",
};

export class ControllerManager {
  private frame = 0;
  private previousButtons: boolean[] = [];
  private actionListeners = new Set<ActionListener>();
  private statusListeners = new Set<StatusListener>();
  private connectionListeners = new Set<ConnectionListener>();

  private lastNavigationTime = 0;
  private activeNavDirection: ControllerAction | null = null;

  // Configurable options
  public deadzone = 0.28;
  public repeatDelay = 420;
  public repeatInterval = 180;
  public analogSensitivity: AnalogSensitivity = "normal";
  public vibrationEnabled = true;
  public vibrationIntensity: VibrationIntensity = "medium";
  public customButtonMap: ButtonMappingConfig = { ...DEFAULT_BUTTON_MAP };
  public preferredSlot: number | null = null;

  private zeroFrames = 0;

  private lastSnapshot: ControllerSnapshot = {
    connected: false,
    index: null,
    id: "",
    axes: [],
    buttons: [],
    buttonValues: [],
    leftTrigger: 0,
    rightTrigger: 0,
  };

  private rightStickScrollTimer = 0;

  start() {
    if (this.frame) return;
    const poll = () => {
      this.poll();
      this.frame = requestAnimationFrame(poll);
    };
    this.frame = requestAnimationFrame(poll);
  }

  stop() {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }

  onAction(listener: ActionListener) {
    this.actionListeners.add(listener);
    return () => {
      this.actionListeners.delete(listener);
    };
  }

  onStatus(listener: StatusListener) {
    this.statusListeners.add(listener);
    listener(this.lastSnapshot);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  onConnectionChange(listener: ConnectionListener) {
    this.connectionListeners.add(listener);
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  public setSensitivity(sensitivity: AnalogSensitivity) {
    this.analogSensitivity = sensitivity;
    if (sensitivity === "low") {
      this.deadzone = 0.36;
      this.repeatDelay = 500;
      this.repeatInterval = 230;
    } else if (sensitivity === "high") {
      this.deadzone = 0.22;
      this.repeatDelay = 340;
      this.repeatInterval = 140;
    } else {
      this.deadzone = 0.28;
      this.repeatDelay = 420;
      this.repeatInterval = 180;
    }
  }

  public triggerVibration(type: "select" | "back" | "launch" | "error" | "nav" = "select") {
    if (!this.vibrationEnabled) return;
    const pads = navigator.getGamepads?.() || [];
    const pad = this.lastSnapshot.index !== null ? pads[this.lastSnapshot.index] : null;
    if (!pad || !pad.vibrationActuator) return;

    const multiplier =
      this.vibrationIntensity === "low" ? 0.35 : this.vibrationIntensity === "high" ? 1.0 : 0.65;

    let weak = 0.3 * multiplier;
    let strong = 0.3 * multiplier;
    let duration = 60;

    switch (type) {
      case "nav":
        weak = 0.15 * multiplier;
        strong = 0.08 * multiplier;
        duration = 30;
        break;
      case "select":
        weak = 0.45 * multiplier;
        strong = 0.35 * multiplier;
        duration = 70;
        break;
      case "back":
        weak = 0.3 * multiplier;
        strong = 0.45 * multiplier;
        duration = 85;
        break;
      case "launch":
        weak = 0.8 * multiplier;
        strong = 0.9 * multiplier;
        duration = 180;
        break;
      case "error":
        weak = 0.9 * multiplier;
        strong = 1.0 * multiplier;
        duration = 160;
        break;
    }

    try {
      pad.vibrationActuator
        .playEffect("dual-rumble", {
          startDelay: 0,
          duration,
          weakMagnitude: Math.min(1.0, weak),
          strongMagnitude: Math.min(1.0, strong),
        })
        .catch(() => {});
    } catch {
      // Vibration actuator unsupported
    }
  }

  public getConnectedSlots(): number[] {
    const pads = navigator.getGamepads?.() || [];
    const slots: number[] = [];
    for (let i = 0; i < Math.min(pads.length, 4); i++) {
      if (pads[i] && pads[i]!.connected) {
        slots.push(i);
      }
    }
    return slots;
  }

  private poll() {
    const pads = navigator.getGamepads?.() || [];
    const connectedSlots = this.getConnectedSlots();

    // Select target slot (honor preferredSlot if valid, else first connected)
    const slot =
      this.preferredSlot !== null && connectedSlots.includes(this.preferredSlot)
        ? this.preferredSlot
        : connectedSlots.length > 0
        ? connectedSlots[0]
        : null;

    const pad = slot !== null ? pads[slot] : null;

    if (!pad) {
      if (this.lastSnapshot.connected) {
        this.publishConnection({ connected: false, index: null, id: "" });
        this.lastSnapshot = {
          connected: false,
          index: null,
          id: "",
          axes: [],
          buttons: [],
          buttonValues: [],
          leftTrigger: 0,
          rightTrigger: 0,
        };
        this.publishStatus(this.lastSnapshot);
      }
      this.previousButtons = [];
      this.activeNavDirection = null;
      return;
    }

    const previousSnapshot = this.lastSnapshot;
    const buttons = pad.buttons.map((b) => b.pressed);
    const buttonValues = pad.buttons.map((b) => b.value);
    const axes = Array.from(pad.axes);

    const activeSlot = slot ?? 0;
    const snapshot: ControllerSnapshot = {
      connected: true,
      index: activeSlot,
      id: pad.id || `Controller ${activeSlot + 1}`,
      axes,
      buttons,
      buttonValues,
      leftTrigger: pad.buttons[6]?.value || 0,
      rightTrigger: pad.buttons[7]?.value || 0,
    };

    // Connection transition detection before state overwrite
    if (!previousSnapshot.connected || previousSnapshot.index !== activeSlot) {
      this.publishConnection({ connected: true, index: activeSlot, id: snapshot.id });
    }

    // 1. Directional Navigation (D-Pad + Left Stick)
    this.processNavigation(pad);

    // 2. Action Buttons (Rising Edge detection)
    for (const key in this.customButtonMap) {
      const btnIndex = Number(key);
      const action = this.customButtonMap[btnIndex];
      if (action && this.isRisingEdge(buttons, btnIndex)) {
        this.emitAction({ action });
        if (action === "SELECT") {
          this.triggerVibration("select");
        } else if (action === "BACK") {
          this.triggerVibration("back");
        } else {
          this.triggerVibration("nav");
        }
      }
    }

    // 3. Triggers L2 / R2 (L2 = Scroll Down, R2 = Scroll Up)
    const ltVal = pad.buttons[6]?.value || 0;
    const rtVal = pad.buttons[7]?.value || 0;
    const ltActive = Boolean(pad.buttons[6]?.pressed || ltVal > 0.25);
    const rtActive = Boolean(pad.buttons[7]?.pressed || rtVal > 0.25);
    const now = performance.now();

    if (ltActive) {
      if (now - this.rightStickScrollTimer >= 50) {
        this.rightStickScrollTimer = now;
        this.emitAction({ action: "SCROLL_DOWN", value: ltVal || 1 });
      }
    } else if (rtActive) {
      if (now - this.rightStickScrollTimer >= 50) {
        this.rightStickScrollTimer = now;
        this.emitAction({ action: "SCROLL_UP", value: rtVal || 1 });
      }
    }

    // 4. Right Stick Continuous Scrolling
    const rightStickY =
      typeof axes[3] === "number" && Math.abs(axes[3]) > 0.12
        ? axes[3]
        : typeof axes[5] === "number" && Math.abs(axes[5]) > 0.12
        ? axes[5]
        : typeof axes[2] === "number" && Math.abs(axes[2]) > 0.12 && typeof axes[3] === "undefined"
        ? axes[2]
        : 0;

    if (Math.abs(rightStickY) > 0.12) {
      if (now - this.rightStickScrollTimer >= 22) {
        this.rightStickScrollTimer = now;
        this.emitAction({
          action: rightStickY < 0 ? "SCROLL_UP" : "SCROLL_DOWN",
          value: Math.abs(rightStickY),
        });
      }
    }

    this.previousButtons = buttons;
    this.lastSnapshot = snapshot;
    this.publishStatus(snapshot);
  }

  private processNavigation(pad: Gamepad) {
    const now = performance.now();
    const axes = Array.from(pad.axes);
    const lsX = axes[0] || 0;
    const lsY = axes[1] || 0;
    const magnitude = Math.hypot(lsX, lsY);

    // Check D-Pad Buttons (12: Up, 13: Down, 14: Left, 15: Right)
    const dpadUp = Boolean(pad.buttons[12]?.pressed);
    const dpadDown = Boolean(pad.buttons[13]?.pressed);
    const dpadLeft = Boolean(pad.buttons[14]?.pressed);
    const dpadRight = Boolean(pad.buttons[15]?.pressed);

    let navDirection: ControllerAction | null = null;

    if (dpadUp) {
      navDirection = "NAV_UP";
    } else if (dpadDown) {
      navDirection = "NAV_DOWN";
    } else if (dpadLeft) {
      navDirection = "NAV_LEFT";
    } else if (dpadRight) {
      navDirection = "NAV_RIGHT";
    } else if (magnitude > this.deadzone) {
      const angle = (Math.atan2(lsY, lsX) * 180) / Math.PI;

      if (angle >= -45 && angle < 45) {
        navDirection = "NAV_RIGHT";
      } else if (angle >= 45 && angle < 135) {
        navDirection = "NAV_DOWN";
      } else if (angle >= 135 || angle < -135) {
        navDirection = "NAV_LEFT";
      } else if (angle >= -135 && angle < -45) {
        navDirection = "NAV_UP";
      }
    }

    if (!navDirection) {
      this.zeroFrames++;
      if (this.zeroFrames >= 3) {
        this.activeNavDirection = null;
      }
      return;
    }

    this.zeroFrames = 0;

    const changed = navDirection !== this.activeNavDirection;
    const requiredDelay = changed ? this.repeatDelay : this.repeatInterval;
    const timeElapsed = now - this.lastNavigationTime;

    if (changed || timeElapsed >= requiredDelay) {
      this.activeNavDirection = navDirection;
      this.lastNavigationTime = now;
      this.emitAction({ action: navDirection });
      this.triggerVibration("nav");
    }
  }

  private isRisingEdge(buttons: boolean[], index: number): boolean {
    return Boolean(buttons[index] && !this.previousButtons[index]);
  }

  private emitAction(event: ControllerEvent) {
    this.actionListeners.forEach((listener) => listener(event));
  }

  private publishStatus(snapshot: ControllerSnapshot) {
    this.statusListeners.forEach((listener) => listener(snapshot));
  }

  private publishConnection(event: ControllerConnectionEvent) {
    this.connectionListeners.forEach((listener) => listener(event));
  }
}
