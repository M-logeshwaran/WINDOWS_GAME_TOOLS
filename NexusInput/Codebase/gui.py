"""
GameFun — GUI
=============
High-performance modern PyQt5 interface for GameFun Universal DInput to XInput Bridge.
Features real-time interactive gamepad mapping cards, live input glow indicators,
1-click presets, right-stick auto-calibration, per-game profile switching, and system tray.
"""

import sys
from pathlib import Path
import re
import json
import winreg

from PyQt5.QtCore import Qt, QTimer
from PyQt5.QtWidgets import (
    QApplication, QMainWindow, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout,
    QLabel, QPushButton, QTabWidget, QComboBox, QTableWidget, QTableWidgetItem,
    QCheckBox, QGroupBox, QListWidget, QListWidgetItem, QLineEdit,
    QDialog, QFormLayout, QDoubleSpinBox, QDialogButtonBox, QSystemTrayIcon,
    QMenu, QAction, QMessageBox, QScrollArea, QFrame
)
from PyQt5.QtGui import QIcon, QPixmap, QColor, QPainter, QFont

from core import (
    InputManager, VirtualXbox360Pad, RemapEngine, ProfileManager, GameProcessWatcher,
    PLAYSTATION_BUTTONS, PLAYSTATION_AXES, LEGACY_TO_STANDARD, PRESETS,
    VGAMEPAD_AVAILABLE, PSUTIL_AVAILABLE, install_vigem_driver, check_driver_available
)

if getattr(sys, 'frozen', False):
    PROFILES_DIR = Path(sys.executable).parent / "profiles"
else:
    PROFILES_DIR = Path(__file__).parent / "profiles"


def set_autostart(enable: bool):
    key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
    try:
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_SET_VALUE)
        if enable:
            if getattr(sys, 'frozen', False):
                exe_path = f'"{sys.executable}" --minimized'
            else:
                exe_path = f'"{sys.executable}" "{Path(__file__).parent / "main.py"}" --minimized'
            winreg.SetValueEx(key, "GameFun", 0, winreg.REG_SZ, exe_path)
        else:
            try:
                winreg.DeleteValue(key, "GameFun")
            except FileNotFoundError:
                pass
        winreg.CloseKey(key)
    except Exception as e:
        print("Autostart setting error:", e)


def is_autostart_enabled() -> bool:
    key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
    try:
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_READ)
        winreg.QueryValueEx(key, "GameFun")
        winreg.CloseKey(key)
        return True
    except Exception:
        return False


DARK_QSS = """
QWidget { background-color: #121316; color: #e4e4e7; font-family: 'Segoe UI', Arial, sans-serif; font-size: 13px; }
QMainWindow { background-color: #121316; }
QTabWidget::pane { border: 1px solid #27272a; border-radius: 8px; top: -1px; background-color: #18181b; }
QTabBar::tab { background: #27272a; color: #a1a1aa; padding: 10px 20px; margin-right: 3px; border-top-left-radius: 6px; border-top-right-radius: 6px; font-weight: 600; }
QTabBar::tab:selected { background: #18181b; color: #4ade80; border-top: 2px solid #4ade80; }
QGroupBox { border: 1px solid #27272a; border-radius: 8px; margin-top: 14px; padding: 12px; background-color: #18181b; font-weight: 600; }
QGroupBox::title { subcontrol-origin: margin; left: 10px; padding: 0 6px; color: #4ade80; }
QPushButton { background-color: #27272a; border: 1px solid #3f3f46; border-radius: 6px; padding: 7px 14px; font-weight: 600; color: #f4f4f5; }
QPushButton:hover { background-color: #3f3f46; border-color: #52525b; }
QPushButton:pressed { background-color: #18181b; }
QTableWidget { background-color: #18181b; gridline-color: #27272a; border: 1px solid #27272a; border-radius: 6px; }
QHeaderView::section { background-color: #27272a; border: none; padding: 6px; font-weight: bold; color: #a1a1aa; }
QProgressBar { border: 1px solid #27272a; border-radius: 6px; background: #18181b; text-align: center; }
QProgressBar::chunk { background-color: #4ade80; }
QComboBox { background-color: #27272a; border: 1px solid #3f3f46; border-radius: 6px; padding: 5px 10px; color: #f4f4f5; font-weight: 500; }
QComboBox QAbstractItemView { background-color: #18181b; border: 1px solid #3f3f46; selection-background-color: #3f3f46; }
QLineEdit { background-color: #27272a; border: 1px solid #3f3f46; border-radius: 6px; padding: 6px 10px; color: #f4f4f5; }
QScrollArea { border: none; background: transparent; }
"""

LIGHT_QSS = """
QWidget { background-color: #f4f4f5; color: #18181b; font-family: 'Segoe UI', Arial, sans-serif; font-size: 13px; }
QMainWindow { background-color: #f4f4f5; }
QTabWidget::pane { border: 1px solid #e4e4e7; border-radius: 8px; top: -1px; background-color: #ffffff; }
QTabBar::tab { background: #e4e4e7; color: #71717a; padding: 10px 20px; margin-right: 3px; border-top-left-radius: 6px; border-top-right-radius: 6px; font-weight: 600; }
QTabBar::tab:selected { background: #ffffff; color: #16a34a; border-top: 2px solid #16a34a; }
QGroupBox { border: 1px solid #e4e4e7; border-radius: 8px; margin-top: 14px; padding: 12px; background-color: #ffffff; font-weight: 600; }
QGroupBox::title { subcontrol-origin: margin; left: 10px; padding: 0 6px; color: #16a34a; }
QPushButton { background-color: #e4e4e7; border: 1px solid #d4d4d8; border-radius: 6px; padding: 7px 14px; font-weight: 600; color: #18181b; }
QPushButton:hover { background-color: #d4d4d8; }
QPushButton:pressed { background-color: #cbd5e1; }
QTableWidget { background-color: #ffffff; gridline-color: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 6px; }
QHeaderView::section { background-color: #f4f4f5; border: none; padding: 6px; font-weight: bold; }
QProgressBar { border: 1px solid #e4e4e7; border-radius: 6px; background: #ffffff; text-align: center; }
QProgressBar::chunk { background-color: #16a34a; }
QComboBox { background-color: #ffffff; border: 1px solid #d4d4d8; border-radius: 6px; padding: 5px 10px; color: #18181b; }
QLineEdit { background-color: #ffffff; border: 1px solid #d4d4d8; border-radius: 6px; padding: 6px 10px; }
QScrollArea { border: none; background: transparent; }
"""


