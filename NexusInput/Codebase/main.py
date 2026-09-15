"""
GameFun — Universal DInput to XInput Bridge
Entry point with crash protection.
"""

import sys
import os
import traceback
from pathlib import Path
from PyQt5.QtWidgets import QApplication, QMessageBox

if getattr(sys, 'frozen', False):
    APP_DIR = Path(sys.executable).parent
else:
    APP_DIR = Path(__file__).parent


def log_and_show_exception(exc_type, exc_value, exc_tb):
    err_text = "".join(traceback.format_exception(exc_type, exc_value, exc_tb))
    log_path = APP_DIR / "gamefun_error.log"
    try:
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(f"\n--- Error: {err_text}\n")
    except Exception:
        pass
    try:
        QMessageBox.critical(None, "GameFun Error", f"GameFun encountered an error:\n\n{exc_value}\n\nDetails saved to gamefun_error.log")
    except Exception:
        pass
    sys.__excepthook__(exc_type, exc_value, exc_tb)


sys.excepthook = log_and_show_exception


def main():
    app = QApplication(sys.argv)
    app.setApplicationName("GameFun")
    app.setOrganizationName("GameFun")
    app.setQuitOnLastWindowClosed(False)

    from gui import MainWindow
    window = MainWindow()

    if "--minimized" not in sys.argv:
        window.show()
        window.raise_()
        window.activateWindow()

    sys.exit(app.exec_())


if __name__ == "__main__":
    main()
