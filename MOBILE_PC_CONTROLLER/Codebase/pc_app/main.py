"""
NexusPad PC — Redesigned Desktop Companion UI
=============================================
UI-only redesign preserving 100% of existing core.py backend, networking,
UDP protocol, ViGEmBus XInput mapping, P1–P4 slots, and settings persistence.

Design System:
  - Background #0B0E17 | Cards #161B2B | Border #2A3350
  - Text #F2F4FF | Muted #9AA3C0 | Cyan #5EE7FF | Violet #7C5CFF
  - Radii: buttons 14px, cards 18px, touch surfaces 28px
  - Font: Inter (with clean Segoe UI fallback), min window 900x600
"""

from datetime import datetime
import subprocess
import sys

from PyQt5.QtCore import Qt, QTimer, pyqtSignal, QObject
from PyQt5.QtGui import QIcon, QPixmap
from PyQt5.QtWidgets import (
    QApplication, QCheckBox, QComboBox, QFrame, QGridLayout, QHBoxLayout,
    QHeaderView, QLabel, QMainWindow, QMenu, QAction, QMessageBox,
    QPlainTextEdit, QPushButton, QScrollArea, QSlider, QSpinBox,
    QStackedWidget, QSystemTrayIcon, QTableWidget, QTableWidgetItem,
    QVBoxLayout, QWidget,
)

from core import (
    BUTTON_DEFS, DEFAULT_BUTTON_MAP, MAX_PLAYERS, NexusPadEngine,
    PLAYER_COLORS, TARGET_NAMES, get_local_ip, is_autostart_enabled,
    load_settings, resource_path, save_settings, set_autostart,
)
from widgets import (
    PerformanceChartWidget, QrPlaceholderWidget, SplashScreen,
    XboxControllerTesterWidget,
)

DESIGN_QSS = """
QWidget {
    background-color: #0B0E17;
    color: #F2F4FF;
    font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
    font-size: 15px;
}
QMainWindow {
    background-color: #0B0E17;
}
QScrollArea {
    border: none;
    background-color: transparent;
}
QFrame#Sidebar {
    background-color: #101422;
    border-right: 1px solid #2A3350;
}
QFrame#Card {
    background-color: #161B2B;
    border: 1px solid #2A3350;
    border-radius: 18px;
}
QFrame#SlotCard {
    background-color: #161B2B;
    border: 1px solid #2A3350;
    border-radius: 18px;
}
QFrame#BannerOk {
    background-color: #13222E;
    border: 1px solid #2E526B;
    border-radius: 14px;
}
QFrame#BannerWarn {
    background-color: #2A1922;
    border: 1px solid #6E344B;
    border-radius: 14px;
}
QFrame#DisabledCard {
    background-color: #121726;
    border: 1px dashed #2A3350;
    border-radius: 18px;
}
QPushButton#NavBtn {
    background-color: transparent;
    border: none;
    border-radius: 14px;
    padding: 0 16px;
    min-height: 44px;
    text-align: left;
    color: #9AA3C0;
    font-weight: 600;
    font-size: 14px;
}
QPushButton#NavBtn:hover {
    background-color: #1A2136;
    color: #F2F4FF;
}
QPushButton#NavBtn[active="true"] {
    background-color: #1C2640;
    color: #5EE7FF;
    border-left: 3px solid #5EE7FF;
}
QPushButton {
    background-color: #1D243A;
    border: 1px solid #2A3350;
    border-radius: 14px;
    padding: 8px 16px;
    min-height: 44px;
    color: #F2F4FF;
    font-weight: 600;
    font-size: 14px;
}
QPushButton:hover {
    background-color: #252E4A;
    border-color: #465480;
}
QPushButton:pressed {
    background-color: #161B2B;
}
QPushButton:disabled {
    background-color: #131827;
    border-color: #232B42;
    color: #5E6887;
}
QPushButton#CyanBtn {
    background-color: #5EE7FF;
    border: 1px solid #5EE7FF;
    color: #0B0E17;
    font-weight: 700;
}
QPushButton#CyanBtn:hover {
    background-color: #8AF0FF;
    border-color: #8AF0FF;
}
QPushButton#VioletBtn {
    background-color: #7C5CFF;
    border: 1px solid #7C5CFF;
    color: #F2F4FF;
    font-weight: 700;
}
QPushButton#VioletBtn:hover {
    background-color: #9277FF;
    border-color: #9277FF;
}
QPushButton#DangerOutline {
    background-color: transparent;
    border: 1px solid #4A2B3D;
    color: #FF8AA0;
    min-height: 36px;
    border-radius: 12px;
    font-size: 13px;
}
QPushButton#DangerOutline:hover {
    background-color: #2A1922;
}
QPushButton#PlayerPill {
    background-color: #161B2B;
    border: 1px solid #2A3350;
    border-radius: 14px;
    padding: 0 16px;
    min-height: 44px;
    color: #9AA3C0;
    font-weight: 700;
    font-size: 13px;
}
QPushButton#PlayerPill[active="true"] {
    background-color: #1E2845;
    border-color: #5EE7FF;
    color: #F2F4FF;
}
QTableWidget {
    background-color: #111625;
    gridline-color: #232B42;
    border: 1px solid #2A3350;
    border-radius: 18px;
    font-size: 14px;
}
QHeaderView::section {
    background-color: #161B2B;
    border: none;
    padding: 10px 12px;
    color: #9AA3C0;
    font-weight: 700;
    font-size: 13px;
}
QComboBox, QSpinBox {
    background-color: #111625;
    border: 1px solid #2A3350;
    border-radius: 12px;
    padding: 6px 12px;
    min-height: 32px;
    color: #F2F4FF;
    font-size: 14px;
}
QComboBox QAbstractItemView {
    background-color: #161B2B;
    border: 1px solid #2A3350;
    selection-background-color: #243054;
}
QPlainTextEdit {
    background-color: #0E1220;
    border: 1px solid #2A3350;
    border-radius: 18px;
    font-family: 'Consolas', monospace;
    font-size: 13px;
    color: #D5DCF0;
    padding: 12px;
}
QSlider::groove:horizontal {
    height: 6px;
    background: #232B42;
    border-radius: 3px;
}
QSlider::sub-page:horizontal {
    background: qlineargradient(x1:0,y1:0,x2:1,y2:0,stop:0 #5EE7FF,stop:1 #7C5CFF);
    border-radius: 3px;
}
QSlider::handle:horizontal {
    width: 16px;
    margin: -5px 0;
    border-radius: 8px;
    background: #F2F4FF;
    border: 2px solid #5EE7FF;
}
QSlider::groove:horizontal:disabled {
    background: #1B2133;
}
QSlider::sub-page:horizontal:disabled {
    background: #2A3350;
}
QCheckBox {
    spacing: 10px;
    font-size: 14px;
    color: #F2F4FF;
    min-height: 32px;
    background: transparent;
}
QCheckBox:disabled {
    color: #6B7596;
}
QScrollBar:vertical {
    background: #0B0E17;
    width: 8px;
    border-radius: 4px;
}
QScrollBar::handle:vertical {
    background: #2A3350;
    border-radius: 4px;
    min-height: 24px;
}
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {
    height: 0;
}
QLabel {
    background: transparent;
}
QLabel#PageHeading {
    font-size: 28px;
    font-weight: 700;
    color: #F2F4FF;
}
QLabel#Caption {
    font-size: 13px;
    color: #9AA3C0;
}
QLabel#SectionTag {
    font-size: 12px;
    font-weight: 700;
    color: #9AA3C0;
    letter-spacing: 0.8px;
}
"""


