"""
GameFun — Core Engine
=====================
Physical controller detection (pygame/SDL2 — reads generic DirectInput/HID/USB/BT devices),
normalization, automatic smart mapping, layout presets, per-game process auto profile switching,
and virtual XInput output (via vgamepad / ViGEmBus).

This module has no GUI dependencies — the GUI layer calls into it.
"""

import sys
import os
import time
import json
import re
import ctypes
from dataclasses import dataclass, field
from pathlib import Path

import pygame

try:
    import vgamepad as vg
    VGAMEPAD_AVAILABLE = True
except Exception:
    VGAMEPAD_AVAILABLE = False

try:
    import psutil
    PSUTIL_AVAILABLE = True
except Exception:
    PSUTIL_AVAILABLE = False


def get_vigem_installer_path() -> str | None:
    """Finds the bundled ViGEmBusSetup MSI installer."""
    try:
        import vgamepad
        base_dir = os.path.dirname(vgamepad.__file__)
        msi = os.path.join(base_dir, 'win', 'vigem', 'install', 'x64', 'ViGEmBusSetup_x64.msi')
        if os.path.exists(msi):
            return msi
    except Exception:
        pass
    candidates = [
        Path(sys.executable).parent / "ViGEmBusSetup_x64.msi",
        Path(__file__).parent / "ViGEmBusSetup_x64.msi",
        Path(__file__).parent / "dist" / "ViGEmBusSetup_x64.msi",
    ]
    for c in candidates:
        if c.exists():
            return str(c)
    return None


def install_vigem_driver() -> bool:
    """Installs ViGEmBus driver using admin elevation (UAC prompt)."""
    msi = get_vigem_installer_path()
    if msi and os.path.exists(msi):
        res = ctypes.windll.shell32.ShellExecuteW(
            None, "runas", "msiexec.exe", f'/i "{msi}" /passive /norestart', None, 1
        )
        return res > 32
    return False


def check_driver_available() -> bool:
    """Checks if ViGEmBus can successfully create a virtual gamepad."""
    try:
        import vgamepad as vg_check
        pad = vg_check.VX360Gamepad()
        pad.reset()
        pad.update()
        del pad
        return True
    except Exception:
        return False


PLAYSTATION_BUTTONS = [
    "CROSS", "CIRCLE", "SQUARE", "TRIANGLE", "L1", "R1", "L2", "R2",
    "L3", "R3", "DPAD_UP", "DPAD_DOWN", "DPAD_LEFT", "DPAD_RIGHT",
    "PS", "OPTIONS", "SHARE", "NONE"
]
PLAYSTATION_AXES = ["LEFT_X", "LEFT_Y", "RIGHT_X", "RIGHT_Y", "L2", "R2", "NONE"]

XBOX_BUTTONS = [
    "A", "B", "X", "Y", "LB", "RB", "BACK", "START",
    "L3", "R3", "DPAD_UP", "DPAD_DOWN", "DPAD_LEFT", "DPAD_RIGHT", "GUIDE", "NONE"
]
XBOX_AXES = ["LEFT_X", "LEFT_Y", "RIGHT_X", "RIGHT_Y", "LT", "RT", "NONE"]

LEGACY_TO_STANDARD = {
    "A": "CROSS", "B": "CIRCLE", "X": "SQUARE", "Y": "TRIANGLE",
    "LB": "L1", "RB": "R1", "BACK": "SHARE", "START": "OPTIONS",
    "GUIDE": "PS", "LT": "L2", "RT": "R2",
}

STANDARD_TO_XBOX = {
    "CROSS": "A", "CIRCLE": "B", "SQUARE": "X", "TRIANGLE": "Y",
    "L1": "LB", "R1": "RB", "L2": "LT", "R2": "RT",
    "SHARE": "BACK", "OPTIONS": "START", "PS": "GUIDE",
}

VIGEM_XBOX360_GUIDS = {
    "030003f05e0400008e02000000007200",
}

# ---------------------------------------------------------------------------
# Presets and Smart Auto-Mapping
# ---------------------------------------------------------------------------

