"""
NexusPad PC — Parallel Multi-Player Engine (Always Xbox 360 XInput)
===================================================================
Supports 1..4 simultaneous Android phones on the same Wi-Fi LAN:
  - Deterministic slot assignment: 1st unique phone -> P1, 2nd -> P2, 3rd -> P3, 4th -> P4
  - Strict 1-phone-to-1-controller identity (keyed by persistent uint32 deviceId, fallback IP)
  - Switching Xbox UI <-> PS5 UI NEVER creates a second controller — reuses exact same VX360Gamepad
  - Delta-dirty updates: calls ViGEm pad.update() ONLY when input actually changed (~90% lower CPU)
  - Robust sequence recovery: resets on disconnect, idle > 1.5s, or app-restart seq jump
  - Per-player rumble routing & editable button remapping

Wire Protocol (little-endian, magic "NP" = 0x4E 0x50, version = 1):
  0x01 State Report    : 21 bytes legacy OR 25 bytes (+ uint32 deviceId)
  0x02 Discovery Ping  : 4 bytes
  0x03 Discovery Pong  : 4 bytes + utf8 pc name
  0x04 Mode Switch     : 5 bytes (+ optional uint32 deviceId = 9 bytes)
  0x05 Rumble Feedback : 6 bytes (PC -> Phone: large u8, small u8)
  0x06 Heartbeat       : 12 bytes (+ optional uint32 deviceId = 16 bytes)
  0x07 Player Assign   : 5 bytes (PC -> Phone: slot 1..4)
"""

from collections import deque
import json
import os
from pathlib import Path
import platform
import socket
import struct
import sys
import threading
import time
import winreg
import win_input

try:
    import vgamepad as vg
    VGAMEPAD_IMPORT_OK = True
except Exception as e:
    vg = None
    VGAMEPAD_IMPORT_OK = False
    VGAMEPAD_IMPORT_ERR = str(e)

MAGIC = b"NP"
VERSION = 1

TYPE_STATE = 0x01
TYPE_DISCOVER_PING = 0x02
TYPE_DISCOVER_PONG = 0x03
TYPE_MODE_SWITCH = 0x04
TYPE_RUMBLE = 0x05
TYPE_HEARTBEAT = 0x06
TYPE_PLAYER_ASSIGN = 0x07
TYPE_MOUSE = 0x10      # <2sBBBhh (9 bytes: action, dx, dy)
TYPE_KEY = 0x11        # <2sBBBB  (6 bytes: modFlags, vkCode)
TYPE_TEXT = 0x12       # <2sBBH + utf8 bytes
TYPE_MEDIA = 0x13      # <2sBBB   (5 bytes: mediaCmd)

MOUSE_STRUCT = struct.Struct("<2sBBBhh")
KEY_STRUCT = struct.Struct("<2sBBBB")
TEXT_HDR_STRUCT = struct.Struct("<2sBBH")
STATE_STRUCT_V1 = struct.Struct("<2sBBHBIBBhhhh")      # 21 bytes
STATE_STRUCT_V2 = struct.Struct("<2sBBHBIBBhhhhI")     # 25 bytes (+ deviceId)

MAX_PLAYERS = 4
PLAYER_COLORS = ["#22D3EE", "#10B981", "#F59E0B", "#A78BFA"]

# Unified button bit positions (matches Android GameButtons.kt)
BTN_A_CROSS = 1 << 0
BTN_B_CIRCLE = 1 << 1
BTN_X_SQUARE = 1 << 2
BTN_Y_TRIANGLE = 1 << 3
BTN_LB_L1 = 1 << 4
BTN_RB_R1 = 1 << 5
BTN_BACK_CREATE = 1 << 6
BTN_START_OPTIONS = 1 << 7
BTN_GUIDE_PS = 1 << 8
BTN_L3 = 1 << 9
BTN_R3 = 1 << 10
BTN_SHARE_TOUCHPAD = 1 << 11
BTN_MUTE_EXTRA = 1 << 12
BTN_LT_L2_CLICK = 1 << 13
BTN_RT_R2_CLICK = 1 << 14
BTN_DPAD_UP = 1 << 15
BTN_DPAD_DOWN = 1 << 16
BTN_DPAD_LEFT = 1 << 17
BTN_DPAD_RIGHT = 1 << 18