class LogBridge(QObject):
    entry = pyqtSignal(str, str)


def make_card(name: str = "Card") -> QFrame:
    f = QFrame()
    f.setObjectName(name)
    return f


def make_metric(label: str, initial: str = "—", color: str = "#F2F4FF") -> tuple[QFrame, QLabel]:
    card = make_card()
    lay = QVBoxLayout(card)
    lay.setContentsMargins(16, 16, 16, 16)
    lay.setSpacing(4)
    lbl = QLabel(label.upper())
    lbl.setObjectName("SectionTag")
    val = QLabel(initial)
    val.setStyleSheet(f"color: {color}; font-size: 22px; font-weight: 700;")
    lay.addWidget(lbl)
    lay.addWidget(val)
    return card, val


def wrap_scroll(inner: QWidget) -> QScrollArea:
    sa = QScrollArea()
    sa.setWidgetResizable(True)
    sa.setWidget(inner)
    return sa


class NexusPadMainWindow(QMainWindow):
    def __init__(self, start_minimized: bool = False):
        super().__init__()
        self.setWindowTitle("NexusPad — PC Controller Receiver")
        self.resize(1180, 760)
        self.setMinimumSize(900, 600)

        self.logo_path = str(resource_path("assets/nexuspad.png"))
        self.ico_path = str(resource_path("assets/nexuspad.ico"))
        self.chime_path = str(resource_path("assets/startup_chime.wav"))
        self.app_icon = QIcon(self.ico_path) if resource_path("assets/nexuspad.ico").exists() else QIcon(self.logo_path)
        self.setWindowIcon(self.app_icon)

        self.settings = load_settings()
        self.settings["start_with_windows"] = is_autostart_enabled()
        self._force_quit = False
        self._selected_slot = 1

        self.log_bridge = LogBridge()
        self.log_bridge.entry.connect(self._append_log)

        self._build_ui()
        self._setup_tray()
        self.setStyleSheet(DESIGN_QSS)

        self.engine = NexusPadEngine(self.settings, log_cb=lambda lvl, msg: self.log_bridge.entry.emit(lvl, msg))
        self.engine.start()

        self._timer = QTimer(self)
        self._timer.timeout.connect(self._refresh_ui)
        self._timer.start(33)

        self._switch_page(0)
        self._refresh_ui()

    def _build_ui(self):
        central = QWidget()
        shell = QHBoxLayout(central)
        shell.setContentsMargins(0, 0, 0, 0)
        shell.setSpacing(0)

        # ---- Left Sidebar ----
        sidebar = QFrame()
        sidebar.setObjectName("Sidebar")
        sidebar.setFixedWidth(228)
        sb = QVBoxLayout(sidebar)
        sb.setContentsMargins(16, 24, 16, 16)
        sb.setSpacing(8)

        brand = QHBoxLayout(); brand.setSpacing(12)
        logo = QLabel()
        pix = QPixmap(self.logo_path)
        if not pix.isNull():
            logo.setPixmap(pix.scaled(36, 36, Qt.KeepAspectRatio, Qt.SmoothTransformation))
        brand.addWidget(logo)
        btxt = QVBoxLayout(); btxt.setSpacing(2)
        t1 = QLabel("NexusPad")
        t1.setStyleSheet("font-size: 16px; font-weight: 700; color: #F2F4FF;")
        t2 = QLabel("Desktop Companion")
        t2.setObjectName("Caption")
        btxt.addWidget(t1); btxt.addWidget(t2)
        brand.addLayout(btxt); brand.addStretch()
        sb.addLayout(brand)
        sb.addSpacing(16)

        self.nav_btns: list[QPushButton] = []
        nav_items = [
            "Dashboard",
            "Pairing",
            "Visual Tester",
            "Button Mapping",
            "Settings",
            "Activity",
        ]
        for idx, title in enumerate(nav_items):
            btn = QPushButton(title)
            btn.setObjectName("NavBtn")
            btn.setCursor(Qt.PointingHandCursor)
            btn.clicked.connect(lambda _, i=idx: self._switch_page(i))
            sb.addWidget(btn)
            self.nav_btns.append(btn)

        sb.addStretch()

        footer = make_card()
        fl = QVBoxLayout(footer)
        fl.setContentsMargins(14, 12, 14, 12)
        fl.setSpacing(4)
        self.sb_status_lbl = QLabel("● Starting")
        self.sb_status_lbl.setStyleSheet("color: #9AA3C0; font-size: 13px; font-weight: 700;")
        self.sb_vigem_lbl = QLabel("XInput: Checking…")
        self.sb_vigem_lbl.setObjectName("Caption")
        fl.addWidget(self.sb_status_lbl)
        fl.addWidget(self.sb_vigem_lbl)
        sb.addWidget(footer)

        shell.addWidget(sidebar)

        # ---- Main Content Area ----
        content = QWidget()
        cw = QVBoxLayout(content)
        cw.setContentsMargins(24, 24, 24, 24)
        cw.setSpacing(16)

        hdr = QHBoxLayout()
        hcol = QVBoxLayout(); hcol.setSpacing(4)
        self.page_title = QLabel("Dashboard")
        self.page_title.setObjectName("PageHeading")
        self.page_sub = QLabel("Connection status, connected phones, and live Wi-Fi telemetry.")
        self.page_sub.setObjectName("Caption")
        hcol.addWidget(self.page_title); hcol.addWidget(self.page_sub)
        hdr.addLayout(hcol); hdr.addStretch()

        self.hdr_pill = QLabel("●  0 / 4 Players")
        self.hdr_pill.setFixedHeight(36)
        self.hdr_pill.setAlignment(Qt.AlignCenter)
        self.hdr_pill.setStyleSheet(
            "background-color: #161B2B; color: #9AA3C0; border: 1px solid #2A3350;"
            "border-radius: 14px; padding: 0 16px; font-size: 13px; font-weight: 700;"
        )
        hdr.addWidget(self.hdr_pill, 0, Qt.AlignVCenter)
        cw.addLayout(hdr)

        self.stack = QStackedWidget()
        self.stack.addWidget(self._build_dashboard_page())
        self.stack.addWidget(wrap_scroll(self._build_pairing_page()))
        self.stack.addWidget(self._build_tester_page())
        self.stack.addWidget(self._build_mapping_page())
        self.stack.addWidget(wrap_scroll(self._build_settings_page()))
        self.stack.addWidget(self._build_activity_page())
        cw.addWidget(self.stack, 1)

        shell.addWidget(content, 1)
        self.setCentralWidget(central)

    # ------------------------------------------------------------------
    # PAGE 0 — DASHBOARD
    # ------------------------------------------------------------------
    def _build_dashboard_page(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(12)

        self.banner = make_card("BannerOk")
        bl = QHBoxLayout(self.banner)
        bl.setContentsMargins(16, 10, 16, 10)
        self.banner_lbl = QLabel("Ready for connections.")
        self.banner_lbl.setWordWrap(True)
        self.banner_lbl.setStyleSheet("color: #F2F4FF; font-size: 14px; font-weight: 500;")
        bl.addWidget(self.banner_lbl, 1)
        lay.addWidget(self.banner)

        # Primary Connection Card
        conn = make_card()
        cl = QHBoxLayout(conn)
        cl.setContentsMargins(20, 14, 20, 14)
        cl.setSpacing(16)

        left = QVBoxLayout(); left.setSpacing(6)
        tag = QLabel("WI-FI RECEIVER  ·  XBOX 360 XINPUT")
        tag.setStyleSheet("color: #5EE7FF; font-size: 12px; font-weight: 700; letter-spacing: 0.8px;")
        self.ip_lbl = QLabel(f"{get_local_ip()} : {self.settings['port']}")
        self.ip_lbl.setStyleSheet("color: #F2F4FF; font-size: 28px; font-weight: 700;")
        hint = QLabel("Bluetooth HID connects standalone directly from the phone. Wi-Fi streams up to 4 parallel phones (P1–P4).")
        hint.setWordWrap(True)
        hint.setObjectName("Caption")
        left.addWidget(tag); left.addWidget(self.ip_lbl); left.addWidget(hint)
        cl.addLayout(left, 1)

        btns = QVBoxLayout(); btns.setSpacing(8)
        row_a = QHBoxLayout(); row_a.setSpacing(8)
        b_copy = QPushButton("Copy IP"); b_copy.setObjectName("CyanBtn"); b_copy.clicked.connect(self._copy_ip)
        b_disc = QPushButton("Disconnect"); b_disc.setObjectName("DangerOutline")
        b_disc.setMinimumHeight(44)
        b_disc.clicked.connect(lambda: self._release_slot(self._selected_slot))
        row_a.addWidget(b_copy); row_a.addWidget(b_disc)
        row_b = QHBoxLayout(); row_b.setSpacing(8)
        b_rumble = QPushButton("Test Rumble"); b_rumble.setObjectName("VioletBtn")
        b_rumble.clicked.connect(lambda: self._test_rumble(self._selected_slot))
        b_joy = QPushButton("Open joy.cpl"); b_joy.clicked.connect(self._open_joy_cpl)
        row_b.addWidget(b_rumble); row_b.addWidget(b_joy)
        btns.addLayout(row_a); btns.addLayout(row_b)
        cl.addLayout(btns)
        lay.addWidget(conn)

        # Connected Phones / P1-P4 Slots
        s_tag = QLabel("CONNECTED PHONES  (P1 – P4)")
        s_tag.setObjectName("SectionTag")
        lay.addWidget(s_tag)

        slots_row = QHBoxLayout(); slots_row.setSpacing(12)
        self.slot_widgets = []
        for slot in range(1, MAX_PLAYERS + 1):
            sc = make_card("SlotCard")
            sl = QVBoxLayout(sc)
            sl.setContentsMargins(16, 14, 16, 14)
            sl.setSpacing(6)
            top = QHBoxLayout()
            badge = QLabel(f"P{slot}")
            badge.setStyleSheet(f"color: {PLAYER_COLORS[slot - 1]}; font-size: 15px; font-weight: 700;")
            st_lbl = QLabel("Empty")
            st_lbl.setStyleSheet("color: #9AA3C0; font-size: 13px; font-weight: 600;")
            top.addWidget(badge); top.addStretch(); top.addWidget(st_lbl)
            ip_t = QLabel("Waiting…"); ip_t.setObjectName("Caption")
            meta_t = QLabel("—"); meta_t.setObjectName("Caption")
            kick = QPushButton("Disconnect"); kick.setObjectName("DangerOutline")
            kick.setVisible(False)
            kick.clicked.connect(lambda _, s=slot: self._release_slot(s))
            sl.addLayout(top); sl.addWidget(ip_t); sl.addWidget(meta_t); sl.addWidget(kick)
            slots_row.addWidget(sc, 1)
            self.slot_widgets.append((sc, st_lbl, ip_t, meta_t, kick))
        lay.addLayout(slots_row)

        # Metrics Strip (existing backend values only)
        m_row = QHBoxLayout(); m_row.setSpacing(12)
        c1, self.m_conn = make_metric("Active Players", "0 / 4", "#5EE7FF")
        c2, self.m_rate = make_metric("Input Rate", "0 Hz", "#F2F4FF")
        c3, self.m_profile = make_metric("Phone Skin", "—", "#F2F4FF")
        c4, self.m_drop = make_metric("Dropped Packets", "0", "#F2F4FF")
        for c in (c1, c2, c3, c4):
            m_row.addWidget(c, 1)
        lay.addLayout(m_row)

        # Packet Interval Chart
        ch_card = make_card()
        chl = QVBoxLayout(ch_card)
        chl.setContentsMargins(16, 16, 16, 16)
        chl.setSpacing(8)
        ch_hdr = QHBoxLayout()
        ch_t = QLabel("PACKET INTERVAL  (EXISTING UDP STREAM)")
        ch_t.setObjectName("SectionTag")
        self.chart_meta = QLabel("Idle"); self.chart_meta.setObjectName("Caption")
        ch_hdr.addWidget(ch_t); ch_hdr.addStretch(); ch_hdr.addWidget(self.chart_meta)
        chl.addLayout(ch_hdr)
        self.chart = PerformanceChartWidget()
        chl.addWidget(self.chart, 1)
        lay.addWidget(ch_card, 1)
        return w

    # ------------------------------------------------------------------
    # PAGE 1 — PAIRING (QR / Code / Trusted disabled — no backend)
    # ------------------------------------------------------------------
    def _build_pairing_page(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(16)

        top_row = QHBoxLayout(); top_row.setSpacing(16)

        # Live Wi-Fi Pairing Card (real backend values)
        live = make_card()
        ll = QVBoxLayout(live)
        ll.setContentsMargins(20, 20, 20, 20)
        ll.setSpacing(10)
        lt = QLabel("Direct Wi-Fi Discovery (Live)")
        lt.setStyleSheet("font-size: 16px; font-weight: 700;")
        self.pair_ip_lbl = QLabel(f"{get_local_ip()}  ·  UDP {self.settings['port']}")
        self.pair_ip_lbl.setStyleSheet("font-size: 22px; font-weight: 700; color: #5EE7FF;")
        lsub = QLabel("Open NexusPad on your phone (same Wi-Fi) and tap Scan LAN or enter this address manually.")
        lsub.setWordWrap(True); lsub.setObjectName("Caption")
        lbtn_row = QHBoxLayout(); lbtn_row.setSpacing(8)
        lc = QPushButton("Copy IP"); lc.setObjectName("CyanBtn"); lc.clicked.connect(self._copy_ip)
        lf = QPushButton("Copy Firewall Rule"); lf.clicked.connect(self._copy_firewall_cmd)
        lbtn_row.addWidget(lc); lbtn_row.addWidget(lf); lbtn_row.addStretch()
        ll.addWidget(lt); ll.addWidget(self.pair_ip_lbl); ll.addWidget(lsub); ll.addLayout(lbtn_row); ll.addStretch()
        top_row.addWidget(live, 1)

        # Disabled QR & Pairing Code Card (honest gap — no backend)
        qr_card = make_card("DisabledCard")
        ql = QHBoxLayout(qr_card)
        ql.setContentsMargins(20, 20, 20, 20)
        ql.setSpacing(16)
        ql.addWidget(QrPlaceholderWidget())
        qtxt = QVBoxLayout(); qtxt.setSpacing(8)
        qt = QLabel("QR & Pairing Code")
        qt.setStyleSheet("font-size: 16px; font-weight: 700; color: #9AA3C0;")
        qcode = QLabel("— — —  — — —")
        qcode.setStyleSheet("font-size: 20px; font-weight: 700; color: #5E6887; letter-spacing: 2px;")
        qnote = QLabel("Unavailable in current backend (uses UDP LAN broadcast discovery instead).")
        qnote.setWordWrap(True); qnote.setObjectName("Caption")
        qbtn = QPushButton("Generate Code"); qbtn.setEnabled(False)
        qtxt.addWidget(qt); qtxt.addWidget(qcode); qtxt.addWidget(qnote); qtxt.addWidget(qbtn); qtxt.addStretch()
        ql.addLayout(qtxt, 1)
        top_row.addWidget(qr_card, 1)
        lay.addLayout(top_row)

        # Nearby / Active Devices (real P1-P4 sessions)
        n_tag = QLabel("NEARBY / ACTIVE DEVICES  (LIVE SESSIONS)")
        n_tag.setObjectName("SectionTag")
        lay.addWidget(n_tag)
        nearby = make_card()
        nl = QVBoxLayout(nearby)
        nl.setContentsMargins(20, 16, 20, 16)
        self.pair_nearby_lbl = QLabel("No active phones right now. Waiting for UDP discovery or state packets…")
        self.pair_nearby_lbl.setWordWrap(True); self.pair_nearby_lbl.setObjectName("Caption")
        nl.addWidget(self.pair_nearby_lbl)
        lay.addWidget(nearby)

        # Trusted Devices (Disabled — no persistent trusted-device DB)
        t_tag = QLabel("TRUSTED DEVICES  (DISABLED — NO BACKEND)")
        t_tag.setObjectName("SectionTag")
        lay.addWidget(t_tag)
        trusted = make_card("DisabledCard")
        tl = QVBoxLayout(trusted)
        tl.setContentsMargins(20, 16, 20, 16)
        tmsg = QLabel("Persistent trusted-device storage is not implemented in the backend. Devices are tracked per session (P1–P4).")
        tmsg.setWordWrap(True); tmsg.setObjectName("Caption")
        tl.addWidget(tmsg)
        lay.addWidget(trusted)
        lay.addStretch()
        return w

    # ------------------------------------------------------------------
    # PAGE 2 — VISUAL TESTER (kept 100% live!)
    # ------------------------------------------------------------------
    def _build_tester_page(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(16)

        sel = QHBoxLayout(); sel.setSpacing(8)
        sel.addWidget(QLabel("Player Slot:"))
        self.tester_pills: list[QPushButton] = []
        for slot in range(1, MAX_PLAYERS + 1):
            p = QPushButton(f"P{slot}")
            p.setObjectName("PlayerPill")
            p.setCursor(Qt.PointingHandCursor)
            p.clicked.connect(lambda _, s=slot: self._select_tester_slot(s))
            sel.addWidget(p)
            self.tester_pills.append(p)
        sel.addStretch()
        self.tester_conn_lbl = QLabel("No player linked")
        self.tester_conn_lbl.setObjectName("Caption")
        sel.addWidget(self.tester_conn_lbl)
        lay.addLayout(sel)

        card = make_card()
        cl = QVBoxLayout(card)
        cl.setContentsMargins(16, 16, 16, 16)
        self.tester = XboxControllerTesterWidget()
        cl.addWidget(self.tester, 1)
        lay.addWidget(card, 1)

        bar = make_card()
        bl = QHBoxLayout(bar)
        bl.setContentsMargins(16, 12, 16, 12)
        bl.setSpacing(8)
        self.active_btns_lbl = QLabel("Active Buttons: None")
        self.active_btns_lbl.setStyleSheet("color: #5EE7FF; font-weight: 600; font-size: 14px;")
        pulse = QPushButton("Test Pulse (A)"); pulse.setObjectName("CyanBtn"); pulse.clicked.connect(self._send_test_pulse)
        rumble = QPushButton("Test Rumble"); rumble.setObjectName("VioletBtn"); rumble.clicked.connect(lambda: self._test_rumble(self._selected_slot))
        joy = QPushButton("Open joy.cpl"); joy.clicked.connect(self._open_joy_cpl)
        bl.addWidget(self.active_btns_lbl, 1); bl.addWidget(pulse); bl.addWidget(rumble); bl.addWidget(joy)
        lay.addWidget(bar)
        return w

    # ------------------------------------------------------------------
    # PAGE 3 — BUTTON MAPPING (kept 100% live!)
    # ------------------------------------------------------------------
    def _build_mapping_page(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(16)

        tune = make_card()
        tl = QGridLayout(tune)
        tl.setContentsMargins(20, 16, 20, 16)
        tl.setSpacing(12)

        self.dz_lbl = QLabel(f"Extra PC Stick Deadzone: {int(self.settings['deadzone'] * 100)}%")
        self.dz_lbl.setStyleSheet("font-weight: 600; font-size: 14px;")
        self.dz_slider = QSlider(Qt.Horizontal)
        self.dz_slider.setRange(0, 25)
        self.dz_slider.setValue(int(self.settings["deadzone"] * 100))
        self.dz_slider.valueChanged.connect(self._on_tuning_change)

        self.inv_ly = QCheckBox("Invert Left Stick Y")
        self.inv_ly.setChecked(bool(self.settings.get("invert_ly", False)))
        self.inv_ly.toggled.connect(self._on_tuning_change)
        self.inv_ry = QCheckBox("Invert Right Stick Y")
        self.inv_ry.setChecked(bool(self.settings.get("invert_ry", False)))
        self.inv_ry.toggled.connect(self._on_tuning_change)
        reset_btn = QPushButton("Reset Mappings"); reset_btn.clicked.connect(self._reset_button_map)

        tl.addWidget(self.dz_lbl, 0, 0, 1, 2)
        tl.addWidget(reset_btn, 0, 2, alignment=Qt.AlignRight)
        tl.addWidget(self.dz_slider, 1, 0, 1, 3)
        tl.addWidget(self.inv_ly, 2, 0)
        tl.addWidget(self.inv_ry, 2, 1)
        lay.addWidget(tune)

        self.map_table = QTableWidget(len(BUTTON_DEFS), 3)
        self.map_table.setHorizontalHeaderLabels(["Phone Input (Xbox)", "Phone Input (PS5)", "Mapped XInput Output"])
        self.map_table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        self.map_table.verticalHeader().setVisible(False)
        self.map_table.setEditTriggers(QTableWidget.NoEditTriggers)

        self.map_combos: dict[str, QComboBox] = {}
        bm = self.settings.get("button_map", DEFAULT_BUTTON_MAP)
        for row, (key, _, xb_lbl, ps_lbl) in enumerate(BUTTON_DEFS):
            self.map_table.setItem(row, 0, QTableWidgetItem(xb_lbl))
            self.map_table.setItem(row, 1, QTableWidgetItem(ps_lbl))
            combo = QComboBox()
            combo.addItems(TARGET_NAMES)
            combo.setCurrentText(bm.get(key, xb_lbl))
            combo.currentTextChanged.connect(lambda val, k=key: self._on_map_changed(k, val))
            self.map_table.setCellWidget(row, 2, combo)
            self.map_combos[key] = combo
            self.map_table.setRowHeight(row, 44)
        lay.addWidget(self.map_table, 1)
        return w

    # ------------------------------------------------------------------
    # PAGE 4 — SETTINGS (existing + disabled pointer/permissions gaps)
    # ------------------------------------------------------------------
    def _build_settings_page(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(16)

        st_tag = QLabel("STARTUP & BEHAVIOR")
        st_tag.setObjectName("SectionTag")
        lay.addWidget(st_tag)
        card = make_card()
        cl = QGridLayout(card)
        cl.setContentsMargins(20, 16, 20, 16)
        cl.setSpacing(12)

        self.cb_autostart = QCheckBox("Launch NexusPad when Windows starts")
        self.cb_autostart.setChecked(bool(self.settings.get("start_with_windows", False)))
        self.cb_autostart.toggled.connect(self._on_autostart_toggle)
        self.cb_tray = QCheckBox("Minimize to system tray on close")
        self.cb_tray.setChecked(bool(self.settings.get("minimize_to_tray", True)))
        self.cb_tray.toggled.connect(self._save_prefs)
        self.cb_sound = QCheckBox("Play startup chime sound")
        self.cb_sound.setChecked(bool(self.settings.get("startup_sound", True)))
        self.cb_sound.toggled.connect(self._save_prefs)
        self.cb_rumble = QCheckBox("Forward game rumble to each player's phone")
        self.cb_rumble.setChecked(bool(self.settings.get("forward_rumble", True)))
        self.cb_rumble.toggled.connect(self._save_prefs)

        port_row = QHBoxLayout(); port_row.setSpacing(8)
        port_row.addWidget(QLabel("UDP Port:"))
        self.port_spin = QSpinBox()
        self.port_spin.setMinimumWidth(116)
        self.port_spin.setRange(1024, 65535)
        self.port_spin.setValue(int(self.settings.get("port", 42420)))
        restart_btn = QPushButton("Apply && Restart"); restart_btn.setObjectName("CyanBtn")
        restart_btn.clicked.connect(self._restart_server)
        fw_btn = QPushButton("Copy Firewall Rule"); fw_btn.clicked.connect(self._copy_firewall_cmd)
        port_row.addWidget(self.port_spin); port_row.addWidget(restart_btn); port_row.addStretch(); port_row.addWidget(fw_btn)

        cl.addWidget(self.cb_autostart, 0, 0)
        cl.addWidget(self.cb_tray, 0, 1)
        cl.addWidget(self.cb_sound, 1, 0)
        cl.addWidget(self.cb_rumble, 1, 1)
        cl.addLayout(port_row, 2, 0, 1, 2)
        lay.addWidget(card)

        # Live Pointer Sensitivity (now backed by win_input.py!) + Permissions note
        g_tag = QLabel("TOUCHPAD POINTER SENSITIVITY")
        g_tag.setObjectName("SectionTag")
        lay.addWidget(g_tag)
        ptr_card = make_card()
        dl = QVBoxLayout(ptr_card)
        dl.setContentsMargins(20, 16, 20, 16)
        dl.setSpacing(10)
        cur_ps = float(self.settings.get("pointer_sensitivity", 1.2))
        self.ptr_lbl = QLabel(f"Pointer Sensitivity: {cur_ps:.1f}x")
        self.ptr_lbl.setStyleSheet("color: #F2F4FF; font-size: 14px; font-weight: 600;")
        self.ptr_slider = QSlider(Qt.Horizontal)
        self.ptr_slider.setRange(4, 30)
        self.ptr_slider.setValue(int(round(cur_ps * 10)))
        self.ptr_slider.valueChanged.connect(self._on_pointer_sens_change)
        perm_cb = QCheckBox("OS Input / Accessibility Permission Manager (Windows allows SendInput directly)")
        perm_cb.setChecked(True)
        perm_cb.setEnabled(False)
        dl.addWidget(self.ptr_lbl); dl.addWidget(self.ptr_slider); dl.addWidget(perm_cb)
        lay.addWidget(ptr_card)
        lay.addStretch()
        return w

    # ------------------------------------------------------------------
    # PAGE 5 — ACTIVITY LOG
    # ------------------------------------------------------------------
    def _build_activity_page(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(12)

        hdr = QHBoxLayout(); hdr.setSpacing(8)
        info = QLabel("Live connection, discovery, slot assignment, and driver log.")
        info.setObjectName("Caption")
        copy_btn = QPushButton("Copy Log")
        copy_btn.clicked.connect(lambda: QApplication.clipboard().setText(self.log_box.toPlainText()))
        clear_btn = QPushButton("Clear")
        clear_btn.clicked.connect(lambda: self.log_box.clear())
        hdr.addWidget(info, 1); hdr.addWidget(copy_btn); hdr.addWidget(clear_btn)
        lay.addLayout(hdr)

        self.log_box = QPlainTextEdit()
        self.log_box.setReadOnly(True)
        lay.addWidget(self.log_box, 1)
        return w

    def _switch_page(self, idx: int):
        meta = [
            ("Dashboard", "Connection status, connected phones, and live Wi-Fi telemetry."),
            ("Pairing", "Direct Wi-Fi discovery info. QR, pairing code, and trusted list disabled (no backend)."),
            ("Visual Tester", "Inspect live Xbox 360 inputs, sticks, and triggers per player."),
            ("Button Mapping", "Remap phone inputs to Windows Xbox 360 XInput outputs."),
            ("Settings", "Startup behavior, network port, rumble, and disabled desktop gaps."),
            ("Activity", "Connection events, slot assignments, and diagnostics."),
        ]
        self.stack.setCurrentIndex(idx)
        self.page_title.setText(meta[idx][0])
        self.page_sub.setText(meta[idx][1])
        for i, btn in enumerate(self.nav_btns):
            btn.setProperty("active", "true" if i == idx else "false")
            btn.style().unpolish(btn); btn.style().polish(btn)

    def _select_tester_slot(self, slot: int):
        self._selected_slot = slot
        self._refresh_ui()

    def _setup_tray(self):
        self.tray = QSystemTrayIcon(self.app_icon, self)
        self.tray.setToolTip("NexusPad Receiver")
        menu = QMenu()
        a_open = QAction("Open NexusPad", self); a_open.triggered.connect(self._show_window)
        a_joy = QAction("Open joy.cpl", self); a_joy.triggered.connect(self._open_joy_cpl)
        a_quit = QAction("Exit", self); a_quit.triggered.connect(self._quit_app)
        menu.addAction(a_open); menu.addAction(a_joy); menu.addSeparator(); menu.addAction(a_quit)
        self.tray.setContextMenu(menu)
        self.tray.activated.connect(lambda r: self._show_window() if r == QSystemTrayIcon.Trigger else None)
        if QSystemTrayIcon.isSystemTrayAvailable():
            self.tray.show()

    def _show_window(self):
        self.showNormal(); self.activateWindow(); self.raise_()

    def _append_log(self, level: str, msg: str):
        if not hasattr(self, "log_box"):
            return
        ts = datetime.now().strftime("%H:%M:%S")
        self.log_box.appendPlainText(f"[{ts}] [{level:<5}] {msg}")

    def _refresh_ui(self):
        players, vigem_ok, vigem_err, srv_ok, srv_err = self.engine.get_snapshot()
        by_slot = {p["slot"]: p for p in players}
        connected_players = [p for p in players if p["connected"]]
        n_conn = len(connected_players)

        if self._selected_slot not in by_slot and connected_players:
            self._selected_slot = connected_players[0]["slot"]

        ip_text = f"{get_local_ip()} : {self.settings['port']}"
        self.ip_lbl.setText(ip_text)
        self.pair_ip_lbl.setText(f"{get_local_ip()}  ·  UDP {self.settings['port']}")

        self.hdr_pill.setText(f"●  {n_conn} / {MAX_PLAYERS} Players")
        pill_col = "#5EE7FF" if n_conn > 0 else "#9AA3C0"
        self.hdr_pill.setStyleSheet(
            f"background-color: #161B2B; color: {pill_col}; border: 1px solid #2A3350;"
            "border-radius: 14px; padding: 0 16px; font-size: 13px; font-weight: 700;"
        )

        self.sb_status_lbl.setText(f"● UDP {self.settings['port']} Active" if srv_ok else "● Server Error")
        self.sb_status_lbl.setStyleSheet(f"color: {'#5EE7FF' if srv_ok else '#FF8AA0'}; font-size: 13px; font-weight: 700;")
        self.sb_vigem_lbl.setText("XInput: ViGEmBus Ready" if vigem_ok else "XInput: Driver Missing")

        if not vigem_ok:
            self.banner.setObjectName("BannerWarn")
            self.banner_lbl.setText(f"⚠ {vigem_err}")
        elif not srv_ok:
            self.banner.setObjectName("BannerWarn")
            self.banner_lbl.setText(f"⚠ {srv_err}")
        elif n_conn > 0:
            self.banner.setObjectName("BannerOk")
            self.banner_lbl.setText(f"✓ Connected: {n_conn} phone(s) active over Wi-Fi (Xbox 360 XInput).")
        else:
            self.banner.setObjectName("BannerOk")
            self.banner_lbl.setText(f"Disconnected — listening on {get_local_ip()}:{self.settings['port']}. Open NexusPad on your phone and tap Scan LAN.")
        self.banner.style().unpolish(self.banner); self.banner.style().polish(self.banner)

        for i, (sc, st_lbl, ip_t, meta_t, kick) in enumerate(self.slot_widgets):
            slot = i + 1
            p = by_slot.get(slot)
            if p:
                col = "#5EE7FF" if slot % 2 == 1 else "#7C5CFF"
                sc.setStyleSheet(f"QFrame#SlotCard {{ background-color: #161B2B; border: 1px solid {col if p['connected'] else '#2A3350'}; border-radius: 18px; }}")
                st_lbl.setText("Connected" if p["connected"] else "Idle")
                st_lbl.setStyleSheet(f"color: {col if p['connected'] else '#9AA3C0'}; font-size: 13px; font-weight: 700;")
                ip_t.setText(f"Wi-Fi · {p['ip']}")
                skin = "PS5 UI" if p["phone_ui_mode"] == 1 else "Xbox UI"
                meta_t.setText(f"{skin} · {int(p['pkt_rate_hz'])} Hz")
                kick.setVisible(True)
            else:
                sc.setStyleSheet("QFrame#SlotCard { background-color: #121726; border: 1px solid #2A3350; border-radius: 18px; }")
                st_lbl.setText("Empty")
                st_lbl.setStyleSheet("color: #6B7596; font-size: 13px; font-weight: 600;")
                ip_t.setText("Waiting…"); meta_t.setText("—"); kick.setVisible(False)

        if connected_players:
            lines = [f"P{p['slot']}  ·  {p['ip']}  ·  Wi-Fi  ·  {'PS5 UI' if p['phone_ui_mode'] == 1 else 'Xbox UI'}  ·  {int(p['pkt_rate_hz'])} Hz" for p in connected_players]
            self.pair_nearby_lbl.setText("\n".join(lines))
        else:
            self.pair_nearby_lbl.setText("No active phones right now. Waiting for UDP discovery or state packets…")

        total_hz = int(sum(p["pkt_rate_hz"] for p in connected_players))
        total_drop = sum(p["dropped_packets"] for p in players)
        sel_p = by_slot.get(self._selected_slot)

        self.m_conn.setText(f"{n_conn} / {MAX_PLAYERS}")
        self.m_rate.setText(f"{total_hz} Hz")
        self.m_profile.setText(("PS5 UI" if sel_p["phone_ui_mode"] == 1 else "Xbox UI") if sel_p else "—")
        self.m_drop.setText(str(total_drop))

        if sel_p and sel_p["connected"]:
            self.chart.set_data(sel_p["latency_history"], True, sel_p["color"])
            self.chart_meta.setText(f"P{sel_p['slot']} · {int(sel_p['pkt_rate_hz'])} Hz · {sel_p['total_packets']} pkts")
        else:
            self.chart.set_data([], False, "#5EE7FF")
            self.chart_meta.setText("Idle")

        for i, pill in enumerate(self.tester_pills):
            slot = i + 1
            pill.setProperty("active", "true" if slot == self._selected_slot else "false")
            pill.style().unpolish(pill); pill.style().polish(pill)
            p = by_slot.get(slot)
            pill.setText(f"P{slot} ●" if (p and p["connected"]) else f"P{slot}")

        self.tester.update_from_dict(sel_p)
        if sel_p:
            self.tester_conn_lbl.setText(f"P{sel_p['slot']} · {sel_p['ip']} · {int(sel_p['pkt_rate_hz'])} Hz")
            pressed = [xb for _, bit, xb, _ in BUTTON_DEFS if sel_p["buttons"] & bit]
            self.active_btns_lbl.setText(f"Active Buttons: {', '.join(pressed) if pressed else 'None'}")
        else:
            self.tester_conn_lbl.setText(f"Slot P{self._selected_slot} empty — connect a phone or click Test Pulse (A)")
            self.active_btns_lbl.setText("Active Buttons: None")

    # ---- Existing Backend Actions ----
    def _release_slot(self, slot: int):
        self.engine.release_slot(slot)
        self._refresh_ui()

    def _copy_ip(self):
        ip = get_local_ip()
        QApplication.clipboard().setText(ip)
        self._append_log("INFO", f"Copied LAN IP {ip} to clipboard.")

    def _copy_firewall_cmd(self):
        port = int(self.settings.get("port", 42420))
        cmd = f'netsh advfirewall firewall add rule name="NexusPad UDP {port}" dir=in action=allow protocol=UDP localport={port} profile=private'
        QApplication.clipboard().setText(cmd)
        QMessageBox.information(self, "Firewall Rule Copied", f"Run in Administrator PowerShell/CMD if discovery is blocked:\n\n{cmd}")

    def _test_rumble(self, slot: int):
        ok, msg = self.engine.send_rumble(slot, 220, 160)
        self._append_log("OK" if ok else "WARN", msg)
        if not ok:
            QMessageBox.information(self, "Test Rumble", msg)

    def _send_test_pulse(self):
        ok, msg = self.engine.pulse_test_button(self._selected_slot)
        self._append_log("OK" if ok else "ERROR", msg)
        if not ok:
            QMessageBox.warning(self, "Test Pulse", msg)

    def _open_joy_cpl(self):
        try:
            subprocess.Popen(["control.exe", "joy.cpl"])
        except Exception as e:
            QMessageBox.warning(self, "joy.cpl", str(e))

    def _on_tuning_change(self):
        dz = self.dz_slider.value() / 100.0
        self.dz_lbl.setText(f"Extra PC Stick Deadzone: {self.dz_slider.value()}%")
        self.settings["deadzone"] = dz
        self.settings["invert_ly"] = self.inv_ly.isChecked()
        self.settings["invert_ry"] = self.inv_ry.isChecked()
        save_settings(self.settings)

    def _on_map_changed(self, key: str, target_name: str):
        self.settings.setdefault("button_map", dict(DEFAULT_BUTTON_MAP))[key] = target_name
        save_settings(self.settings)
        self.engine.rebuild_button_map()

    def _reset_button_map(self):
        self.settings["button_map"] = dict(DEFAULT_BUTTON_MAP)
        save_settings(self.settings)
        for key, combo in self.map_combos.items():
            combo.blockSignals(True)
            combo.setCurrentText(DEFAULT_BUTTON_MAP[key])
            combo.blockSignals(False)
        self.engine.rebuild_button_map()
        self._append_log("INFO", "Button mappings reset to Xbox 360 defaults.")

    def _on_autostart_toggle(self, checked: bool):
        ok, msg = set_autostart(checked)
        self.settings["start_with_windows"] = checked if ok else not checked
        save_settings(self.settings)
        self._append_log("OK" if ok else "ERROR", msg)

    def _save_prefs(self):
        self.settings["minimize_to_tray"] = self.cb_tray.isChecked()
        self.settings["startup_sound"] = self.cb_sound.isChecked()
        self.settings["forward_rumble"] = self.cb_rumble.isChecked()
        save_settings(self.settings)

    def _on_pointer_sens_change(self):
        val = self.ptr_slider.value() / 10.0
        self.settings["pointer_sensitivity"] = val
        self.ptr_lbl.setText(f"Pointer Sensitivity: {val:.1f}x")
        save_settings(self.settings)

    def _restart_server(self):
        port = int(self.port_spin.value())
        self.settings["port"] = port
        save_settings(self.settings)
        ok = self.engine.start(port)
        if not ok:
            QMessageBox.warning(self, "Port Error", self.engine.server_error)

    def closeEvent(self, event):
        if not self._force_quit and self.settings.get("minimize_to_tray", True):
            event.ignore()
            self.hide()
            self.tray.showMessage("NexusPad Running", "Active in system tray.", QSystemTrayIcon.Information, 1800)
            return
        self._quit_app()
        event.accept()

    def _quit_app(self):
        self._force_quit = True
        self._timer.stop()
        self.engine.shutdown()
        self.tray.hide()
        QApplication.quit()


def main():
    QApplication.setAttribute(Qt.AA_EnableHighDpiScaling, True)
    QApplication.setAttribute(Qt.AA_UseHighDpiPixmaps, True)
    app = QApplication(sys.argv)
    app.setQuitOnLastWindowClosed(False)
    app.setApplicationName("NexusPad")

    start_min = "--minimized" in sys.argv
    win = NexusPadMainWindow(start_minimized=start_min)
    if start_min:
        win.hide()
    else:
        splash = SplashScreen(
            str(resource_path("assets/nexuspad.png")),
            str(resource_path("assets/startup_chime.wav")),
            on_finished=win.show,
        )
        splash.start(play_sound=bool(win.settings.get("startup_sound", True)))
        win._splash_ref = splash
    sys.exit(app.exec_())


if __name__ == "__main__":
    main()