PRESETS = {
    "Generic USB Joystick (Standard)": {
        "mappings": {
            "buttons": {
                "0": "TRIANGLE", "1": "CIRCLE", "2": "CROSS", "3": "SQUARE",
                "4": "L1", "5": "R1", "6": "L2", "7": "R2",
                "8": "SHARE", "9": "OPTIONS", "10": "L3", "11": "R3"
            },
            "axes": {
                "0": "LEFT_X", "1": "LEFT_Y", "2": "RIGHT_X", "3": "RIGHT_Y"
            },
            "hats": {"0": "DPAD"}
        },
        "axis_settings": {
            "1": {"invert": True, "deadzone": 0.08},
            "3": {"invert": True, "deadzone": 0.08}
        },
        "layout": "playstation"
    },
    "Twin USB / PS2 Adapter (Axes 0,1,2,3)": {
        "mappings": {
            "buttons": {
                "0": "TRIANGLE", "1": "CIRCLE", "2": "CROSS", "3": "SQUARE",
                "4": "L1", "5": "R1", "6": "L2", "7": "R2",
                "8": "SHARE", "9": "OPTIONS", "10": "L3", "11": "R3"
            },
            "axes": {
                "0": "LEFT_X", "1": "LEFT_Y", "2": "RIGHT_Y", "3": "RIGHT_X"
            },
            "hats": {"0": "DPAD"}
        },
        "axis_settings": {
            "1": {"invert": True, "deadzone": 0.08},
            "2": {"invert": True, "deadzone": 0.08}
        },
        "layout": "playstation"
    },
    "Twin USB / PS2 Adapter (Axes 0,1,2,4)": {
        "mappings": {
            "buttons": {
                "0": "TRIANGLE", "1": "CIRCLE", "2": "CROSS", "3": "SQUARE",
                "4": "L1", "5": "R1", "6": "L2", "7": "R2",
                "8": "SHARE", "9": "OPTIONS", "10": "L3", "11": "R3"
            },
            "axes": {
                "0": "LEFT_X", "1": "LEFT_Y", "2": "RIGHT_X", "4": "RIGHT_Y"
            },
            "hats": {"0": "DPAD"}
        },
        "axis_settings": {
            "1": {"invert": True, "deadzone": 0.08},
            "4": {"invert": True, "deadzone": 0.08}
        },
        "layout": "playstation"
    },
    "Xbox Style (A/B/X/Y)": {
        "mappings": {
            "buttons": {
                "0": "CROSS", "1": "CIRCLE", "2": "SQUARE", "3": "TRIANGLE",
                "4": "L1", "5": "R1", "6": "SHARE", "7": "OPTIONS",
                "8": "L3", "9": "R3", "10": "PS"
            },
            "axes": {
                "0": "LEFT_X", "1": "LEFT_Y", "2": "L2", "3": "RIGHT_X", "4": "RIGHT_Y", "5": "R2"
            },
            "hats": {"0": "DPAD"}
        },
        "axis_settings": {
            "1": {"invert": True, "deadzone": 0.08},
            "4": {"invert": True, "deadzone": 0.08}
        },
        "layout": "xbox"
    },
    "PlayStation Style (✕/◯/▢/△)": {
        "mappings": {
            "buttons": {
                "0": "SQUARE", "1": "CROSS", "2": "CIRCLE", "3": "TRIANGLE",
                "4": "L1", "5": "R1", "6": "L2", "7": "R2",
                "8": "SHARE", "9": "OPTIONS", "10": "L3", "11": "R3", "12": "PS"
            },
            "axes": {
                "0": "LEFT_X", "1": "LEFT_Y", "2": "RIGHT_X", "3": "RIGHT_Y"
            },
            "hats": {"0": "DPAD"}
        },
        "axis_settings": {
            "1": {"invert": True, "deadzone": 0.08},
            "3": {"invert": True, "deadzone": 0.08}
        },
        "layout": "playstation"
    }
}


