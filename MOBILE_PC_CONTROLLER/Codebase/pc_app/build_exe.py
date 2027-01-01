"""
Builds standalone Windows desktop executable: releases/NexusPad-PC.exe
"""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PC_APP = ROOT / "pc_app"
RELEASES = ROOT / "releases"
RELEASES.mkdir(parents=True, exist_ok=True)


def main():
    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--windowed",
        "--name", "NexusPad-PC",
        "--icon", str(PC_APP / "assets" / "nexuspad.ico"),
        "--add-data", f"{PC_APP / 'assets'};assets",
        "--hidden-import", "vgamepad",
        "--collect-all", "vgamepad",
        "--distpath", str(RELEASES),
        "--workpath", str(PC_APP / "build"),
        "--specpath", str(PC_APP),
        str(PC_APP / "main.py"),
    ]
    print("Running:", " ".join(cmd))
    res = subprocess.run(cmd, cwd=str(PC_APP))
    if res.returncode != 0:
        sys.exit(res.returncode)
    exe = RELEASES / "NexusPad-PC.exe"
    print(f"SUCCESS: {exe} ({exe.stat().st_size / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    main()
