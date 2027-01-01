"""
NexusPad — Windows Wi-Fi UDP -> ViGEmBus Virtual Controller Receiver
=====================================================================
Optional lightweight companion script for NexusPad Android app.
Turns ultra-low-latency 21-byte binary UDP packets over Wi-Fi into a true native:
  - Xbox 360 Controller (VX360Gamepad)
  - PlayStation DualShock 4 Controller (VDS4Gamepad)
Hot-swaps seamlessly whenever the phone flips between XBOX <-> PS5 modes,
responds to LAN auto-discovery broadcasts, tracks RTT latency, and forwards
dual-motor rumble feedback straight back to your phone.

Wire Protocol (little-endian, magic "NP" = 0x4E 0x50, version = 1):
  0x01 State Report   : <2sBBHBIBBhhhh (21 bytes)
  0x02 Discovery Ping : <2sBB          (4 bytes)
  0x03 Discovery Pong : <2sBB + utf8 hostname
  0x04 Mode Switch    : <2sBBB         (5 bytes, 0=Xbox 360, 1=DualShock 4)
  0x05 Rumble Feedback: <2sBBBB        (6 bytes, large u8, small u8)
  0x06 Heartbeat      : <2sBBq         (12 bytes, echoed verbatim for RTT ms)
"""

import argparse
import platform
import socket
import struct
import sys
import time

try:
    import vgamepad as vg
except ImportError:
    print("[ERROR] vgamepad is not installed. Run: pip install vgamepad")
    sys.exit(1)

MAGIC = b"NP"
VERSION = 1

TYPE_STATE = 0x01
TYPE_DISCOVER_PING = 0x02
TYPE_DISCOVER_PONG = 0x03
TYPE_MODE_SWITCH = 0x04
TYPE_RUMBLE = 0x05
TYPE_HEARTBEAT = 0x06

STATE_STRUCT = struct.Struct("<2sBBHBIBBhhhh")  # 21 bytes

# Unified button bit positions (must match GameButtons.kt)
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

XBOX_MAP = [
    (BTN_A_CROSS, vg.XUSB_BUTTON.XUSB_GAMEPAD_A),
    (BTN_B_CIRCLE, vg.XUSB_BUTTON.XUSB_GAMEPAD_B),
    (BTN_X_SQUARE, vg.XUSB_BUTTON.XUSB_GAMEPAD_X),
    (BTN_Y_TRIANGLE, vg.XUSB_BUTTON.XUSB_GAMEPAD_Y),
    (BTN_LB_L1, vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER),
    (BTN_RB_R1, vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER),
    (BTN_BACK_CREATE, vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK),
    (BTN_START_OPTIONS, vg.XUSB_BUTTON.XUSB_GAMEPAD_START),
    (BTN_GUIDE_PS, vg.XUSB_BUTTON.XUSB_GAMEPAD_GUIDE),
    (BTN_L3, vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_THUMB),
    (BTN_R3, vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_THUMB),
    (BTN_DPAD_UP, vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_UP),
    (BTN_DPAD_DOWN, vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_DOWN),
    (BTN_DPAD_LEFT, vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_LEFT),
    (BTN_DPAD_RIGHT, vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_RIGHT),
]

DS4_MAP = [
    (BTN_A_CROSS, vg.DS4_BUTTONS.DS4_BUTTON_CROSS),
    (BTN_B_CIRCLE, vg.DS4_BUTTONS.DS4_BUTTON_CIRCLE),
    (BTN_X_SQUARE, vg.DS4_BUTTONS.DS4_BUTTON_SQUARE),
    (BTN_Y_TRIANGLE, vg.DS4_BUTTONS.DS4_BUTTON_TRIANGLE),
    (BTN_LB_L1, vg.DS4_BUTTONS.DS4_BUTTON_SHOULDER_LEFT),
    (BTN_RB_R1, vg.DS4_BUTTONS.DS4_BUTTON_SHOULDER_RIGHT),
    (BTN_LT_L2_CLICK, vg.DS4_BUTTONS.DS4_BUTTON_TRIGGER_LEFT),
    (BTN_RT_R2_CLICK, vg.DS4_BUTTONS.DS4_BUTTON_TRIGGER_RIGHT),
    (BTN_BACK_CREATE, vg.DS4_BUTTONS.DS4_BUTTON_SHARE),
    (BTN_START_OPTIONS, vg.DS4_BUTTONS.DS4_BUTTON_OPTIONS),
    (BTN_L3, vg.DS4_BUTTONS.DS4_BUTTON_THUMB_LEFT),
    (BTN_R3, vg.DS4_BUTTONS.DS4_BUTTON_THUMB_RIGHT),
]