BUTTON_DEFS = [
    ("A_CROSS", BTN_A_CROSS, "A", "Cross"),
    ("B_CIRCLE", BTN_B_CIRCLE, "B", "Circle"),
    ("X_SQUARE", BTN_X_SQUARE, "X", "Square"),
    ("Y_TRIANGLE", BTN_Y_TRIANGLE, "Y", "Triangle"),
    ("LB_L1", BTN_LB_L1, "LB", "L1"),
    ("RB_R1", BTN_RB_R1, "RB", "R1"),
    ("BACK_CREATE", BTN_BACK_CREATE, "View", "Create"),
    ("START_OPTIONS", BTN_START_OPTIONS, "Menu", "Options"),
    ("GUIDE_PS", BTN_GUIDE_PS, "Xbox", "PS"),
    ("L3", BTN_L3, "L3", "L3"),
    ("R3", BTN_R3, "R3", "R3"),
    ("DPAD_UP", BTN_DPAD_UP, "D-Up", "D-Up"),
    ("DPAD_DOWN", BTN_DPAD_DOWN, "D-Down", "D-Down"),
    ("DPAD_LEFT", BTN_DPAD_LEFT, "D-Left", "D-Left"),
    ("DPAD_RIGHT", BTN_DPAD_RIGHT, "D-Right", "D-Right"),
]

TARGET_NAMES = [d[2] for d in BUTTON_DEFS] + ["None"]
DEFAULT_BUTTON_MAP = {d[0]: d[2] for d in BUTTON_DEFS}

KEY_TO_BIT = {d[0]: d[1] for d in BUTTON_DEFS}
TARGET_TO_XUSB = {}
if VGAMEPAD_IMPORT_OK:
    TARGET_TO_XUSB = {
        "A": vg.XUSB_BUTTON.XUSB_GAMEPAD_A,
        "B": vg.XUSB_BUTTON.XUSB_GAMEPAD_B,
        "X": vg.XUSB_BUTTON.XUSB_GAMEPAD_X,
        "Y": vg.XUSB_BUTTON.XUSB_GAMEPAD_Y,
        "LB": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER,
        "RB": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER,
        "View": vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK,
        "Menu": vg.XUSB_BUTTON.XUSB_GAMEPAD_START,
        "Xbox": vg.XUSB_BUTTON.XUSB_GAMEPAD_GUIDE,
        "L3": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_THUMB,
        "R3": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_THUMB,
        "D-Up": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_UP,
        "D-Down": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_DOWN,
        "D-Left": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_LEFT,
        "D-Right": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_RIGHT,
    }

CONFIG_DIR = Path(os.environ.get("APPDATA", str(Path.home()))) / "NexusPad"
CONFIG_FILE = CONFIG_DIR / "settings.json"

DEFAULT_SETTINGS = {
    "port": 42420,
    "startup_sound": True,
    "minimize_to_tray": True,
    "deadzone": 0.0,
    "invert_ly": False,
    "invert_ry": False,
    "forward_rumble": True,
    "start_with_windows": False,
    "pointer_sensitivity": 1.2,
    "button_map": dict(DEFAULT_BUTTON_MAP),
}


def resource_path(rel_path: str) -> Path:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base / rel_path


def load_settings() -> dict:
    cfg = dict(DEFAULT_SETTINGS)
    cfg["button_map"] = dict(DEFAULT_BUTTON_MAP)
    try:
        if CONFIG_FILE.exists():
            data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                for k in DEFAULT_SETTINGS:
                    if k in data:
                        if k == "button_map" and isinstance(data[k], dict):
                            bm = dict(DEFAULT_BUTTON_MAP)
                            bm.update({bk: bv for bk, bv in data[k].items() if bk in KEY_TO_BIT and bv in TARGET_NAMES})
                            cfg["button_map"] = bm
                        else:
                            cfg[k] = data[k]
    except Exception:
        pass
    return cfg


def save_settings(cfg: dict) -> bool:
    try:
        CONFIG_DIR.mkdir(parents=True, exist_ok=True)
        CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
        return True
    except Exception:
        return False