def get_smart_default_profile(num_buttons: int, num_axes: int, num_hats: int, name: str = "Default") -> dict:
    """Generates a smart out-of-the-box profile for any DirectInput joystick."""
    button_mapping = {}
    axis_mapping = {}
    hat_mapping = {}
    axis_settings = {}

    standard_face = ["CROSS", "CIRCLE", "SQUARE", "TRIANGLE"]
    for i in range(min(4, num_buttons)):
        button_mapping[str(i)] = standard_face[i]

    shoulders = ["L1", "R1", "L2", "R2"]
    for i in range(4, min(8, num_buttons)):
        button_mapping[str(i)] = shoulders[i - 4]

    if num_buttons > 8:
        button_mapping["8"] = "SHARE"
    if num_buttons > 9:
        button_mapping["9"] = "OPTIONS"
    if num_buttons > 10:
        button_mapping["10"] = "L3"
    if num_buttons > 11:
        button_mapping["11"] = "R3"
    if num_buttons > 12:
        button_mapping["12"] = "PS"

    if num_axes >= 2:
        axis_mapping["0"] = "LEFT_X"
        axis_mapping["1"] = "LEFT_Y"
        axis_settings["1"] = {"invert": True, "deadzone": 0.08}

    if num_axes >= 4:
        axis_mapping["2"] = "RIGHT_X"
        axis_mapping["3"] = "RIGHT_Y"
        axis_settings["3"] = {"invert": True, "deadzone": 0.08}
    elif num_axes == 3:
        axis_mapping["2"] = "RIGHT_X"

    if num_hats >= 1:
        hat_mapping["0"] = "DPAD"

    return {
        "name": name,
        "mappings": {
            "buttons": button_mapping,
            "axes": axis_mapping,
            "hats": hat_mapping
        },
        "axis_settings": axis_settings,
        "layout": "playstation"
    }


# ---------------------------------------------------------------------------
# Normalized state
# ---------------------------------------------------------------------------

@dataclass
class NormalizedState:
    buttons: dict = field(default_factory=dict)   # physical index -> bool
    axes: dict = field(default_factory=dict)       # physical index -> float [-1,1]
    hats: dict = field(default_factory=dict)       # physical index -> (x, y)
    timestamp: float = 0.0
    device_id: int = -1


# ---------------------------------------------------------------------------
# Physical controller
# ---------------------------------------------------------------------------

class PhysicalController:
    """Wraps one pygame joystick and produces a NormalizedState on poll()."""

    def __init__(self, joystick: "pygame.joystick.Joystick"):
        self.joystick = joystick
        self.joystick.init()
        self.device_id = joystick.get_instance_id()
        self.name = joystick.get_name()
        self.num_buttons = joystick.get_numbuttons()
        self.num_axes = joystick.get_numaxes()
        self.num_hats = joystick.get_numhats()
        try:
            self.guid = joystick.get_guid()
        except Exception:
            self.guid = ""
        self.state = NormalizedState(device_id=self.device_id)

        self._poll_count = 0
        self._rate_window_start = time.perf_counter()
        self.poll_rate_hz = 0.0
        self.last_poll_time = time.perf_counter()

    def poll(self) -> NormalizedState:
        t0 = time.perf_counter()
        buttons = {i: bool(self.joystick.get_button(i)) for i in range(self.num_buttons)}
        axes = {i: float(self.joystick.get_axis(i)) for i in range(self.num_axes)}
        hats = {i: self.joystick.get_hat(i) for i in range(self.num_hats)}
        now = time.perf_counter()
        self.state = NormalizedState(buttons=buttons, axes=axes, hats=hats,
                                      timestamp=now, device_id=self.device_id)
        self._poll_count += 1
        if now - self._rate_window_start >= 1.0:
            self.poll_rate_hz = self._poll_count / (now - self._rate_window_start)
            self._poll_count = 0
            self._rate_window_start = now
        self.last_poll_time = now
        self.last_poll_duration_ms = (now - t0) * 1000.0
        return self.state


# ---------------------------------------------------------------------------
# Input manager — discovery + hot-plug
# ---------------------------------------------------------------------------

