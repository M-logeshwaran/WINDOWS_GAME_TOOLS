"""
NexusPad PC — Restyled QPainter Components
Design System: #0B0E17 bg | #161B2B cards | #2A3350 border | #5EE7FF cyan | #7C5CFF violet
Zero backend logic — pure presentation components wired to existing NexusPadEngine state.
"""

import math
import winsound
from PyQt5.QtCore import Qt, QTimer, QRectF, QPointF
from PyQt5.QtGui import (
    QColor, QFont, QLinearGradient, QPainter, QPainterPath,
    QPen, QPixmap, QRadialGradient,
)
from PyQt5.QtWidgets import QWidget

from core import (
    BTN_A_CROSS, BTN_B_CIRCLE, BTN_X_SQUARE, BTN_Y_TRIANGLE,
    BTN_LB_L1, BTN_RB_R1, BTN_BACK_CREATE, BTN_START_OPTIONS,
    BTN_GUIDE_PS, BTN_L3, BTN_R3, BTN_DPAD_UP, BTN_DPAD_DOWN,
    BTN_DPAD_LEFT, BTN_DPAD_RIGHT,
)

BG = "#0B0E17"
CARD = "#161B2B"
BORDER = "#2A3350"
TEXT = "#F2F4FF"
MUTED = "#9AA3C0"
CYAN = "#5EE7FF"
VIOLET = "#7C5CFF"


def play_chime_async(wav_path: str):
    try:
        winsound.PlaySound(wav_path, winsound.SND_FILENAME | winsound.SND_ASYNC)
    except Exception:
        pass