def get_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def set_autostart(enable: bool) -> tuple[bool, str]:
    key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
    try:
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_SET_VALUE)
        if enable:
            if getattr(sys, "frozen", False):
                cmd = f'"{sys.executable}" --minimized'
            else:
                main_py = Path(__file__).resolve().parent / "main.py"
                cmd = f'"{sys.executable}" "{main_py}" --minimized'
            winreg.SetValueEx(key, "NexusPad", 0, winreg.REG_SZ, cmd)
        else:
            try:
                winreg.DeleteValue(key, "NexusPad")
            except FileNotFoundError:
                pass
        winreg.CloseKey(key)
        return True, "Windows Startup updated."
    except Exception as e:
        return False, f"Could not update Startup registry: {e}"


def is_autostart_enabled() -> bool:
    key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
    try:
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_READ)
        winreg.QueryValueEx(key, "NexusPad")
        winreg.CloseKey(key)
        return True
    except Exception:
        return False


def apply_deadzone(val: int, dz: float) -> int:
    if dz <= 0.001:
        return val
    norm = val / 32767.0
    if abs(norm) < dz:
        return 0
    sign = 1.0 if norm > 0 else -1.0
    scaled = (abs(norm) - dz) / (1.0 - dz)
    return max(-32767, min(32767, int(round(sign * scaled * 32767.0))))


class PlayerSession:
    """Isolated virtual Xbox 360 slot (P1..P4) for one physical Android device."""

    def __init__(self, slot: int, device_key: str, addr: tuple[str, int]):
        self.slot = slot              # 1..4
        self.device_key = device_key  # persistent deviceId string or IP fallback
        self.addr = addr
        self.ip = addr[0]
        self.connected = True
        self.phone_ui_mode = 0        # 0 = Xbox UI, 1 = PS5 UI (always Xbox 360 on PC!)

        # Live input values
        self.buttons = 0
        self.lt = 0
        self.rt = 0
        self.lx = 0
        self.ly = 0
        self.rx = 0
        self.ry = 0

        # Delta cache to avoid redundant ViGEm IOCTLs
        self._last_applied = None

        # Telemetry
        self.last_seq = -1
        self.last_rx_time = time.monotonic()
        self.last_assign_sent = 0.0
        self.pkt_times = deque(maxlen=240)
        self.pkt_rate_hz = 0.0
        self.total_packets = 0
        self.dropped_packets = 0
        self.latency_history = deque([0] * 48, maxlen=48)
        self.rtt_ms = -1
        self.pad = None

    @property
    def color_hex(self) -> str:
        return PLAYER_COLORS[(self.slot - 1) % len(PLAYER_COLORS)]

    def reset_input(self):
        self.buttons = 0
        self.lt = 0
        self.rt = 0
        self.lx = 0
        self.ly = 0
        self.rx = 0
        self.ry = 0
        self._last_applied = None
        if self.pad is not None:
            try:
                self.pad.reset()
                self.pad.update()
            except Exception:
                pass

    def close_pad(self):
        if self.pad is not None:
            try:
                self.pad.reset()
                self.pad.update()
            except Exception:
                pass
            self.pad = None


class EngineSnapshot:
    """Read-only view for UI rendering."""

    def __init__(self):
        self.players: dict[int, PlayerSession] = {}
        self.vigem_ready = False
        self.vigem_error = ""
        self.server_running = False
        self.server_error = ""