class InputManager:
    def __init__(self):
        pygame.init()
        pygame.joystick.init()
        self.controllers: dict[int, PhysicalController] = {}

    def scan(self):
        """Re-enumerate all currently connected joysticks."""
        try:
            pygame.joystick.init()
            found = {}
            for i in range(pygame.joystick.get_count()):
                try:
                    j = pygame.joystick.Joystick(i)
                    if j.get_guid().lower() in VIGEM_XBOX360_GUIDS:
                        continue
                    device_id = j.get_instance_id()
                    if device_id in self.controllers:
                        found[device_id] = self.controllers[device_id]
                    else:
                        pc = PhysicalController(j)
                        found[pc.device_id] = pc
                except Exception:
                    pass

            for device_id, controller in list(self.controllers.items()):
                if device_id not in found:
                    try:
                        controller.joystick.quit()
                    except Exception:
                        pass

            self.controllers = found
            return list(self.controllers.values())
        except Exception:
            return []

    def pump_events(self) -> bool:
        """Process SDL events; returns True if a hot-plug event occurred."""
        changed = False
        try:
            for e in pygame.event.get():
                if e.type in (pygame.JOYDEVICEADDED, pygame.JOYDEVICEREMOVED):
                    changed = True
        except Exception:
            pass
        return changed

    def poll_all(self):
        res = {}
        for cid, c in list(self.controllers.items()):
            try:
                res[cid] = c.poll()
            except Exception:
                pass
        return res


# ---------------------------------------------------------------------------
# Virtual XInput pad
# ---------------------------------------------------------------------------

class VirtualXbox360Pad:
    """One virtual Xbox 360 controller, backed by ViGEmBus via vgamepad."""

    _BUTTON_MAP = None

    def __init__(self):
        self.available = False
        self.pad = None
        self._lx = self._ly = self._rx = self._ry = 0.0
        self.init_pad()

    def init_pad(self):
        try:
            import vgamepad as vg
            self.pad = vg.VX360Gamepad()
            self.available = True
            if VirtualXbox360Pad._BUTTON_MAP is None:
                VirtualXbox360Pad._BUTTON_MAP = {
                    "A": vg.XUSB_BUTTON.XUSB_GAMEPAD_A,
                    "B": vg.XUSB_BUTTON.XUSB_GAMEPAD_B,
                    "X": vg.XUSB_BUTTON.XUSB_GAMEPAD_X,
                    "Y": vg.XUSB_BUTTON.XUSB_GAMEPAD_Y,
                    "LB": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER,
                    "RB": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER,
                    "BACK": vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK,
                    "START": vg.XUSB_BUTTON.XUSB_GAMEPAD_START,
                    "L3": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_THUMB,
                    "R3": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_THUMB,
                    "DPAD_UP": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_UP,
                    "DPAD_DOWN": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_DOWN,
                    "DPAD_LEFT": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_LEFT,
                    "DPAD_RIGHT": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_RIGHT,
                    "GUIDE": vg.XUSB_BUTTON.XUSB_GAMEPAD_GUIDE,
                }
        except Exception:
            self.available = False
            self.pad = None

    def set_button(self, xbox_button: str, pressed: bool):
        if not self.available or xbox_button in (None, "NONE") or self.pad is None:
            return
        btn = self._BUTTON_MAP.get(xbox_button)
        if btn is None:
            return
        try:
            if pressed:
                self.pad.press_button(button=btn)
            else:
                self.pad.release_button(button=btn)
        except Exception:
            pass

    def set_axis(self, xbox_axis: str, value: float):
        if not self.available or xbox_axis in (None, "NONE") or self.pad is None:
            return
        value = max(-1.0, min(1.0, value))
        try:
            if xbox_axis == "LEFT_X":
                self._lx = value
                self.pad.left_joystick_float(x_value_float=self._lx, y_value_float=self._ly)
            elif xbox_axis == "LEFT_Y":
                self._ly = value
                self.pad.left_joystick_float(x_value_float=self._lx, y_value_float=self._ly)
            elif xbox_axis == "RIGHT_X":
                self._rx = value
                self.pad.right_joystick_float(x_value_float=self._rx, y_value_float=self._ry)
            elif xbox_axis == "RIGHT_Y":
                self._ry = value
                self.pad.right_joystick_float(x_value_float=self._rx, y_value_float=self._ry)
            elif xbox_axis == "LT":
                self.pad.left_trigger_float(value_float=max(0.0, value))
            elif xbox_axis == "RT":
                self.pad.right_trigger_float(value_float=max(0.0, value))
        except Exception:
            pass

    def update(self):
        if self.available and self.pad is not None:
            try:
                self.pad.update()
            except Exception:
                pass

    def reset(self):
        if self.available and self.pad is not None:
            try:
                self.pad.reset()
                self.pad.update()
            except Exception:
                pass