def get_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def int16_to_ds4_u8(val: int, invert: bool = False) -> int:
    """Converts int16 (-32767..32767) to DualShock 4 unsigned byte (0..255, 128=neutral)."""
    v = -val if invert else val
    return max(0, min(255, int(round((v / 32767.0) * 127.0 + 128.0))))


def dpad_to_ds4(buttons: int):
    up = bool(buttons & BTN_DPAD_UP)
    down = bool(buttons & BTN_DPAD_DOWN)
    left = bool(buttons & BTN_DPAD_LEFT)
    right = bool(buttons & BTN_DPAD_RIGHT)
    if up and right:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_NORTHEAST
    if down and right:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_SOUTHEAST
    if down and left:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_SOUTHWEST
    if up and left:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_NORTHWEST
    if up:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_NORTH
    if right:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_EAST
    if down:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_SOUTH
    if left:
        return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_WEST
    return vg.DS4_DPAD_DIRECTIONS.DS4_BUTTON_DPAD_NONE


class NexusPadServer:
    def __init__(self, port: int = 42420, initial_mode: int = 0):
        self.port = port
        self.mode = initial_mode  # 0 = Xbox 360, 1 = DualShock 4
        self.pad = None
        self.client_addr = None
        self.last_seq = -1
        self.pc_name = platform.node() or "Windows PC"

        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        self.sock.bind(("0.0.0.0", self.port))
        self.sock.settimeout(1.0)

        self._create_pad(self.mode)

    def _on_rumble(self, client, target, large_motor, small_motor, led_number, user_data):
        if self.client_addr is None:
            return
        try:
            pkt = struct.pack(
                "<2sBBBB",
                MAGIC,
                VERSION,
                TYPE_RUMBLE,
                int(large_motor) & 0xFF,
                int(small_motor) & 0xFF,
            )
            self.sock.sendto(pkt, self.client_addr)
        except Exception:
            pass

    def _create_pad(self, mode: int):
        if self.pad is not None:
            try:
                self.pad.reset()
                self.pad.update()
            except Exception:
                pass
            del self.pad
            self.pad = None
            time.sleep(0.08)

        self.mode = 1 if mode == 1 else 0
        if self.mode == 0:
            self.pad = vg.VX360Gamepad()
            name = "Xbox 360 (XInput)"
        else:
            self.pad = vg.VDS4Gamepad()
            name = "DualShock 4 (PlayStation)"

        try:
            self.pad.register_notification(callback_function=self._on_rumble)
        except Exception:
            pass

        self.last_seq = -1
        print(f"[PAD] Active virtual controller: {name}")

    def _seq_newer(self, seq: int) -> bool:
        if self.last_seq < 0:
            return True
        diff = (seq - self.last_seq) & 0xFFFF
        return 0 < diff < 32768

    def _apply_state(self, buttons: int, lt: int, rt: int, lx: int, ly: int, rx: int, ry: int):
        if self.mode == 0:
            pad = self.pad
            for bit, xusb in XBOX_MAP:
                if buttons & bit:
                    pad.press_button(button=xusb)
                else:
                    pad.release_button(button=xusb)
            pad.left_trigger(value=lt)
            pad.right_trigger(value=rt)
            # Protocol: +Y = UP; XInput expects +Y = UP
            pad.left_joystick(x_value=lx, y_value=ly)
            pad.right_joystick(x_value=rx, y_value=ry)
            pad.update()
        else:
            pad = self.pad
            for bit, ds4_btn in DS4_MAP:
                if buttons & bit:
                    pad.press_button(button=ds4_btn)
                else:
                    pad.release_button(button=ds4_btn)
            if buttons & BTN_GUIDE_PS:
                pad.press_special_button(special_button=vg.DS4_SPECIAL_BUTTONS.DS4_SPECIAL_BUTTON_PS)
            else:
                pad.release_special_button(special_button=vg.DS4_SPECIAL_BUTTONS.DS4_SPECIAL_BUTTON_PS)
            if buttons & BTN_SHARE_TOUCHPAD:
                pad.press_special_button(special_button=vg.DS4_SPECIAL_BUTTONS.DS4_SPECIAL_BUTTON_TOUCHPAD)
            else:
                pad.release_special_button(special_button=vg.DS4_SPECIAL_BUTTONS.DS4_SPECIAL_BUTTON_TOUCHPAD)
            pad.directional_pad(direction=dpad_to_ds4(buttons))
            pad.left_trigger(value=lt)
            pad.right_trigger(value=rt)
            # Protocol: +Y = UP; DS4 expects 0..255 (128=center) with +Y = DOWN
            pad.left_joystick(x_value=int16_to_ds4_u8(lx), y_value=int16_to_ds4_u8(ly, invert=True))
            pad.right_joystick(x_value=int16_to_ds4_u8(rx), y_value=int16_to_ds4_u8(ry, invert=True))
            pad.update()

    def run(self):
        ip = get_local_ip()
        print("=" * 56)
        print("  NexusPad Wi-Fi Receiver (ViGEmBus)")
        print(f"  PC Name : {self.pc_name}")
        print(f"  LAN IP  : {ip}")
        print(f"  UDP Port: {self.port}")
        print("  Waiting for phone connection (or tap 'Scan LAN')...")
        print("=" * 56)

        try:
            while True:
                try:
                    data, addr = self.sock.recvfrom(512)
                except socket.timeout:
                    continue
                if len(data) < 4 or data[:2] != MAGIC:
                    continue

                pkt_type = data[3]
                if pkt_type == TYPE_DISCOVER_PING:
                    pong = MAGIC + bytes([VERSION, TYPE_DISCOVER_PONG]) + self.pc_name.encode("utf-8")[:64]
                    self.sock.sendto(pong, addr)
                    print(f"[LAN] Discovery ping from {addr[0]} — replied")
                elif pkt_type == TYPE_HEARTBEAT:
                    self.client_addr = addr
                    self.sock.sendto(data, addr)
                elif pkt_type == TYPE_MODE_SWITCH and len(data) >= 5:
                    new_mode = data[4]
                    if new_mode != self.mode:
                        self._create_pad(new_mode)
                elif pkt_type == TYPE_STATE and len(data) >= STATE_STRUCT.size:
                    _, _, _, seq, mode, buttons, lt, rt, lx, ly, rx, ry = STATE_STRUCT.unpack_from(data)
                    if self.client_addr != addr:
                        self.client_addr = addr
                        print(f"[LINK] Connected phone: {addr[0]}:{addr[1]}")
                    if mode != self.mode:
                        self._create_pad(mode)
                    if self._seq_newer(seq):
                        self.last_seq = seq
                        self._apply_state(buttons, lt, rt, lx, ly, rx, ry)
        except KeyboardInterrupt:
            print("\n[EXIT] Stopping NexusPad receiver...")
        finally:
            if self.pad is not None:
                try:
                    self.pad.reset()
                    self.pad.update()
                except Exception:
                    pass
            self.sock.close()


def main():
    parser = argparse.ArgumentParser(description="NexusPad Wi-Fi UDP to ViGEmBus receiver")
    parser.add_argument("--port", type=int, default=42420, help="UDP listen port (default: 42420)")
    parser.add_argument("--mode", choices=["xbox", "ps4"], default="xbox", help="Initial virtual controller type")
    args = parser.parse_args()
    server = NexusPadServer(port=args.port, initial_mode=0 if args.mode == "xbox" else 1)
    server.run()


if __name__ == "__main__":
    main()