class NexusPadEngine:
    """
    Event-driven single-socket parallel UDP router managing up to 4 independent
    virtual Xbox 360 controllers (P1..P4) with zero head-of-line blocking and
    ultra-low CPU usage via delta-dirty ViGEm updates.
    """

    def __init__(self, settings: dict, log_cb=None):
        self.settings = settings
        self.log_cb = log_cb or (lambda level, msg: None)
        self.pc_name = platform.node() or "Windows PC"

        self._lock = threading.Lock()
        self._running = False
        self._thread = None
        self._sock = None

        # Player identity tables: O(1) lookup per packet
        self._sessions_by_slot: dict[int, PlayerSession] = {}
        self._key_to_slot: dict[str, int] = {}

        # Health state
        self.vigem_ready = False
        self.vigem_error = ""
        self.server_running = False
        self.server_error = ""

        # Compiled active remap list: list of (src_bit, xusb_button)
        self._compiled_map = []
        self.rebuild_button_map()

        self._probe_vigem()

    def log(self, level: str, msg: str):
        self.log_cb(level, msg)

    def rebuild_button_map(self):
        if not VGAMEPAD_IMPORT_OK:
            self._compiled_map = []
            return
        bm = self.settings.get("button_map", DEFAULT_BUTTON_MAP)
        compiled = []
        for src_key, src_bit in KEY_TO_BIT.items():
            target_name = bm.get(src_key, DEFAULT_BUTTON_MAP.get(src_key, "None"))
            xusb = TARGET_TO_XUSB.get(target_name)
            if xusb is not None:
                compiled.append((src_bit, xusb))
        self._compiled_map = compiled

    def _probe_vigem(self):
        if not VGAMEPAD_IMPORT_OK:
            self.vigem_ready = False
            self.vigem_error = f"Python package 'vgamepad' missing ({VGAMEPAD_IMPORT_ERR})."
            self.log("ERROR", self.vigem_error)
            return
        try:
            test_pad = vg.VX360Gamepad()
            test_pad.reset()
            test_pad.update()
            del test_pad
            self.vigem_ready = True
            self.vigem_error = ""
            self.log("OK", "ViGEmBus XInput driver READY (supports P1–P4 parallel Xbox 360 pads).")
        except Exception as e:
            self.vigem_ready = False
            self.vigem_error = f"ViGEmBus driver not detected ({e}). Install ViGEmBusSetup_x64.msi and restart."
            self.log("ERROR", self.vigem_error)

    def _allocate_pad_for_session(self, session: PlayerSession):
        if not self.vigem_ready or session.pad is not None:
            return
        try:
            pad = vg.VX360Gamepad()
            pad.reset()
            pad.update()
            slot = session.slot

            def _rumble_cb(client, target, large_motor, small_motor, led_number, user_data, _slot=slot):
                if self.settings.get("forward_rumble", True):
                    self.send_rumble(_slot, int(large_motor), int(small_motor))

            try:
                pad.register_notification(callback_function=_rumble_cb)
            except Exception:
                pass
            session.pad = pad
        except Exception as e:
            self.log("ERROR", f"Failed to allocate virtual controller for P{session.slot}: {e}")

    def _get_or_create_session(self, device_key: str, addr: tuple[str, int]) -> PlayerSession | None:
        now = time.monotonic()
        with self._lock:
            existing_slot = self._key_to_slot.get(device_key)
            if existing_slot is not None and existing_slot in self._sessions_by_slot:
                sess = self._sessions_by_slot[existing_slot]
                if sess.addr != addr or not sess.connected:
                    sess.addr = addr
                    sess.ip = addr[0]
                    sess.connected = True
                    # Always reset seq when reconnecting so packets are NEVER dropped!
                    sess.last_seq = -1
                    self.log("OK", f"P{sess.slot} reconnected from {addr[0]} (same Xbox 360 controller reused)")
                    self._send_player_assign(sess)
                return sess

            # Assign lowest free slot P1..P4
            for slot in range(1, MAX_PLAYERS + 1):
                if slot not in self._sessions_by_slot:
                    sess = PlayerSession(slot, device_key, addr)
                    self._sessions_by_slot[slot] = sess
                    self._key_to_slot[device_key] = slot
                    self._allocate_pad_for_session(sess)
                    sess.last_assign_sent = now
                    self._send_player_assign(sess)
                    self.log("OK", f"Assigned P{slot} to {addr[0]} (Xbox 360 XInput ready)")
                    return sess

        self.log("WARN", f"Rejected {addr[0]} — all {MAX_PLAYERS} XInput slots (P1–P4) are currently full.")
        return None

    def release_slot(self, slot: int) -> bool:
        with self._lock:
            sess = self._sessions_by_slot.pop(slot, None)
            if sess is None:
                return False
            self._key_to_slot.pop(sess.device_key, None)
            sess.close_pad()
        self.log("INFO", f"Released slot P{slot} ({sess.ip}).")
        return True

    def _send_player_assign(self, sess: PlayerSession):
        if not self._sock:
            return
        try:
            pkt = struct.pack("<2sBBB", MAGIC, VERSION, TYPE_PLAYER_ASSIGN, sess.slot)
            self._sock.sendto(pkt, sess.addr)
            sess.last_assign_sent = time.monotonic()
        except Exception:
            pass

    def get_snapshot(self) -> tuple[list[dict], bool, str, bool, str]:
        """Thread-safe lightweight copy of all active slots for UI rendering."""
        with self._lock:
            items = []
            for slot in sorted(self._sessions_by_slot.keys()):
                s = self._sessions_by_slot[slot]
                items.append({
                    "slot": s.slot,
                    "ip": s.ip,
                    "connected": s.connected,
                    "phone_ui_mode": s.phone_ui_mode,
                    "buttons": s.buttons,
                    "lt": s.lt,
                    "rt": s.rt,
                    "lx": s.lx,
                    "ly": s.ly,
                    "rx": s.rx,
                    "ry": s.ry,
                    "pkt_rate_hz": s.pkt_rate_hz,
                    "total_packets": s.total_packets,
                    "dropped_packets": s.dropped_packets,
                    "latency_history": list(s.latency_history),
                    "rtt_ms": s.rtt_ms,
                    "color": s.color_hex,
                })
        return items, self.vigem_ready, self.vigem_error, self.server_running, self.server_error

    def get_connected_count(self) -> int:
        with self._lock:
            return sum(1 for s in self._sessions_by_slot.values() if s.connected)

    def send_rumble(self, slot: int, large_motor: int, small_motor: int) -> tuple[bool, str]:
        with self._lock:
            sess = self._sessions_by_slot.get(slot)
            if not sess or not sess.connected:
                return False, f"Player P{slot} is not connected."
            addr = sess.addr
        if not self._sock:
            return False, "Server socket is not running."
        try:
            pkt = struct.pack(
                "<2sBBBB",
                MAGIC,
                VERSION,
                TYPE_RUMBLE,
                max(0, min(255, int(large_motor))),
                max(0, min(255, int(small_motor))),
            )
            self._sock.sendto(pkt, addr)
            return True, f"Sent rumble ({large_motor}, {small_motor}) to P{slot} ({addr[0]})."
        except Exception as e:
            return False, f"Failed to send rumble to P{slot}: {e}"

    def pulse_test_button(self, slot: int = 1, button_bit: int = BTN_A_CROSS, duration_s: float = 0.24) -> tuple[bool, str]:
        if not self.vigem_ready:
            return False, self.vigem_error or "ViGEmBus driver not ready."
        with self._lock:
            sess = self._sessions_by_slot.get(slot)
            if sess is None:
                # Temporary standalone pulse pad for verifying Windows joy.cpl even before connecting a phone
                temp = None
                try:
                    temp = vg.VX360Gamepad()
                    temp.press_button(button=vg.XUSB_BUTTON.XUSB_GAMEPAD_A)
                    temp.update()
                except Exception as e:
                    return False, f"Pulse test failed: {e}"

                def _release_temp(_t=temp):
                    time.sleep(duration_s)
                    try:
                        _t.reset()
                        _t.update()
                    except Exception:
                        pass

                threading.Thread(target=_release_temp, daemon=True).start()
                return True, "Triggered test Xbox A pulse (check joy.cpl)."

        def _worker():
            self._apply_to_session(sess, button_bit, 0, 0, 0, 0, 0, 0)
            time.sleep(duration_s)
            self._apply_to_session(sess, 0, 0, 0, 0, 0, 0, 0)

        threading.Thread(target=_worker, daemon=True).start()
        return True, f"Triggered test Xbox A pulse on P{slot}."

    def start(self, port: int | None = None) -> bool:
        self.stop()
        use_port = int(port if port is not None else self.settings.get("port", 42420))
        self.settings["port"] = use_port
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            # On Windows, SO_REUSEADDR silently lets two UDP receivers share port 42420
            # while only ONE receives packets! Use SO_EXCLUSIVEADDRUSE to catch conflicts immediately.
            if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            else:
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 262144)
            sock.bind(("0.0.0.0", use_port))
            sock.settimeout(0.25)
            self._sock = sock
            self.server_running = True
            self.server_error = ""
        except OSError as e:
            self.server_running = False
            self.server_error = (
                f"UDP port {use_port} is already in use by another receiver (e.g. old nexus_pad_receiver.py "
                f"or an older NexusPad-PC tray icon). Close it and click Apply & Restart in Settings. [{e}]"
            )
            self.log("ERROR", self.server_error)
            return False

        self._running = True
        self._thread = threading.Thread(target=self._loop, daemon=True, name="NexusPad-Router")
        self._thread.start()
        self.log("OK", f"Multi-player UDP router active on port {use_port} (LAN IP: {get_local_ip()})")
        return True

    def stop(self):
        self._running = False
        if self._sock:
            try:
                self._sock.close()
            except Exception:
                pass
            self._sock = None
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=1.0)
        self._thread = None
        self.server_running = False
        with self._lock:
            for s in self._sessions_by_slot.values():
                s.connected = False
                s.last_seq = -1
                s.reset_input()

    def shutdown(self):
        self.stop()
        with self._lock:
            for s in self._sessions_by_slot.values():
                s.close_pad()
            self._sessions_by_slot.clear()
            self._key_to_slot.clear()

    def _seq_accept(self, sess: PlayerSession, seq: int, now: float) -> bool:
        """
        Accepts newer packets while automatically recovering from Android app restarts
        or reconnects where seq resets back to 0.
        """
        if sess.last_seq < 0 or (now - sess.last_rx_time) > 1.2:
            sess.last_seq = seq
            return True
        diff = (seq - sess.last_seq) & 0xFFFF
        if diff == 0:
            return False
        if diff < 32768:
            if diff > 1 and diff < 128:
                sess.dropped_packets += (diff - 1)
            sess.last_seq = seq
            return True
        # Large backward jump (> 200) indicates sender restarted its sequence counter!
        if (sess.last_seq - seq) & 0xFFFF > 200:
            sess.last_seq = seq
            return True
        sess.dropped_packets += 1
        return False

    def _apply_to_session(self, sess: PlayerSession, buttons: int, lt: int, rt: int, lx: int, ly: int, rx: int, ry: int):
        dz = float(self.settings.get("deadzone", 0.0))
        lx = apply_deadzone(lx, dz)
        ly = apply_deadzone(-ly if self.settings.get("invert_ly") else ly, dz)
        rx = apply_deadzone(rx, dz)
        ry = apply_deadzone(-ry if self.settings.get("invert_ry") else ry, dz)

        lt_c = max(0, min(255, lt))
        rt_c = max(0, min(255, rt))

        sess.buttons = buttons
        sess.lt = lt_c
        sess.rt = rt_c
        sess.lx = lx
        sess.ly = ly
        sess.rx = rx
        sess.ry = ry

        # Delta-dirty check: skip expensive ViGEmBus kernel IOCTL if nothing changed!
        cur_tuple = (buttons, lt_c, rt_c, lx, ly, rx, ry)
        if cur_tuple == sess._last_applied:
            return

        pad = sess.pad
        if pad is None:
            return
        try:
            # Build combined target XUSB bitmask once (faster than 15 press/release calls!)
            pressed_xusb = 0
            for src_bit, xusb in self._compiled_map:
                if buttons & src_bit:
                    pressed_xusb |= int(xusb)
            pad.report.wButtons = pressed_xusb
            pad.left_trigger(value=lt_c)
            pad.right_trigger(value=rt_c)
            pad.left_joystick(x_value=lx, y_value=ly)
            pad.right_joystick(x_value=rx, y_value=ry)
            pad.update()
            # Cache ONLY after pad.update() succeeds so failed updates always retry!
            sess._last_applied = cur_tuple
        except Exception as e:
            sess._last_applied = None
            self.log("WARN", f"P{sess.slot} ViGEm update error: {e}")

    def _extract_device_key(self, data: bytes, offset: int, ip: str) -> str:
        if len(data) >= offset + 4:
            dev_id = struct.unpack_from("<I", data, offset)[0]
            if dev_id != 0:
                return f"id:{dev_id:08x}"
        return f"ip:{ip}"

    def _loop(self):
        sock = self._sock
        last_housekeep = time.monotonic()

        while self._running and sock is not None:
            now = time.monotonic()

            # Periodic housekeeping every 0.35s (idle timeout + Hz calc + keepalive slot badge)
            if (now - last_housekeep) >= 0.35:
                cutoff = now - 1.0
                to_timeout = []
                with self._lock:
                    for slot, sess in self._sessions_by_slot.items():
                        while sess.pkt_times and sess.pkt_times[0] < cutoff:
                            sess.pkt_times.popleft()
                        sess.pkt_rate_hz = float(len(sess.pkt_times))
                        if sess.connected and (now - sess.last_rx_time) > 4.0:
                            sess.connected = False
                            sess.pkt_rate_hz = 0.0
                            sess.last_seq = -1
                            sess.reset_input()
                            to_timeout.append((slot, sess.ip))
                for slot, ip in to_timeout:
                    self.log("WARN", f"P{slot} ({ip}) timed out — virtual pad neutralized (ready to reconnect).")
                last_housekeep = now

            try:
                data, addr = sock.recvfrom(512)
            except socket.timeout:
                continue
            except OSError:
                break

            if len(data) < 4 or data[:2] != MAGIC:
                continue

            pkt_type = data[3]
            rx_now = time.monotonic()

            if pkt_type == TYPE_DISCOVER_PING:
                pong = MAGIC + bytes([VERSION, TYPE_DISCOVER_PONG]) + self.pc_name.encode("utf-8")[:64]
                try:
                    sock.sendto(pong, addr)
                except Exception:
                    pass
                self.log("INFO", f"LAN scan from {addr[0]} — replied '{self.pc_name}'")

            elif pkt_type == TYPE_HEARTBEAT:
                dev_key = self._extract_device_key(data, 12, addr[0])
                sess = self._get_or_create_session(dev_key, addr)
                if sess:
                    sess.last_rx_time = rx_now
                    if (rx_now - sess.last_assign_sent) > 2.5:
                        self._send_player_assign(sess)
                try:
                    sock.sendto(data[:12], addr)
                except Exception:
                    pass

            elif pkt_type == TYPE_MODE_SWITCH and len(data) >= 5:
                dev_key = self._extract_device_key(data, 5, addr[0])
                sess = self._get_or_create_session(dev_key, addr)
                if sess:
                    sess.last_rx_time = rx_now
                    sess.phone_ui_mode = 1 if data[4] == 1 else 0
                    ui_label = "PS5 UI" if sess.phone_ui_mode == 1 else "Xbox UI"
                    self.log("INFO", f"P{sess.slot} switched skin to {ui_label} (same Xbox 360 pad — no duplicate!)")

            elif pkt_type == TYPE_MOUSE and len(data) >= MOUSE_STRUCT.size:
                _, _, _, action, dx, dy = MOUSE_STRUCT.unpack_from(data)
                sens = float(self.settings.get("pointer_sensitivity", 1.2))
                try:
                    win_input.mouse_action(action, dx, dy, sens)
                except Exception as e:
                    self.log("WARN", f"Mouse input error: {e}")

            elif pkt_type == TYPE_KEY and len(data) >= KEY_STRUCT.size:
                _, _, _, mod_flags, vk_code = KEY_STRUCT.unpack_from(data)
                try:
                    win_input.send_vk_combo(vk_code, mod_flags)
                except Exception as e:
                    self.log("WARN", f"Keyboard input error: {e}")

            elif pkt_type == TYPE_TEXT and len(data) >= TEXT_HDR_STRUCT.size:
                _, _, _, length = TEXT_HDR_STRUCT.unpack_from(data)
                raw_txt = data[TEXT_HDR_STRUCT.size: TEXT_HDR_STRUCT.size + length]
                try:
                    win_input.send_unicode_text(raw_txt.decode("utf-8", errors="ignore"))
                except Exception as e:
                    self.log("WARN", f"Text input error: {e}")

            elif pkt_type == TYPE_MEDIA and len(data) >= 5:
                media_cmd = data[4]
                try:
                    win_input.send_media(media_cmd)
                except Exception as e:
                    self.log("WARN", f"Media key error: {e}")

            elif pkt_type == TYPE_STATE and len(data) >= STATE_STRUCT_V1.size:
                if len(data) >= STATE_STRUCT_V2.size:
                    _, _, _, seq, mode, buttons, lt, rt, lx, ly, rx, ry, dev_id = STATE_STRUCT_V2.unpack_from(data)
                    dev_key = f"id:{dev_id:08x}" if dev_id != 0 else f"ip:{addr[0]}"
                else:
                    _, _, _, seq, mode, buttons, lt, rt, lx, ly, rx, ry = STATE_STRUCT_V1.unpack_from(data)
                    dev_key = f"ip:{addr[0]}"

                sess = self._get_or_create_session(dev_key, addr)
                if not sess:
                    continue

                prev_rx = sess.last_rx_time
                if self._seq_accept(sess, seq, rx_now):
                    sess.last_rx_time = rx_now
                    sess.phone_ui_mode = 1 if mode == 1 else 0
                    sess.total_packets += 1
                    sess.pkt_times.append(rx_now)
                    if prev_rx > 0:
                        dt_ms = int(round((rx_now - prev_rx) * 1000.0))
                        if 0 <= dt_ms <= 200:
                            sess.latency_history.append(dt_ms)
                    self._apply_to_session(sess, buttons, lt, rt, lx, ly, rx, ry)