class SplashScreen(QWidget):
    """Restyled startup splash matching the #0B0E17 / cyan-to-violet design system."""

    def __init__(self, logo_path: str, chime_path: str | None, on_finished):
        super().__init__()
        self.on_finished = on_finished
        self.logo = QPixmap(logo_path)
        self.chime_path = chime_path
        self.progress = 0.0

        self.setWindowFlags(Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.SplashScreen)
        self.setAttribute(Qt.WA_TranslucentBackground, True)
        self.resize(520, 320)

        self._timer = QTimer(self)
        self._timer.timeout.connect(self._tick)

    def start(self, play_sound: bool = True):
        screen = self.screen()
        if screen:
            geo = screen.availableGeometry()
            self.move(geo.center().x() - self.width() // 2, geo.center().y() - self.height() // 2)
        self.show()
        if play_sound and self.chime_path:
            play_chime_async(self.chime_path)
        self._timer.start(16)

    def _tick(self):
        self.progress += 16.0 / 2050.0
        if self.progress >= 1.0:
            self.progress = 1.0
            self._timer.stop()
            self.close()
            self.on_finished()
            return
        self.update()

    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w, h = self.width(), self.height()
        t = self.progress

        fade = 1.0 if t < 0.82 else max(0.0, (1.0 - t) / 0.18)
        p.setOpacity(fade)

        rect = QRectF(6, 6, w - 12, h - 12)
        p.setBrush(QColor(BG))
        p.setPen(QPen(QColor(BORDER), 1.4))
        p.drawRoundedRect(rect, 18, 18)

        cx, cy = w * 0.5, h * 0.42

        # Cyan-to-violet atmospheric glow
        rad = 150 + 40 * math.sin(min(t * 1.4, 1.0) * math.pi * 0.5)
        g1 = QRadialGradient(cx - 32, cy, rad)
        g1.setColorAt(0.0, QColor(94, 231, 255, int(44 * min(1.0, t * 2.4))))
        g1.setColorAt(1.0, QColor(0, 0, 0, 0))
        p.setBrush(g1); p.setPen(Qt.NoPen)
        p.drawEllipse(QPointF(cx - 32, cy), rad, rad)

        g2 = QRadialGradient(cx + 32, cy, rad)
        g2.setColorAt(0.0, QColor(124, 92, 255, int(46 * min(1.0, t * 2.4))))
        g2.setColorAt(1.0, QColor(0, 0, 0, 0))
        p.setBrush(g2)
        p.drawEllipse(QPointF(cx + 32, cy), rad, rad)

        rt = max(0.0, (t - 0.06) / 0.72)
        if 0.0 < rt < 1.0:
            rr = 46 + rt * 112
            rg = QLinearGradient(cx - rr, cy, cx + rr, cy)
            c_l = QColor(CYAN); c_l.setAlpha(int((1.0 - rt) * 120))
            c_r = QColor(VIOLET); c_r.setAlpha(int((1.0 - rt) * 120))
            rg.setColorAt(0.0, c_l); rg.setColorAt(1.0, c_r)
            p.setBrush(Qt.NoBrush)
            p.setPen(QPen(rg, 1.6))
            p.drawEllipse(QPointF(cx, cy), rr, rr)

        ease = 1.0 - (1.0 - min(1.0, t * 2.1)) ** 3
        sz = int(84 + 18 * ease)
        if not self.logo.isNull():
            p.save()
            p.setOpacity(fade * ease)
            p.drawPixmap(QRectF(cx - sz * 0.5, cy - sz * 0.5, sz, sz), self.logo, QRectF(self.logo.rect()))
            p.restore()

        ta = int(255 * min(1.0, max(0.0, (t - 0.14) / 0.30)))
        p.setPen(QColor(242, 244, 255, ta))
        p.setFont(QFont("Inter", 22, QFont.Bold))
        p.drawText(QRectF(0, h * 0.62, w, 38), Qt.AlignCenter, "NexusPad")

        p.setPen(QColor(154, 163, 192, ta))
        p.setFont(QFont("Inter", 10))
        p.drawText(QRectF(0, h * 0.74, w, 20), Qt.AlignCenter, "PC Controller Receiver")

        bw, bh = 224, 4
        bx, by = (w - bw) * 0.5, h * 0.855
        p.setBrush(QColor("#232B42")); p.setPen(Qt.NoPen)
        p.drawRoundedRect(QRectF(bx, by, bw, bh), 2, 2)
        bg = QLinearGradient(bx, by, bx + bw, by)
        bg.setColorAt(0.0, QColor(CYAN)); bg.setColorAt(1.0, QColor(VIOLET))
        p.setBrush(bg)
        p.drawRoundedRect(QRectF(bx, by, bw * min(1.0, t * 1.12), bh), 2, 2)


class PerformanceChartWidget(QWidget):
    """Real-time packet interval chart styled with cyan-to-violet design tokens."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.samples: list[int] = [0] * 48
        self.connected = False
        self.accent = QColor(CYAN)
        self.setMinimumHeight(136)

    def set_data(self, samples: list[int], connected: bool, accent_hex: str = CYAN):
        self.samples = list(samples) if samples else [0] * 48
        self.connected = connected
        self.accent = QColor(accent_hex)
        self.update()

    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w, h = self.width(), self.height()

        pad_l, pad_r, pad_t, pad_b = 46.0, 16.0, 16.0, 22.0
        uw = max(10.0, w - pad_l - pad_r)
        uh = max(10.0, h - pad_t - pad_b)

        max_v = max(20.0, float(max(self.samples)) if self.samples else 20.0)
        max_v = math.ceil(max_v / 10.0) * 10.0

        p.setFont(QFont("Inter", 8))
        for step in (0.0, 0.5, 1.0):
            y = pad_t + uh * (1.0 - step)
            p.setPen(QPen(QColor("#232B42"), 1.0))
            p.drawLine(QPointF(pad_l, y), QPointF(w - pad_r, y))
            p.setPen(QColor(MUTED))
            p.drawText(QRectF(0, y - 8, pad_l - 8, 16), Qt.AlignRight | Qt.AlignVCenter, f"{int(max_v * step)}ms")

        if not self.connected or max(self.samples) == 0:
            p.setPen(QColor(MUTED))
            p.setFont(QFont("Inter", 9))
            msg = "Waiting for live controller packets…" if not self.connected else "Connected — press a button or move a stick to stream interval data"
            p.drawText(QRectF(pad_l, pad_t, uw, uh), Qt.AlignCenter, msg)
            return

        path = QPainterPath()
        area = QPainterPath()
        n = max(1, len(self.samples) - 1)
        for i, val in enumerate(self.samples):
            x = pad_l + (i / n) * uw
            y = pad_t + uh - (min(max_v, max(0.0, float(val))) / max_v) * uh
            if i == 0:
                path.moveTo(x, y)
                area.moveTo(x, pad_t + uh)
                area.lineTo(x, y)
            else:
                path.lineTo(x, y)
                area.lineTo(x, y)
        area.lineTo(pad_l + uw, pad_t + uh)
        area.closeSubpath()

        fill = QLinearGradient(0, pad_t, 0, pad_t + uh)
        c1 = QColor(self.accent); c1.setAlpha(48)
        c2 = QColor(VIOLET); c2.setAlpha(0)
        fill.setColorAt(0.0, c1)
        fill.setColorAt(1.0, c2)
        p.setBrush(fill); p.setPen(Qt.NoPen)
        p.drawPath(area)

        line_g = QLinearGradient(pad_l, 0, w - pad_r, 0)
        line_g.setColorAt(0.0, QColor(CYAN))
        line_g.setColorAt(1.0, QColor(VIOLET))
        p.setBrush(Qt.NoBrush)
        p.setPen(QPen(line_g, 2.0))
        p.drawPath(path)

        p.setPen(QColor(MUTED))
        p.setFont(QFont("Inter", 8))
        p.drawText(QRectF(pad_l, h - pad_b + 4, uw, 14), Qt.AlignLeft, "older")
        p.drawText(QRectF(pad_l, h - pad_b + 4, uw, 14), Qt.AlignRight, "now")


class QrPlaceholderWidget(QWidget):
    """Disabled visual placeholder indicating QR pairing is not in the current backend."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(164, 164)

    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        r = QRectF(2, 2, self.width() - 4, self.height() - 4)
        p.setBrush(QColor("#101524"))
        p.setPen(QPen(QColor(BORDER), 1.4, Qt.DashLine))
        p.drawRoundedRect(r, 18, 18)

        # Subtle muted finder squares to read unmistakably as a disabled QR slot
        p.setBrush(Qt.NoBrush)
        p.setPen(QPen(QColor("#364166"), 3))
        for x, y in ((24, 24), (104, 24), (24, 104)):
            p.drawRoundedRect(QRectF(x, y, 36, 36), 6, 6)
        p.setBrush(QColor("#2A3350")); p.setPen(Qt.NoPen)
        for x, y in ((34, 34), (114, 34), (34, 114)):
            p.drawRoundedRect(QRectF(x, y, 16, 16), 3, 3)

        p.setPen(QColor(MUTED))
        p.setFont(QFont("Inter", 8, QFont.Bold))
        p.drawText(QRectF(72, 100, 74, 42), Qt.AlignCenter | Qt.TextWordWrap, "QR\ndisabled")


class XboxControllerTesterWidget(QWidget):
    """Precision Xbox 360 Controller Visual Tester styled with the #0B0E17 / #5EE7FF / #7C5CFF tokens."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.buttons = 0
        self.lt = 0; self.rt = 0
        self.lx = 0; self.ly = 0
        self.rx = 0; self.ry = 0
        self.slot = 1
        self.phone_ui_mode = 0
        self.accent = QColor(CYAN)
        self.setMinimumSize(620, 330)

    def update_from_dict(self, data: dict | None):
        if not data:
            self.buttons = 0
            self.lt = 0; self.rt = 0
            self.lx = 0; self.ly = 0
            self.rx = 0; self.ry = 0
            self.phone_ui_mode = 0
            self.slot = 1
            self.accent = QColor(CYAN)
        else:
            self.buttons = int(data["buttons"])
            self.lt = int(data["lt"]); self.rt = int(data["rt"])
            self.lx = int(data["lx"]); self.ly = int(data["ly"])
            self.rx = int(data["rx"]); self.ry = int(data["ry"])
            self.slot = int(data["slot"])
            self.phone_ui_mode = int(data["phone_ui_mode"])
            self.accent = QColor(data["color"])
        self.update()

    def _draw_pill(self, p: QPainter, rect: QRectF, label: str, active: bool):
        p.setBrush(self.accent if active else QColor("#1D243A"))
        p.setPen(QPen(self.accent if active else QColor(BORDER), 1.4))
        p.drawRoundedRect(rect, 10, 10)
        p.setPen(QColor(BG) if active else QColor(TEXT))
        p.setFont(QFont("Inter", 8, QFont.Bold))
        p.drawText(rect, Qt.AlignCenter, label)

    def _draw_face(self, p: QPainter, cx: float, cy: float, r: float, label: str, active: bool, color: QColor):
        if active:
            g = QRadialGradient(cx, cy, r * 1.65)
            gc = QColor(color); gc.setAlpha(105)
            g.setColorAt(0.0, gc); g.setColorAt(1.0, QColor(0, 0, 0, 0))
            p.setBrush(g); p.setPen(Qt.NoPen)
            p.drawEllipse(QPointF(cx, cy), r * 1.65, r * 1.65)

        p.setBrush(color if active else QColor("#1B2236"))
        p.setPen(QPen(color if active else QColor(color.red(), color.green(), color.blue(), 150), 1.8))
        p.drawEllipse(QPointF(cx, cy), r, r)
        p.setPen(QColor(BG) if active else color)
        fsize = max(7, int(r * (0.37 if len(label) >= 3 else 0.58)))
        p.setFont(QFont("Inter", fsize, QFont.Bold))
        p.drawText(QRectF(cx - r, cy - r, r * 2, r * 2), Qt.AlignCenter, label)

    def _draw_stick(self, p: QPainter, cx: float, cy: float, r: float, sx: int, sy: int, clicked: bool, name: str, readout_above: bool):
        moving = abs(sx) > 1500 or abs(sy) > 1500
        p.setBrush(QColor("#0F1424"))
        p.setPen(QPen(self.accent if clicked or moving else QColor(BORDER), 1.6))
        p.drawEllipse(QPointF(cx, cy), r, r)

        p.setPen(QPen(QColor("#232C47"), 1.0))
        p.drawLine(QPointF(cx - r * 0.72, cy), QPointF(cx + r * 0.72, cy))
        p.drawLine(QPointF(cx, cy - r * 0.72), QPointF(cx, cy + r * 0.72))

        nx = sx / 32767.0
        ny = sy / 32767.0
        kx = cx + nx * (r * 0.55)
        ky = cy - ny * (r * 0.55)
        kr = r * 0.42
        p.setBrush(self.accent if clicked else QColor("#252E4A"))
        p.setPen(QPen(self.accent if clicked or moving else QColor("#4A5880"), 1.6))
        p.drawEllipse(QPointF(kx, ky), kr, kr)

        p.setPen(QColor(BG) if clicked else QColor(TEXT))
        p.setFont(QFont("Inter", 8, QFont.Bold))
        p.drawText(QRectF(kx - kr, ky - kr, kr * 2, kr * 2), Qt.AlignCenter, name)

        ry_pos = cy - r - 18 if readout_above else cy + r + 5
        p.setPen(QColor(MUTED))
        p.setFont(QFont("Consolas", 8))
        p.drawText(QRectF(cx - r - 20, ry_pos, r * 2 + 40, 15), Qt.AlignCenter, f"X {nx:+.2f}   Y {ny:+.2f}")

    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w, h = self.width(), self.height()
        scale = min(w / 680.0, h / 356.0)
        ox = (w - 680.0 * scale) * 0.5
        oy = (h - 356.0 * scale) * 0.5

        p.translate(ox, oy)
        p.scale(scale, scale)

        for val, lbl, x in ((self.lt, "LT", 86), (self.rt, "RT", 488)):
            tr = QRectF(x, 16, 106, 26)
            p.setBrush(QColor("#0F1424"))
            p.setPen(QPen(QColor(BORDER), 1.3))
            p.drawRoundedRect(tr, 10, 10)
            frac = max(0.0, min(1.0, val / 255.0))
            if frac > 0.01:
                p.setBrush(self.accent); p.setPen(Qt.NoPen)
                p.drawRoundedRect(QRectF(x + 2, 18, 102 * frac, 22), 8, 8)
            p.setPen(QColor(BG) if frac > 0.72 else QColor(TEXT))
            p.setFont(QFont("Inter", 8, QFont.Bold))
            p.drawText(tr, Qt.AlignCenter, f"{lbl}  {int(frac * 100)}%")

        self._draw_pill(p, QRectF(94, 49, 90, 24), "LB", bool(self.buttons & BTN_LB_L1))
        self._draw_pill(p, QRectF(496, 49, 90, 24), "RB", bool(self.buttons & BTN_RB_R1))

        body = QPainterPath()
        body.moveTo(220, 84)
        body.cubicTo(295, 76, 385, 76, 460, 84)
        body.cubicTo(548, 94, 592, 162, 600, 250)
        body.cubicTo(604, 306, 558, 336, 512, 304)
        body.cubicTo(480, 280, 458, 246, 422, 242)
        body.cubicTo(372, 236, 308, 236, 258, 242)
        body.cubicTo(222, 246, 200, 280, 168, 304)
        body.cubicTo(122, 336, 76, 306, 80, 250)
        body.cubicTo(88, 162, 132, 94, 220, 84)

        bg = QLinearGradient(80, 80, 600, 320)
        bg.setColorAt(0.0, QColor("#182035"))
        bg.setColorAt(1.0, QColor("#111626"))
        p.setBrush(bg)
        p.setPen(QPen(QColor(BORDER), 1.8))
        p.drawPath(body)

        self._draw_face(p, 340, 128, 23, "XBOX", bool(self.buttons & BTN_GUIDE_PS), QColor(CYAN))
        self._draw_pill(p, QRectF(264, 158, 56, 24), "VIEW", bool(self.buttons & BTN_BACK_CREATE))
        self._draw_pill(p, QRectF(360, 158, 56, 24), "MENU", bool(self.buttons & BTN_START_OPTIONS))

        self._draw_stick(p, 182, 174, 41, self.lx, self.ly, bool(self.buttons & BTN_L3), "LS", readout_above=True)

        dx, dy = 262, 226
        self._draw_pill(p, QRectF(dx - 13, dy - 36, 26, 22), "▲", bool(self.buttons & BTN_DPAD_UP))
        self._draw_pill(p, QRectF(dx - 13, dy + 14, 26, 22), "▼", bool(self.buttons & BTN_DPAD_DOWN))
        self._draw_pill(p, QRectF(dx - 38, dy - 11, 26, 22), "◀", bool(self.buttons & BTN_DPAD_LEFT))
        self._draw_pill(p, QRectF(dx + 12, dy - 11, 26, 22), "▶", bool(self.buttons & BTN_DPAD_RIGHT))

        self._draw_stick(p, 418, 226, 41, self.rx, self.ry, bool(self.buttons & BTN_R3), "RS", readout_above=False)

        fx, fy = 496, 166
        self._draw_face(p, fx, fy - 34, 17, "Y", bool(self.buttons & BTN_Y_TRIANGLE), QColor("#F5C451"))
        self._draw_face(p, fx - 34, fy, 17, "X", bool(self.buttons & BTN_X_SQUARE), QColor(CYAN))
        self._draw_face(p, fx + 34, fy, 17, "B", bool(self.buttons & BTN_B_CIRCLE), QColor("#FF6B81"))
        self._draw_face(p, fx, fy + 34, 17, "A", bool(self.buttons & BTN_A_CROSS), QColor("#34D399"))

        skin_txt = "PS5 UI" if self.phone_ui_mode == 1 else "Xbox UI"
        p.setPen(QColor(MUTED))
        p.setFont(QFont("Inter", 9))
        p.drawText(QRectF(0, 330, 680, 20), Qt.AlignCenter, f"Inspecting P{self.slot}  ·  Phone Skin: {skin_txt}  →  PC Output: Xbox 360 (XInput)")
