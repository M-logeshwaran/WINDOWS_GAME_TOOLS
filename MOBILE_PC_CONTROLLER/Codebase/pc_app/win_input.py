"""
NexusPad PC — Native Windows Input Injector (Zero external dependencies)
========================================================================
Uses Win32 user32.SendInput via ctypes for ultra-low-latency:
  - Mouse move / left / right / middle click / drag / scroll
  - Keyboard virtual key + Ctrl/Alt/Shift/Win modifiers + Unicode text typing
  - Media keys (Play/Pause, Prev, Next, Vol Up, Vol Down, Mute)
"""

import ctypes
from ctypes import wintypes

user32 = ctypes.WinDLL("user32", use_last_error=True)

INPUT_MOUSE = 0
INPUT_KEYBOARD = 1

MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_MIDDLEDOWN = 0x0020
MOUSEEVENTF_MIDDLEUP = 0x0040
MOUSEEVENTF_WHEEL = 0x0800

KEYEVENTF_EXTENDEDKEY = 0x0001
KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_UNICODE = 0x0004

VK_CONTROL = 0x11
VK_MENU = 0x12      # Alt
VK_SHIFT = 0x10
VK_LWIN = 0x5B

MEDIA_VK_MAP = {
    0: 0xB3,  # VK_MEDIA_PLAY_PAUSE
    1: 0xB1,  # VK_MEDIA_PREV_TRACK
    2: 0xB0,  # VK_MEDIA_NEXT_TRACK
    3: 0xAF,  # VK_VOLUME_UP
    4: 0xAE,  # VK_VOLUME_DOWN
    5: 0xAD,  # VK_VOLUME_MUTE
}

EXTENDED_VKS = {0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B, 0x5C, 0xAF, 0xAE, 0xAD, 0xB0, 0xB1, 0xB3}

ULONG_PTR = ctypes.c_size_t


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [("mi", MOUSEINPUT), ("ki", KEYBDINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _INPUT_UNION)]


def _send(inputs: list[INPUT]):
    if not inputs:
        return
    arr = (INPUT * len(inputs))(*inputs)
    user32.SendInput(len(inputs), ctypes.byref(arr), ctypes.sizeof(INPUT))


def _mouse_event(flags: int, dx: int = 0, dy: int = 0, data: int = 0) -> INPUT:
    inp = INPUT(type=INPUT_MOUSE)
    inp.u.mi = MOUSEINPUT(dx=dx, dy=dy, mouseData=data & 0xFFFFFFFF, dwFlags=flags, time=0, dwExtraInfo=0)
    return inp


def _key_event(vk: int, scan: int = 0, flags: int = 0) -> INPUT:
    if vk in EXTENDED_VKS:
        flags |= KEYEVENTF_EXTENDEDKEY
    inp = INPUT(type=INPUT_KEYBOARD)
    inp.u.ki = KEYBDINPUT(wVk=vk, wScan=scan, dwFlags=flags, time=0, dwExtraInfo=0)
    return inp


def mouse_move(dx: int, dy: int, sensitivity: float = 1.0):
    sx = int(round(dx * sensitivity))
    sy = int(round(dy * sensitivity))
    if sx == 0 and sy == 0:
        return
    _send([_mouse_event(MOUSEEVENTF_MOVE, dx=sx, dy=sy)])


def mouse_action(action: int, dx: int = 0, dy: int = 0, sensitivity: float = 1.0):
    if action == 0:
        mouse_move(dx, dy, sensitivity)
    elif action == 1:
        _send([_mouse_event(MOUSEEVENTF_LEFTDOWN), _mouse_event(MOUSEEVENTF_LEFTUP)])
    elif action == 2:
        _send([_mouse_event(MOUSEEVENTF_RIGHTDOWN), _mouse_event(MOUSEEVENTF_RIGHTUP)])
    elif action == 3:
        _send([_mouse_event(MOUSEEVENTF_MIDDLEDOWN), _mouse_event(MOUSEEVENTF_MIDDLEUP)])
    elif action == 4:
        # Wheel scroll (positive = scroll up, negative = scroll down)
        delta = int(round(dy * 12))
        if delta != 0:
            _send([_mouse_event(MOUSEEVENTF_WHEEL, data=delta)])
    elif action == 5:
        _send([_mouse_event(MOUSEEVENTF_LEFTDOWN)])
    elif action == 6:
        _send([_mouse_event(MOUSEEVENTF_LEFTUP)])


def send_vk_combo(vk: int, mod_flags: int = 0):
    """Sends modifier flags (bit0=Ctrl, bit1=Alt, bit2=Shift, bit3=Win) + virtual key tap."""
    seq: list[INPUT] = []
    mods = []
    if mod_flags & 1:
        mods.append(VK_CONTROL)
    if mod_flags & 2:
        mods.append(VK_MENU)
    if mod_flags & 4:
        mods.append(VK_SHIFT)
    if mod_flags & 8:
        mods.append(VK_LWIN)

    for m in mods:
        seq.append(_key_event(m))
    if vk != 0:
        seq.append(_key_event(vk))
        seq.append(_key_event(vk, flags=KEYEVENTF_KEYUP))
    for m in reversed(mods):
        seq.append(_key_event(m, flags=KEYEVENTF_KEYUP))
    _send(seq)


def send_unicode_text(text: str):
    if not text:
        return
    seq: list[INPUT] = []
    for ch in text[:256]:
        if ch == "\n":
            seq.append(_key_event(0x0D))
            seq.append(_key_event(0x0D, flags=KEYEVENTF_KEYUP))
            continue
        code = ord(ch)
        if code <= 0xFFFF:
            seq.append(_key_event(0, scan=code, flags=KEYEVENTF_UNICODE))
            seq.append(_key_event(0, scan=code, flags=KEYEVENTF_UNICODE | KEYEVENTF_KEYUP))
    _send(seq)


def send_media(cmd: int):
    vk = MEDIA_VK_MAP.get(cmd)
    if vk is None:
        return
    _send([_key_event(vk), _key_event(vk, flags=KEYEVENTF_KEYUP)])