# ---------------------------------------------------------------------------
# Remap engine
# ---------------------------------------------------------------------------

class RemapEngine:
    """Applies a profile's mapping + dead zone/sensitivity/invert to a state."""

    def __init__(self, profile: dict):
        self.profile = profile

    @staticmethod
    def apply_axis_settings(raw: float, settings: dict) -> float:
        minimum = float(settings.get("minimum", -1.0))
        maximum = float(settings.get("maximum", 1.0))
        center = float(settings.get("center", 0.0))
        if maximum <= minimum:
            minimum, maximum = -1.0, 1.0
        raw = max(minimum, min(maximum, raw))
        if raw >= center:
            raw = (raw - center) / max(1e-6, maximum - center)
        else:
            raw = (raw - center) / max(1e-6, center - minimum)

        deadzone = max(0.0, min(0.95, float(settings.get("deadzone", 0.08))))
        sensitivity = float(settings.get("sensitivity", 1.0))
        invert = bool(settings.get("invert", False))

        if abs(raw) < deadzone:
            raw = 0.0
        else:
            sign = 1.0 if raw > 0 else -1.0
            raw = sign * (abs(raw) - deadzone) / max(1e-6, (1.0 - deadzone))

        raw *= sensitivity
        if invert:
            raw = -raw
        return max(-1.0, min(1.0, raw))

    @staticmethod
    def _standard_target(target: str) -> str:
        return LEGACY_TO_STANDARD.get(target, target)

    @staticmethod
    def _trigger_value(raw: float, settings: dict) -> float:
        if settings.get("trigger_mode", "centered") == "centered":
            return max(0.0, min(1.0, (raw + 1.0) / 2.0))
        return max(0.0, min(1.0, raw))

    def process(self, state: NormalizedState, vpad: VirtualXbox360Pad):
        try:
            mappings = self.profile.get("mappings", {})
            axis_settings = self.profile.get("axis_settings", {})

            for idx_str, target in mappings.get("buttons", {}).items():
                pressed = state.buttons.get(int(idx_str), False)
                target = self._standard_target(target)
                xbox_target = STANDARD_TO_XBOX.get(target, target)
                if target in ("L2", "R2"):
                    vpad.set_axis(xbox_target, 1.0 if pressed else 0.0)
                else:
                    vpad.set_button(xbox_target, pressed)

            for idx_str, target in mappings.get("axes", {}).items():
                raw = state.axes.get(int(idx_str), 0.0)
                settings = axis_settings.get(idx_str, {})
                target = self._standard_target(target)
                if target in ("L2", "R2"):
                    vpad.set_axis(STANDARD_TO_XBOX[target], self._trigger_value(raw, settings))
                else:
                    if target in ("LEFT_Y", "RIGHT_Y") and "invert" not in settings:
                        settings = dict(settings)
                        settings["invert"] = True
                    value = self.apply_axis_settings(raw, settings)
                    vpad.set_axis(STANDARD_TO_XBOX.get(target, target), value)

            dpad = {"DPAD_UP": False, "DPAD_DOWN": False,
                    "DPAD_LEFT": False, "DPAD_RIGHT": False}
            for idx_str, target in mappings.get("hats", {}).items():
                hx, hy = state.hats.get(int(idx_str), (0, 0))
                if target in ("DPAD", "HAT"):
                    dpad["DPAD_UP"] |= hy == 1
                    dpad["DPAD_DOWN"] |= hy == -1
                    dpad["DPAD_LEFT"] |= hx == -1
                    dpad["DPAD_RIGHT"] |= hx == 1

            for idx_str, target in mappings.get("buttons", {}).items():
                target = self._standard_target(target)
                if target in dpad:
                    dpad[target] |= state.buttons.get(int(idx_str), False)
            for target, pressed in dpad.items():
                vpad.set_button(target, pressed)

            vpad.update()
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Game Process Watcher
# ---------------------------------------------------------------------------

