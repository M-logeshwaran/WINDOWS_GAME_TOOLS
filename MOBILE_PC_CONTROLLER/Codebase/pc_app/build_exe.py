"""
Builds a slim standalone Windows desktop executable (< 25 MB):
  releases/NexusPad-PC-v3.3.exe

Drops unused PyQt5/Qt binaries (software OpenGL, QML/QtQuick, ANGLE/GLES,
QtNetwork, QtDBus, non-Windows platform plugins, unused image format plugins,
translations) while preserving 100% of NexusPad functionality.
"""

from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
PC_APP = ROOT / "pc_app"
RELEASES = ROOT / "releases"
RELEASES.mkdir(parents=True, exist_ok=True)

APP_NAME = sys.argv[1] if len(sys.argv) > 1 else "NexusPad-PC-v3.3"

# Substrings (lowercase, forward slashes) of unused PyQt5/Qt binaries to strip
DROP_SUBSTRINGS = (
    "opengl32sw.dll",
    "d3dcompiler_47.dll",
    "libglesv2.dll",
    "libegl.dll",
    "qt5quick",
    "qt5qml",
    "qt5network",
    "qt5dbus",
    "qt5svg",
    "qt5websockets",
    "qt5bluetooth",
    "qt5sql",
    "qt5xml",
    "qt5test",
    "qt5printsupport",
    "qminimal.dll",
    "qoffscreen.dll",
    "qwebgl.dll",
    "qwebp.dll",
    "qtiff.dll",
    "qjpeg.dll",
    "qgif.dll",
    "qsvg.dll",
    "qt5/translations/",
    "qt5\\translations\\",
    "vigem\\install\\x86\\",
    "vigem/install/x86/",
)

SPEC_TEMPLATE = f'''# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_all

datas = [(r"{PC_APP / 'assets'}", "assets")]
binaries = []
hiddenimports = ["vgamepad"]
tmp_ret = collect_all("vgamepad")
datas += tmp_ret[0]
binaries += tmp_ret[1]
hiddenimports += tmp_ret[2]

def _keep(entry):
    name = entry[0].lower().replace("\\\\", "/")
    return not any(tok in name for tok in {DROP_SUBSTRINGS!r})

a = Analysis(
    [r"{PC_APP / 'main.py'}"],
    pathex=[r"{PC_APP}"],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={{}},
    runtime_hooks=[],
    excludes=[
        "tkinter", "unittest", "pydoc", "doctest", "pdb", "ssl", "http",
        "urllib", "email", "xml", "xmlrpc", "sqlite3", "multiprocessing",
        "PyQt5.QtQml", "PyQt5.QtQuick", "PyQt5.QtNetwork", "PyQt5.QtOpenGL",
        "PyQt5.QtSql", "PyQt5.QtSvg", "PyQt5.QtTest", "PyQt5.QtXml",
        "PyQt5.QtPrintSupport", "PyQt5.QtDBus",
    ],
    noarchive=False,
    optimize=2,
)

a.binaries = [b for b in a.binaries if _keep(b)]
a.datas = [d for d in a.datas if _keep(d)]

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="{APP_NAME}",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=[r"{PC_APP / 'assets' / 'nexuspad.ico'}"],
)
'''


def main():
    spec_path = PC_APP / f"{APP_NAME}.spec"
    spec_path.write_text(SPEC_TEMPLATE, encoding="utf-8")
    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--distpath", str(RELEASES),
        "--workpath", str(PC_APP / "build"),
        str(spec_path),
    ]
    print("Running:", " ".join(cmd))
    res = subprocess.run(cmd, cwd=str(PC_APP))
    if res.returncode != 0:
        sys.exit(res.returncode)
    exe = RELEASES / f"{APP_NAME}.exe"
    mb = exe.stat().st_size / (1024 * 1024)
    print(f"SUCCESS: {exe} ({mb:.2f} MB)")


if __name__ == "__main__":
    main()