def create_app_icon():
    pix = QPixmap(32, 32)
    pix.fill(Qt.transparent)
    painter = QPainter(pix)
    painter.setRenderHint(QPainter.Antialiasing)
    painter.setBrush(QColor(74, 222, 128))
    painter.setPen(Qt.NoPen)
    painter.drawEllipse(2, 2, 28, 28)
    painter.setPen(QColor(18, 19, 22))
    font = painter.font()
    font.setBold(True)
    font.setPixelSize(16)
    painter.setFont(font)
    painter.drawText(pix.rect(), Qt.AlignCenter, "G")
    painter.end()
    return QIcon(pix)


class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("GameFun — Universal DInput to XInput Bridge")
        self.resize(1040, 720)

        self.input_manager = InputManager()
        self.profile_manager = ProfileManager(PROFILES_DIR)
        self.pipelines = {}
        self.dark_mode = True
        self.awaiting_assign = None
        self.capture_baseline = None
        self.close_to_tray = True
        self.poll_interval_ms = 8

        self.mapping_card_widgets = {}  # target -> dict(card, value_label, btn)

        self.app_icon = create_app_icon()
        self.setWindowIcon(self.app_icon)

        self.game_profiles = self.profile_manager.load_game_profiles()
        self.game_watcher = GameProcessWatcher(
            self.game_profiles,
            on_game_change=self.on_game_detected
        )

        self._build_ui()
        self._setup_tray()
        self.apply_theme()

        self.timer = QTimer(self)
        self.timer.timeout.connect(self.tick)
        self.timer.start(self.poll_interval_ms)

        self.rescan()

    # ------------------------------------------------------------------
    # System Tray
    # ------------------------------------------------------------------
    def _setup_tray(self):
        self.tray_icon = QSystemTrayIcon(self.app_icon, self)
        self.tray_icon.setToolTip("GameFun — DInput to XInput Bridge")

        tray_menu = QMenu()
        show_action = QAction("Open GameFun", self)
        show_action.triggered.connect(self.show_normal_and_raise)
        tray_menu.addAction(show_action)

        rescan_action = QAction("Rescan Controllers", self)
        rescan_action.triggered.connect(self.rescan)
        tray_menu.addAction(rescan_action)

        tray_menu.addSeparator()
        exit_action = QAction("Exit", self)
        exit_action.triggered.connect(self.force_exit)
        tray_menu.addAction(exit_action)

        self.tray_icon.setContextMenu(tray_menu)
        self.tray_icon.activated.connect(self._on_tray_activated)
        self.tray_icon.show()

    def _on_tray_activated(self, reason):
        if reason == QSystemTrayIcon.Trigger:
            if self.isVisible():
                self.hide()
            else:
                self.show_normal_and_raise()

    def show_normal_and_raise(self):
        self.showNormal()
        self.activateWindow()
        self.raise_()

    def force_exit(self):
        self.close_to_tray = False
        self.close()
        QApplication.quit()

    def closeEvent(self, event):
        if self.close_to_tray:
            event.ignore()
            self.hide()
            self.tray_icon.showMessage(
                "GameFun Active in Background",
                "GameFun is translating your joystick to XInput in the system tray. Click the tray icon to open.",
                QSystemTrayIcon.Information,
                2500
            )
        else:
            for pipe in self.pipelines.values():
                try:
                    pipe["vpad"].reset()
                except Exception:
                    pass
            event.accept()

    # ------------------------------------------------------------------
    # UI construction
    # ------------------------------------------------------------------
    def _build_ui(self):
        central = QWidget()
        root = QVBoxLayout(central)
        root.setContentsMargins(16, 16, 16, 16)
        root.setSpacing(10)

        header = QHBoxLayout()
        title_box = QVBoxLayout()
        title = QLabel("GAMEFUN")
        title.setStyleSheet("font-size: 24px; font-weight: 800; letter-spacing: 2px; color: #4ade80;")
        subtitle = QLabel("Universal DirectInput → XInput Virtual Bridge")
        subtitle.setStyleSheet("color: #a1a1aa; font-weight: 500; font-size: 12px;")
        title_box.addWidget(title)
        title_box.addWidget(subtitle)
        header.addLayout(title_box)
        header.addStretch()

        self.theme_btn = QPushButton("☾ Theme")
        self.theme_btn.clicked.connect(self.toggle_theme)
        header.addWidget(self.theme_btn)
        root.addLayout(header)

        # Driver Banner
        self.driver_box = QGroupBox("Virtual Controller Driver Status")
        d_layout = QHBoxLayout(self.driver_box)
        self.driver_status_lbl = QLabel()
        d_layout.addWidget(self.driver_status_lbl)
        d_layout.addStretch()
        self.install_driver_btn = QPushButton("⚡ Install ViGEmBus Driver (1-Click)")
        self.install_driver_btn.setStyleSheet("background-color: #16a34a; color: #ffffff; font-weight: bold; padding: 6px 16px;")
        self.install_driver_btn.clicked.connect(self.install_driver_automatically)
        d_layout.addWidget(self.install_driver_btn)
        root.addWidget(self.driver_box)

        self.update_driver_ui_status()

        self.tabs = QTabWidget()
        root.addWidget(self.tabs)

        self._build_dashboard_tab()
        self._build_remap_tab()
        self._build_tester_tab()
        self._build_game_auto_tab()
        self._build_diagnostics_tab()

        self.setCentralWidget(central)

    def update_driver_ui_status(self):
        try:
            driver_ok = check_driver_available()
            if driver_ok:
                self.driver_status_lbl.setText("● ViGEmBus Virtual Driver: ACTIVE & READY")
                self.driver_status_lbl.setStyleSheet("color: #4ade80; font-weight: bold;")
                self.install_driver_btn.setVisible(False)
                self.driver_box.setVisible(False)
            else:
                self.driver_status_lbl.setText("⚠️ ViGEmBus Driver Not Found: Running in detection-only mode.")
                self.driver_status_lbl.setStyleSheet("color: #facc15; font-weight: bold;")
                self.install_driver_btn.setVisible(True)
                self.driver_box.setVisible(True)
        except Exception:
            pass

    def install_driver_automatically(self):
        self.install_driver_btn.setEnabled(False)
        self.install_driver_btn.setText("Installing driver...")
        success = install_vigem_driver()
        if success:
            QMessageBox.information(
                self,
                "Installing Driver",
                "The ViGEmBus driver installer has started. Please accept the Windows administrator prompt."
            )
            QTimer.singleShot(4000, self._after_driver_install_check)
        else:
            QMessageBox.warning(
                self,
                "Driver Setup",
                "Could not launch installer. Ensure ViGEmBusSetup_x64.msi is present in the app folder."
            )
            self.install_driver_btn.setEnabled(True)
            self.install_driver_btn.setText("⚡ Install ViGEmBus Driver (1-Click)")

    def _after_driver_install_check(self):
        self.install_driver_btn.setEnabled(True)
        self.install_driver_btn.setText("⚡ Install ViGEmBus Driver (1-Click)")
        self.update_driver_ui_status()
        self.rescan()

    # ------------------------------------------------------------------
    # Dashboard Tab
    # ------------------------------------------------------------------
    def _build_dashboard_tab(self):
        tab = QWidget()
        layout = QVBoxLayout(tab)
        layout.setSpacing(12)

        scan_row = QHBoxLayout()
        self.rescan_btn = QPushButton("⟳ RESCAN CONTROLLERS")
        self.rescan_btn.clicked.connect(self.rescan)
        scan_row.addWidget(self.rescan_btn)

        self.tray_checkbox = QCheckBox("Minimize to System Tray on close")
        self.tray_checkbox.setChecked(True)
        self.tray_checkbox.stateChanged.connect(self._on_tray_check_changed)
        scan_row.addStretch()
        scan_row.addWidget(self.tray_checkbox)

        self.autostart_checkbox = QCheckBox("Run on Windows boot (Steam mode)")
        self.autostart_checkbox.setChecked(is_autostart_enabled())
        self.autostart_checkbox.stateChanged.connect(self._on_autostart_check_changed)
        scan_row.addWidget(self.autostart_checkbox)
        layout.addLayout(scan_row)

        self.controller_list = QListWidget()
        layout.addWidget(QLabel("CONNECTED PHYSICAL JOYSTICKS (DIRECTINPUT):"))
        layout.addWidget(self.controller_list)

        self.status_label = QLabel("● NO CONTROLLER CONNECTED")
        self.status_label.setStyleSheet("color: #ef4444; font-size: 15px; font-weight: bold;")
        layout.addWidget(self.status_label)

        tip_box = QFrame()
        tip_box.setStyleSheet("background-color: #1f2024; border: 1px solid #3f3f46; border-radius: 8px; padding: 10px;")
        t_layout = QVBoxLayout(tip_box)
        t_title = QLabel("💡 DirectInput Hardware Tip (Right Stick / Analog Mode):")
        t_title.setStyleSheet("font-weight: bold; color: #38bdf8;")
        t_desc = QLabel(
            "• On generic USB gamepads and PS2 adapters, make sure to press the physical 'MODE / ANALOG' button so the RED LED turns ON.\n"
            "• When the LED is off (Digital Mode), the controller hardware sends Square/Cross/Circle/Triangle instead of Right Stick axes."
        )
        t_desc.setStyleSheet("color: #d4d4d8; font-size: 12px;")
        t_layout.addWidget(t_title)
        t_layout.addWidget(t_desc)
        layout.addWidget(tip_box)

        self.tabs.addTab(tab, "Dashboard")

    def _on_tray_check_changed(self, state):
        self.close_to_tray = (state == Qt.Checked)

    def _on_autostart_check_changed(self, state):
        set_autostart(state == Qt.Checked)

    # ------------------------------------------------------------------
    # Visual Remapping Tab
    # ------------------------------------------------------------------
    def _build_remap_tab(self):
        tab = QWidget()
        tab_layout = QVBoxLayout(tab)
        tab_layout.setSpacing(8)

        # Toolbar
        tool_bar = QHBoxLayout()
        tool_bar.addWidget(QLabel("Controller:"))
        self.remap_device_combo = QComboBox()
        self.remap_device_combo.currentIndexChanged.connect(self.refresh_remap_view)
        tool_bar.addWidget(self.remap_device_combo)

        tool_bar.addWidget(QLabel("1-Click Presets:"))
        self.preset_combo = QComboBox()
        self.preset_combo.addItems(list(PRESETS.keys()))
        tool_bar.addWidget(self.preset_combo)

        apply_preset_btn = QPushButton("⚡ Apply Preset")
        apply_preset_btn.setStyleSheet("background-color: #15803d; color: white;")
        apply_preset_btn.clicked.connect(self.apply_selected_preset)
        tool_bar.addWidget(apply_preset_btn)

        calib_stick_btn = QPushButton("🎯 Auto-Detect Right Stick")
        calib_stick_btn.setToolTip("Quickly wiggle your right stick to auto-bind it")
        calib_stick_btn.clicked.connect(self.start_quick_right_stick_calib)
        tool_bar.addWidget(calib_stick_btn)

        invert_y_btn = QPushButton("🔄 Flip Y-Axis")
        invert_y_btn.clicked.connect(self.toggle_stick_inversions)
        tool_bar.addWidget(invert_y_btn)

        tool_bar.addStretch()

        save_btn = QPushButton("💾 Save Profile")
        save_btn.setStyleSheet("background-color: #2563eb; color: white;")
        save_btn.clicked.connect(self.save_current_profile)
        tool_bar.addWidget(save_btn)
        tab_layout.addLayout(tool_bar)

        # Status & Prompt bar
        self.assign_status = QLabel("Smart layout active. Click any button below to rebind.")
        self.assign_status.setStyleSheet("color: #4ade80; font-weight: bold; padding: 4px;")
        tab_layout.addWidget(self.assign_status)

        # Scrollable mapping visual grid
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        content = QWidget()
        grid = QGridLayout(content)
        grid.setSpacing(10)

        # Define mapping sections
        controls_spec = [
            # (Section, Column, [ (TargetKey, DisplayName, Icon) ])
            ("Action Buttons (Face)", 0, [
                ("CROSS", "✕ Cross / A  (Bottom)", "🟢"),
                ("CIRCLE", "◯ Circle / B  (Right)", "🔴"),
                ("SQUARE", "▢ Square / X  (Left)", "🔵"),
                ("TRIANGLE", "△ Triangle / Y  (Top)", "🟡"),
            ]),
            ("Bumpers & Triggers", 0, [
                ("L1", "L1 / LB  (Left Bumper)", "🛡️"),
                ("R1", "R1 / RB  (Right Bumper)", "🛡️"),
                ("L2", "L2 / LT  (Left Trigger)", "⚡"),
                ("R2", "R2 / RT  (Right Trigger)", "⚡"),
            ]),
            ("Left Analog Stick", 1, [
                ("LEFT_X", "Left Stick X  (Horizontal)", "↔️"),
                ("LEFT_Y", "Left Stick Y  (Vertical)", "↕️"),
                ("L3", "L3  (Left Stick Click)", "🔘"),
            ]),
            ("Right Analog Stick", 1, [
                ("RIGHT_X", "Right Stick X  (Horizontal)", "↔️"),
                ("RIGHT_Y", "Right Stick Y  (Vertical)", "↕️"),
                ("R3", "R3  (Right Stick Click)", "🔘"),
            ]),
            ("D-Pad & Navigation", 0, [
                ("DPAD_UP", "D-Pad Up", "⬆️"),
                ("DPAD_DOWN", "D-Pad Down", "⬇️"),
                ("DPAD_LEFT", "D-Pad Left", "⬅️"),
                ("DPAD_RIGHT", "D-Pad Right", "➡️"),
            ]),
            ("Menu & System", 1, [
                ("SHARE", "SHARE / Select / Back", "◀️"),
                ("OPTIONS", "OPTIONS / Start", "▶️"),
                ("PS", "PS / Guide / Home", "🏠"),
            ]),
        ]

        row_counts = {0: 0, 1: 0}
        self.mapping_card_widgets.clear()

        for title_sec, col, items in controls_spec:
            sec_box = QGroupBox(title_sec)
            s_layout = QVBoxLayout(sec_box)
            s_layout.setSpacing(6)

            for target_key, display_name, icon in items:
                card = QFrame()
                card.setStyleSheet("background-color: #27272a; border-radius: 6px; padding: 4px;")
                c_layout = QHBoxLayout(card)
                c_layout.setContentsMargins(8, 4, 8, 4)

                lbl_name = QLabel(f"{icon} {display_name}")
                lbl_name.setStyleSheet("font-weight: 600;")
                c_layout.addWidget(lbl_name, 3)

                val_badge = QLabel("Unmapped")
                val_badge.setStyleSheet("background-color: #3f3f46; color: #4ade80; font-weight: bold; border-radius: 4px; padding: 3px 8px;")
                val_badge.setAlignment(Qt.AlignCenter)
                c_layout.addWidget(val_badge, 2)

                bind_btn = QPushButton("Remap")
                bind_btn.setFixedWidth(70)
                bind_btn.clicked.connect(lambda _, k=target_key: self.begin_visual_assign(k))
                c_layout.addWidget(bind_btn, 1)

                clear_btn = QPushButton("✕")
                clear_btn.setFixedWidth(30)
                clear_btn.setToolTip("Clear binding")
                clear_btn.clicked.connect(lambda _, k=target_key: self.clear_single_binding(k))
                c_layout.addWidget(clear_btn)

                s_layout.addWidget(card)
                self.mapping_card_widgets[target_key] = {
                    "card": card,
                    "val_badge": val_badge,
                    "bind_btn": bind_btn,
                    "name": display_name
                }

            grid.addWidget(sec_box, row_counts[col], col)
            row_counts[col] += 1

        scroll.setWidget(content)
        tab_layout.addWidget(scroll)

        self.tabs.addTab(tab, "Visual Gamepad Mapper")

    def refresh_remap_view(self):
        try:
            did = self.remap_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe:
                return

            profile = pipe["profile"]
            mappings = profile.setdefault("mappings", {"buttons": {}, "axes": {}, "hats": {}})
            axis_settings = profile.setdefault("axis_settings", {})

            # Invert lookups: target -> physical description
            target_to_phys = {}
            for btn_idx, tgt in mappings.get("buttons", {}).items():
                std = LEGACY_TO_STANDARD.get(tgt, tgt)
                target_to_phys[std] = f"Button {btn_idx}"

            for axis_idx, tgt in mappings.get("axes", {}).items():
                std = LEGACY_TO_STANDARD.get(tgt, tgt)
                inv = " (Inv)" if axis_settings.get(str(axis_idx), {}).get("invert", False) else ""
                target_to_phys[std] = f"Axis {axis_idx}{inv}"

            for hat_idx, tgt in mappings.get("hats", {}).items():
                if tgt in ("DPAD", "HAT"):
                    target_to_phys["DPAD_UP"] = f"POV {hat_idx} ▲"
                    target_to_phys["DPAD_DOWN"] = f"POV {hat_idx} ▼"
                    target_to_phys["DPAD_LEFT"] = f"POV {hat_idx} ◀"
                    target_to_phys["DPAD_RIGHT"] = f"POV {hat_idx} ▶"

            for target_key, widgets in self.mapping_card_widgets.items():
                phys = target_to_phys.get(target_key, "— None —")
                widgets["val_badge"].setText(phys)
                if phys != "— None —":
                    widgets["val_badge"].setStyleSheet("background-color: #14532d; color: #4ade80; font-weight: bold; border-radius: 4px; padding: 3px 8px;")
                else:
                    widgets["val_badge"].setStyleSheet("background-color: #3f3f46; color: #a1a1aa; font-weight: bold; border-radius: 4px; padding: 3px 8px;")
        except Exception as e:
            print("Error in refresh_remap_view:", e)

    def apply_selected_preset(self):
        try:
            did = self.remap_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe:
                self.assign_status.setText("Select a controller first.")
                return

            preset_name = self.preset_combo.currentText()
            preset_data = PRESETS.get(preset_name)
            if not preset_data:
                return

            profile = pipe["profile"]
            profile["mappings"] = json.loads(json.dumps(preset_data["mappings"]))
            profile["axis_settings"] = json.loads(json.dumps(preset_data["axis_settings"]))
            profile["layout"] = preset_data.get("layout", "playstation")

            self.profile_manager.save(pipe["profile_name"], profile)
            pipe["engine"] = RemapEngine(profile)
            self.refresh_remap_view()
            self.assign_status.setText(f"✓ Successfully applied '{preset_name}'!")
        except Exception as e:
            QMessageBox.critical(self, "Preset Error", f"Could not apply preset: {e}")

    def toggle_stick_inversions(self):
        try:
            did = self.remap_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe:
                return
            axis_settings = pipe["profile"].setdefault("axis_settings", {})
            mappings = pipe["profile"].get("mappings", {}).get("axes", {})

            for idx_str, tgt in mappings.items():
                if tgt in ("LEFT_Y", "RIGHT_Y"):
                    curr = axis_settings.setdefault(idx_str, {}).get("invert", True)
                    axis_settings[idx_str]["invert"] = not curr

            self.profile_manager.save(pipe["profile_name"], pipe["profile"])
            pipe["engine"] = RemapEngine(pipe["profile"])
            self.refresh_remap_view()
            self.assign_status.setText("✓ Inverted vertical Y-Axes for sticks.")
        except Exception:
            pass

    def start_quick_right_stick_calib(self):
        did = self.remap_device_combo.currentData()
        if did is None or did not in self.pipelines:
            self.assign_status.setText("Select a controller first.")
            return

        self.awaiting_assign = (did, "right_stick_wizard", 0)
        self.capture_baseline = self._capture_state_snapshot(did)
        self.assign_status.setText("🎯 MOVE RIGHT STICK IN CIRCLES NOW...")

    def clear_single_binding(self, target_key):
        try:
            did = self.remap_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe:
                return
            mappings = pipe["profile"].setdefault("mappings", {})
            for group in ("buttons", "axes", "hats"):
                grp = mappings.setdefault(group, {})
                for src, tgt in list(grp.items()):
                    if tgt == target_key or LEGACY_TO_STANDARD.get(tgt) == target_key:
                        grp[src] = "NONE"

            self.profile_manager.save(pipe["profile_name"], pipe["profile"])
            pipe["engine"] = RemapEngine(pipe["profile"])
            self.refresh_remap_view()
            self.assign_status.setText(f"Cleared {target_key}.")
        except Exception:
            pass

    def begin_visual_assign(self, target):
        did = self.remap_device_combo.currentData()
        if did is None or did not in self.pipelines:
            self.assign_status.setText("Select a controller first.")
            return
        self.awaiting_assign = (did, "target", target)
        self.capture_baseline = self._capture_state_snapshot(did)
        self.assign_status.setText(f"👉 Press physical button or move stick for: {target}")

    def _capture_state_snapshot(self, device_id):
        try:
            pipe = self.pipelines.get(device_id)
            if not pipe:
                return None
            state = pipe["controller"].state
            return {
                "buttons": dict(state.buttons),
                "axes": dict(state.axes),
                "hats": dict(state.hats),
            }
        except Exception:
            return None

    def _check_assign_capture(self, states):
        try:
            did, group, target_key = self.awaiting_assign
            state = states.get(did)
            if not state:
                return
            baseline = self.capture_baseline or {"buttons": {}, "axes": {}, "hats": {}}

            if group == "right_stick_wizard":
                # Find which axis moved significantly
                moved_axes = []
                for i, value in state.axes.items():
                    base_val = baseline["axes"].get(i, 0.0)
                    if abs(value - base_val) >= 0.40 and i not in (0, 1):
                        moved_axes.append(i)

                if len(moved_axes) >= 1:
                    pipe = self.pipelines.get(did)
                    if pipe:
                        # Bind right stick
                        rx_idx = str(moved_axes[0])
                        ry_idx = str(moved_axes[1]) if len(moved_axes) > 1 else str(moved_axes[0] + 1)
                        mappings = pipe["profile"].setdefault("mappings", {}).setdefault("axes", {})
                        mappings[rx_idx] = "RIGHT_X"
                        mappings[ry_idx] = "RIGHT_Y"
                        pipe["profile"].setdefault("axis_settings", {})[ry_idx] = {"invert": True, "deadzone": 0.08}
                        self.profile_manager.save(pipe["profile_name"], pipe["profile"])
                        pipe["engine"] = RemapEngine(pipe["profile"])
                        self.awaiting_assign = None
                        self.capture_baseline = None
                        self.refresh_remap_view()
                        self.assign_status.setText(f"✓ Right Stick auto-calibrated to Axis {rx_idx} & {ry_idx}!")
                return

            if group == "target":
                # Check button press
                for i, pressed in state.buttons.items():
                    if pressed and not baseline["buttons"].get(i, False):
                        self.awaiting_assign = None
                        self.capture_baseline = None
                        self._finish_target_assign(did, target_key, "buttons", str(i))
                        return
                # Check axis movement
                for i, value in state.axes.items():
                    base_val = baseline["axes"].get(i, 0.0)
                    if abs(value - base_val) >= 0.40:
                        self.awaiting_assign = None
                        self.capture_baseline = None
                        self._finish_target_assign(did, target_key, "axes", str(i))
                        return
                # Check hat
                for i, hat in state.hats.items():
                    if hat != (0, 0) and baseline["hats"].get(i, (0, 0)) == (0, 0):
                        self.awaiting_assign = None
                        self.capture_baseline = None
                        self._finish_target_assign(did, target_key, "hats", str(i))
                        return
        except Exception:
            pass

    def _finish_target_assign(self, device_id, target, group, source_idx):
        try:
            pipe = self.pipelines.get(device_id)
            if not pipe:
                return
            mappings = pipe["profile"].setdefault("mappings", {})

            # Remove previous bindings to this target
            for grp_name in ("buttons", "axes", "hats"):
                grp = mappings.setdefault(grp_name, {})
                for s, t in list(grp.items()):
                    if t == target or LEGACY_TO_STANDARD.get(t) == target:
                        grp[s] = "NONE"

            mappings.setdefault(group, {})[source_idx] = target
            self.profile_manager.save(pipe["profile_name"], pipe["profile"])
            pipe["engine"] = RemapEngine(pipe["profile"])
            self.refresh_remap_view()
            self.assign_status.setText(f"✓ Mapped {target} to {group[:-1].upper()} {source_idx}!")
        except Exception as e:
            print("Error assigning target:", e)

    def save_current_profile(self):
        try:
            did = self.remap_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe:
                return
            self.profile_manager.save(pipe["profile_name"], pipe["profile"])
            pipe["engine"] = RemapEngine(pipe["profile"])
            self.assign_status.setText(f"✓ Saved profile '{pipe['profile_name']}'.")
        except Exception:
            pass

    # ------------------------------------------------------------------
    # Live Tester Tab
    # ------------------------------------------------------------------
    def _build_tester_tab(self):
        tab = QWidget()
        layout = QVBoxLayout(tab)

        top = QHBoxLayout()
        self.tester_device_combo = QComboBox()
        self.tester_device_combo.currentIndexChanged.connect(self.reload_tester_profile)
        top.addWidget(QLabel("Controller:"))
        top.addWidget(self.tester_device_combo)

        self.reload_tester_btn = QPushButton("Reload Profile")
        self.reload_tester_btn.clicked.connect(self.reload_tester_profile)
        top.addWidget(self.reload_tester_btn)
        top.addStretch()
        layout.addLayout(top)

        grid = QGridLayout()
        btn_group = QGroupBox("Physical Buttons / Hats (DirectInput)")
        btn_layout = QVBoxLayout(btn_group)
        self.button_list_widget = QListWidget()
        btn_layout.addWidget(self.button_list_widget)

        axis_group = QGroupBox("Physical & Virtual Output (XInput)")
        axis_layout = QVBoxLayout(axis_group)
        self.axis_list_widget = QListWidget()
        axis_layout.addWidget(self.axis_list_widget)

        grid.addWidget(btn_group, 0, 0)
        grid.addWidget(axis_group, 0, 1)
        layout.addLayout(grid)

        self.tabs.addTab(tab, "Live Tester")

    def _refresh_tester(self):
        try:
            did = self.tester_device_combo.currentData()
            pipe = self.pipelines.get(did)
            self.button_list_widget.clear()
            self.axis_list_widget.clear()
            if not pipe:
                return
            state = pipe["controller"].state
            mappings = pipe["profile"].get("mappings", {})
            button_mappings = mappings.get("buttons", {})
            axis_mappings = mappings.get("axes", {})
            hat_mappings = mappings.get("hats", {})

            for idx, pressed in state.buttons.items():
                label = "PRESSED 🟢" if pressed else "released"
                target = button_mappings.get(str(idx), "unmapped")
                self.button_list_widget.addItem(f"Button {idx:<3} -> {target:<12} {label}")
            for idx, hat in state.hats.items():
                target = hat_mappings.get(str(idx), "unmapped")
                self.button_list_widget.addItem(f"POV {idx}      -> {target:<12} {hat}")
            for idx, val in state.axes.items():
                bar = "█" * int((val + 1) / 2 * 20)
                target = axis_mappings.get(str(idx), "unmapped")
                self.axis_list_widget.addItem(
                    f"Axis {idx:<2} -> {target:<12} {val:+.2f}  [{bar:<20}]"
                )
        except Exception:
            pass

    def reload_tester_profile(self):
        try:
            did = self.tester_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe:
                return
            profile = self.profile_manager.load(pipe["profile_name"], controller=pipe["controller"])
            pipe["profile"] = profile
            pipe["engine"] = RemapEngine(profile)
            self._refresh_tester()
        except Exception:
            pass

    # ------------------------------------------------------------------
    # Game Auto-Switching Tab
    # ------------------------------------------------------------------
    def _build_game_auto_tab(self):
        tab = QWidget()
        layout = QVBoxLayout(tab)

        group = QGroupBox("Per-Game Auto Profile Switching")
        g_layout = QVBoxLayout(group)

        info = QLabel(
            "GameFun monitors running game executables (`psutil`) and automatically loads "
            "the paired controller profile as soon as a game is launched."
        )
        info.setWordWrap(True)
        info.setStyleSheet("color: #a1a1aa; padding-bottom: 8px;")
        g_layout.addWidget(info)

        form = QHBoxLayout()
        form.addWidget(QLabel("Game EXE Name:"))
        self.game_exe_input = QLineEdit()
        self.game_exe_input.setPlaceholderText("e.g. fifa.exe, eldenring.exe")
        form.addWidget(self.game_exe_input)

        form.addWidget(QLabel("Target Profile:"))
        self.game_profile_combo = QComboBox()
        form.addWidget(self.game_profile_combo)

        add_btn = QPushButton("+ Add Game Rule")
        add_btn.clicked.connect(self.add_game_profile_rule)
        form.addWidget(add_btn)
        g_layout.addLayout(form)

        self.game_rules_list = QListWidget()
        g_layout.addWidget(self.game_rules_list)

        remove_btn = QPushButton("Remove Selected Rule")
        remove_btn.clicked.connect(self.remove_game_profile_rule)
        g_layout.addWidget(remove_btn)
        layout.addWidget(group)

        self.game_status_label = QLabel("● Game process watcher active")
        self.game_status_label.setStyleSheet("color: #4ade80; font-weight: bold;")
        layout.addWidget(self.game_status_label)

        self.tabs.addTab(tab, "Game Auto-Switching")
        self.refresh_game_rules_ui()

    def refresh_game_rules_ui(self):
        try:
            self.game_rules_list.clear()
            for exe_name, profile_name in self.game_profiles.items():
                self.game_rules_list.addItem(f"{exe_name}  ──>  {profile_name}")
        except Exception:
            pass

    def add_game_profile_rule(self):
        exe_name = self.game_exe_input.text().strip().lower()
        if not exe_name:
            QMessageBox.warning(self, "Input Error", "Please enter an EXE name (e.g. fifa.exe).")
            return
        if not exe_name.endswith(".exe"):
            exe_name += ".exe"

        profile_name = self.game_profile_combo.currentText()
        if not profile_name:
            QMessageBox.warning(self, "Selection Error", "Please select a target profile.")
            return

        self.game_profiles[exe_name] = profile_name
        self.profile_manager.save_game_profiles(self.game_profiles)
        self.game_watcher.game_profiles = self.game_profiles
        self.game_exe_input.clear()
        self.refresh_game_rules_ui()

    def remove_game_profile_rule(self):
        selected = self.game_rules_list.currentRow()
        if selected < 0:
            return
        item_text = self.game_rules_list.item(selected).text()
        exe_name = item_text.split("──>")[0].strip()
        if exe_name in self.game_profiles:
            del self.game_profiles[exe_name]
            self.profile_manager.save_game_profiles(self.game_profiles)
            self.game_watcher.game_profiles = self.game_profiles
            self.refresh_game_rules_ui()

    # ------------------------------------------------------------------
    # Diagnostics & Settings Tab
    # ------------------------------------------------------------------
    def _build_diagnostics_tab(self):
        tab = QWidget()
        layout = QVBoxLayout(tab)

        settings_group = QGroupBox("Performance & Options")
        s_layout = QHBoxLayout(settings_group)
        s_layout.addWidget(QLabel("Polling Rate:"))
        self.poll_rate_combo = QComboBox()
        self.poll_rate_combo.addItems(["125 Hz (8ms)", "250 Hz (4ms)", "500 Hz (2ms)"])
        self.poll_rate_combo.currentIndexChanged.connect(self.change_poll_rate)
        s_layout.addWidget(self.poll_rate_combo)
        s_layout.addStretch()
        layout.addWidget(settings_group)

        self.diag_table = QTableWidget(0, 2)
        self.diag_table.setHorizontalHeaderLabels(["Metric", "Value"])
        self.diag_table.horizontalHeader().setStretchLastSection(True)
        layout.addWidget(self.diag_table)
        self.tabs.addTab(tab, "Diagnostics & Settings")

    def change_poll_rate(self, idx):
        rates = [8, 4, 2]
        self.poll_interval_ms = rates[idx]
        self.timer.setInterval(self.poll_interval_ms)

    # ------------------------------------------------------------------
    # Theme & Rescan
    # ------------------------------------------------------------------
    def apply_theme(self):
        QApplication.instance().setStyleSheet(DARK_QSS if self.dark_mode else LIGHT_QSS)

    def toggle_theme(self):
        self.dark_mode = not self.dark_mode
        self.apply_theme()

    def rescan(self):
        try:
            controllers = self.input_manager.scan()
            self.controller_list.clear()
            self.tester_device_combo.clear()
            self.remap_device_combo.clear()

            active_ids = {c.device_id for c in controllers}
            for did in list(self.pipelines.keys()):
                if did not in active_ids:
                    try:
                        self.pipelines[did]["vpad"].reset()
                    except Exception:
                        pass
                    del self.pipelines[did]

            for c in controllers:
                item_text = f"[#{c.device_id}] {c.name}   CONNECTED   ({c.num_buttons} buttons, {c.num_axes} axes, {c.num_hats} hats)"
                self.controller_list.addItem(QListWidgetItem(item_text))
                self.tester_device_combo.addItem(f"#{c.device_id} — {c.name}", c.device_id)
                self.remap_device_combo.addItem(f"#{c.device_id} — {c.name}", c.device_id)

                if c.device_id not in self.pipelines:
                    profile_name = self._profile_name(c)
                    profile = self.profile_manager.load(profile_name, controller=c)
                    self.pipelines[c.device_id] = {
                        "controller": c,
                        "vpad": VirtualXbox360Pad(),
                        "engine": RemapEngine(profile),
                        "profile": profile,
                        "profile_name": profile_name,
                    }

            driver_ok = check_driver_available()
            if controllers:
                if driver_ok:
                    self.status_label.setText(f"● {len(controllers)} CONTROLLER(S) ACTIVE → VIRTUAL XBOX 360 OUTPUT ENABLED")
                    self.status_label.setStyleSheet("color: #4ade80; font-size: 14px; font-weight: bold;")
                else:
                    self.status_label.setText(f"● {len(controllers)} CONTROLLER(S) DETECTED (Click 'Install ViGEmBus Driver' above to enable XInput)")
                    self.status_label.setStyleSheet("color: #facc15; font-size: 14px; font-weight: bold;")
            else:
                self.status_label.setText("● NO CONTROLLER CONNECTED")
                self.status_label.setStyleSheet("color: #ef4444; font-size: 14px; font-weight: bold;")

            self.refresh_remap_view()
            self.refresh_profile_combos()
            self.update_driver_ui_status()
        except Exception as e:
            print("Rescan error:", e)

    @staticmethod
    def _profile_name(controller):
        identity = controller.guid or controller.name or "controller"
        identity = re.sub(r"[^A-Za-z0-9_.-]+", "_", identity).strip("_.")
        return f"controller_{identity or 'default'}"

    def refresh_profile_combos(self):
        try:
            self.game_profile_combo.clear()
            profiles = self.profile_manager.list_profiles()
            for p in profiles:
                self.game_profile_combo.addItem(p)
        except Exception:
            pass

    # ------------------------------------------------------------------
    # Main Loop Tick
    # ------------------------------------------------------------------
    def tick(self):
        try:
            if self.input_manager.pump_events():
                self.rescan()
                return

            states = self.input_manager.poll_all()

            for did, state in states.items():
                pipe = self.pipelines.get(did)
                if not pipe:
                    continue
                pipe["engine"].process(state, pipe["vpad"])

            curr_tab = self.tabs.currentIndex()
            if curr_tab == 1:  # Visual Mapper Tab
                self._update_live_glow_indicators(states)
            elif curr_tab == 2:  # Live Tester Tab
                self._refresh_tester()
            elif curr_tab == 4:  # Diagnostics Tab
                self._refresh_diagnostics()

            if self.awaiting_assign:
                self._check_assign_capture(states)

            self.game_watcher.check()
        except Exception:
            pass

    def _update_live_glow_indicators(self, states):
        try:
            did = self.remap_device_combo.currentData()
            pipe = self.pipelines.get(did)
            if not pipe or did not in states:
                return

            state = states[did]
            mappings = pipe["profile"].get("mappings", {})
            btn_maps = mappings.get("buttons", {})
            axis_maps = mappings.get("axes", {})
            hat_maps = mappings.get("hats", {})

            active_targets = set()

            for btn_idx, pressed in state.buttons.items():
                if pressed:
                    tgt = btn_maps.get(str(btn_idx))
                    if tgt:
                        active_targets.add(LEGACY_TO_STANDARD.get(tgt, tgt))

            for axis_idx, val in state.axes.items():
                if abs(val) >= 0.35:
                    tgt = axis_maps.get(str(axis_idx))
                    if tgt:
                        active_targets.add(LEGACY_TO_STANDARD.get(tgt, tgt))

            for hat_idx, hat in state.hats.items():
                hx, hy = hat
                if hy == 1: active_targets.add("DPAD_UP")
                if hy == -1: active_targets.add("DPAD_DOWN")
                if hx == -1: active_targets.add("DPAD_LEFT")
                if hx == 1: active_targets.add("DPAD_RIGHT")

            for target_key, widgets in self.mapping_card_widgets.items():
                card = widgets["card"]
                if target_key in active_targets:
                    card.setStyleSheet("background-color: #166534; border: 1px solid #4ade80; border-radius: 6px; padding: 4px;")
                else:
                    card.setStyleSheet("background-color: #27272a; border-radius: 6px; padding: 4px;")
        except Exception:
            pass

    def on_game_detected(self, detected):
        try:
            if detected:
                exe_name, profile_name = detected
                msg = f"Detected game '{exe_name}' -> Loaded profile '{profile_name}'"
                self.game_status_label.setText(f"● {msg}")
                self.tray_icon.showMessage("GameFun Auto-Profile Switch", msg, QSystemTrayIcon.Information, 3000)

                for did, pipe in self.pipelines.items():
                    if self.profile_manager.profiles_dir.joinpath(f"{profile_name}.json").exists():
                        p = self.profile_manager.load(profile_name)
                        pipe["profile"] = p
                        pipe["engine"] = RemapEngine(p)
                        pipe["profile_name"] = profile_name
                self.refresh_remap_view()
            else:
                self.game_status_label.setText("● Game process watcher active")
        except Exception:
            pass

    def _refresh_diagnostics(self):
        try:
            rows = []
            driver_ok = check_driver_available()
            for did, pipe in self.pipelines.items():
                c = pipe["controller"]
                rows.append((f"[#{did}] Joystick Name", c.name))
                rows.append((f"[#{did}] Profile", pipe.get("profile_name", "Default")))
                rows.append((f"[#{did}] Buttons / Axes / Hats", f"{c.num_buttons} / {c.num_axes} / {c.num_hats}"))
                rows.append((f"[#{did}] GUID", c.guid))
                rows.append((f"[#{did}] Polling Frequency", f"{c.poll_rate_hz:.0f} Hz"))
                rows.append((f"[#{did}] Virtual Output", "ACTIVE (Virtual Xbox 360)" if pipe["vpad"].available else "UNAVAILABLE"))
            rows.append(("ViGEmBus Driver", "Active & Ready" if driver_ok else "Not installed"))
            rows.append(("psutil Game Watcher", "Active" if PSUTIL_AVAILABLE else "Not available"))
            rows.append(("Autostart on Boot", "Enabled" if is_autostart_enabled() else "Disabled"))

            self.diag_table.setRowCount(len(rows))
            for r, (k, v) in enumerate(rows):
                self.diag_table.setItem(r, 0, QTableWidgetItem(str(k)))
                self.diag_table.setItem(r, 1, QTableWidgetItem(str(v)))
        except Exception:
            pass