class GameProcessWatcher:
    """Watches active system processes and triggers profile auto-switching."""

    def __init__(self, game_profiles: dict, on_game_change=None):
        self.game_profiles = game_profiles  # exe_name.lower() -> profile_name
        self.on_game_change = on_game_change
        self.current_active_game = None
        self.last_check = 0.0

    def check(self):
        now = time.time()
        if now - self.last_check < 2.0:
            return
        self.last_check = now

        if not PSUTIL_AVAILABLE:
            return

        running_exes = set()
        try:
            for proc in psutil.process_iter(['name']):
                try:
                    name = proc.info.get('name')
                    if name:
                        running_exes.add(name.lower())
                except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                    pass
        except Exception:
            return

        detected = None
        for exe_name, profile_name in self.game_profiles.items():
            if exe_name.lower() in running_exes:
                detected = (exe_name.lower(), profile_name)
                break

        if detected != self.current_active_game:
            self.current_active_game = detected
            if self.on_game_change:
                self.on_game_change(detected)


# ---------------------------------------------------------------------------
# Profile manager
# ---------------------------------------------------------------------------

class ProfileManager:
    def __init__(self, profiles_dir: Path):
        self.profiles_dir = Path(profiles_dir)
        try:
            self.profiles_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            pass
        self.game_profiles_path = self.profiles_dir / "game_profiles.json"

    def default_profile(self) -> dict:
        return {
            "name": "Default",
            "mappings": {"buttons": {}, "axes": {}, "hats": {}},
            "axis_settings": {},
            "layout": "playstation",
        }

    def load(self, name: str, controller: PhysicalController = None) -> dict:
        clean_name = re.sub(r"[^A-Za-z0-9_.-]+", "_", name).strip("_.") or "default"
        path = self.profiles_dir / f"{clean_name}.json"
        if not path.exists():
            if controller is not None:
                smart_profile = get_smart_default_profile(
                    num_buttons=controller.num_buttons,
                    num_axes=controller.num_axes,
                    num_hats=controller.num_hats,
                    name=clean_name
                )
                self.save(clean_name, smart_profile)
                return smart_profile
            return self.default_profile()

        try:
            with open(path, "r", encoding="utf-8") as f:
                profile = json.load(f)
            if not isinstance(profile, dict):
                return self.default_profile()
            profile.setdefault("mappings", {"buttons": {}, "axes": {}, "hats": {}})
            profile.setdefault("axis_settings", {})
            profile.setdefault("layout", "playstation")
            return profile
        except Exception as e:
            print(f"Error loading profile {path}: {e}")
            if controller is not None:
                return get_smart_default_profile(controller.num_buttons, controller.num_axes, controller.num_hats, clean_name)
            return self.default_profile()

    def save(self, name: str, profile: dict):
        clean_name = re.sub(r"[^A-Za-z0-9_.-]+", "_", name).strip("_.") or "default"
        path = self.profiles_dir / f"{clean_name}.json"
        try:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(profile, f, indent=2)
        except Exception as e:
            print(f"Error saving profile {path}: {e}")

    def list_profiles(self):
        try:
            res = []
            for p in self.profiles_dir.glob("*.json"):
                if p.name != "game_profiles.json":
                    try:
                        with open(p, "r", encoding="utf-8") as f:
                            data = json.load(f)
                            if isinstance(data, dict):
                                res.append(p.stem)
                    except Exception:
                        pass
            return sorted(res)
        except Exception:
            return []

    def load_game_profiles(self) -> dict:
        if not self.game_profiles_path.exists():
            return {}
        try:
            with open(self.game_profiles_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def save_game_profiles(self, game_profiles: dict):
        try:
            with open(self.game_profiles_path, "w", encoding="utf-8") as f:
                json.dump(game_profiles, f, indent=2)
        except Exception:
            pass
