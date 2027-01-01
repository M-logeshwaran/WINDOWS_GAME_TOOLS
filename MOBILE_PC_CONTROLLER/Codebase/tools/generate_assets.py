"""
Generates unified NexusPad brand assets for both Android and Windows PC:
  - Supersampled liquid-glass logo PNG (512x512)
  - Windows multi-size ICO (16..256)
  - Android splash logo PNG & adaptive launcher foreground PNG
  - Original console-style stereo startup chime WAV (2.6s, 44.1kHz, 16-bit PCM)
"""

import math
import os
import wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PC_ASSETS = ROOT / "pc_app" / "assets"
ANDROID_DRAWABLE = ROOT / "android" / "app" / "src" / "main" / "res" / "drawable-nodpi"
ANDROID_RAW = ROOT / "android" / "app" / "src" / "main" / "res" / "raw"

for d in (PC_ASSETS, ANDROID_DRAWABLE, ANDROID_RAW):
    d.mkdir(parents=True, exist_ok=True)


def render_logo(size: int = 512, transparent_bg: bool = False) -> Image.Image:
    S = size * 4  # 4x supersampling for razor-sharp edges
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    cx, cy = S // 2, S // 2

    if not transparent_bg:
        # Rounded obsidian app badge
        pad = int(S * 0.04)
        rad = int(S * 0.22)
        draw.rounded_rectangle([pad, pad, S - pad, S - pad], radius=rad, fill=(9, 13, 24, 255))

        # Subtle radial aurora glow (emerald left -> cyan right)
        glow_l = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        gl = ImageDraw.Draw(glow_l)
        gl.ellipse([int(S * 0.06), int(S * 0.14), int(S * 0.66), int(S * 0.78)], fill=(34, 197, 94, 78))
        gl.ellipse([int(S * 0.34), int(S * 0.20), int(S * 0.94), int(S * 0.86)], fill=(56, 189, 248, 86))
        glow_l = glow_l.filter(ImageFilter.GaussianBlur(radius=int(S * 0.09)))
        img = Image.alpha_composite(img, glow_l)
        draw = ImageDraw.Draw(img)

        # Subtle glass outer rim (dark translucent, no harsh white edge)
        draw.rounded_rectangle([pad, pad, S - pad, S - pad], radius=rad, outline=(74, 222, 128, 70), width=int(S * 0.008))

    # Smooth gradient orbital ring (continuous segments, zero beading)
    ring_glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rg = ImageDraw.Draw(ring_glow)
    r_out = int(S * 0.365)
    steps = 360
    rw = int(S * 0.020)
    for i in range(steps):
        a0 = (i / steps) * 2.0 * math.pi
        a1 = ((i + 1.4) / steps) * 2.0 * math.pi
        t = (math.cos(a0 - 0.6) + 1.0) * 0.5
        col = (
            int(34 * (1 - t) + 56 * t),
            int(197 * (1 - t) + 189 * t),
            int(94 * (1 - t) + 248 * t),
            225,
        )
        p0 = (cx + math.cos(a0) * r_out, cy + math.sin(a0) * r_out)
        p1 = (cx + math.cos(a1) * r_out, cy + math.sin(a1) * r_out)
        rg.line([p0, p1], fill=col, width=rw)
    ring_blur = ring_glow.filter(ImageFilter.GaussianBlur(radius=int(S * 0.024)))
    img = Image.alpha_composite(img, ring_blur)
    img = Image.alpha_composite(img, ring_glow)

    # Smooth cubic Bezier controller silhouette (matches sleek flagship gamepad look)
    def bezier(p0, p1, p2, p3, n=48):
        out = []
        for i in range(n):
            u = i / float(n)
            v = 1 - u
            x = v**3*p0[0] + 3*v**2*u*p1[0] + 3*v*u**2*p2[0] + u**3*p3[0]
            y = v**3*p0[1] + 3*v**2*u*p1[1] + 3*v*u**2*p2[1] + u**3*p3[1]
            out.append((x * S, y * S))
        return out

    poly = (
        bezier((0.36, 0.385), (0.45, 0.375), (0.55, 0.375), (0.64, 0.385), 40)
        + bezier((0.64, 0.385), (0.76, 0.395), (0.81, 0.49), (0.825, 0.61), 48)
        + bezier((0.825, 0.61), (0.835, 0.70), (0.765, 0.745), (0.705, 0.695), 48)
        + bezier((0.705, 0.695), (0.665, 0.655), (0.635, 0.605), (0.59, 0.598), 32)
        + bezier((0.59, 0.598), (0.53, 0.592), (0.47, 0.592), (0.41, 0.598), 32)
        + bezier((0.41, 0.598), (0.365, 0.605), (0.335, 0.655), (0.295, 0.695), 32)
        + bezier((0.295, 0.695), (0.235, 0.745), (0.165, 0.70), (0.175, 0.61), 48)
        + bezier((0.175, 0.61), (0.19, 0.49), (0.24, 0.395), (0.36, 0.385), 48)
    )

    # Controller shadow/bloom
    body_glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bg = ImageDraw.Draw(body_glow)
    bg.polygon(poly, fill=(56, 189, 248, 88))
    body_glow = body_glow.filter(ImageFilter.GaussianBlur(radius=int(S * 0.032)))
    img = Image.alpha_composite(img, body_glow)

    # Crisp glass controller fill + smooth continuous gradient border
    body = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(body)
    bd.polygon(poly, fill=(18, 26, 42, 248))
    bw = int(S * 0.017)
    n_pts = len(poly)
    for idx in range(n_pts):
        p0 = poly[idx]
        p1 = poly[(idx + 1) % n_pts]
        t = p0[0] / float(S)
        col = (
            int(74 * (1 - t) + 56 * t),
            int(222 * (1 - t) + 189 * t),
            int(128 * (1 - t) + 248 * t),
            245,
        )
        bd.line([p0, p1], fill=col, width=bw, joint="curve")
    img = Image.alpha_composite(img, body)
    draw = ImageDraw.Draw(img)

    # Left D-pad (emerald tint)
    dx, dy = int(S * 0.325), int(S * 0.505)
    arm_l = int(S * 0.068)
    arm_w = int(S * 0.028)
    draw.rounded_rectangle([dx - arm_w, dy - arm_l, dx + arm_w, dy + arm_l], radius=int(S * 0.012), fill=(226, 232, 240, 245))
    draw.rounded_rectangle([dx - arm_l, dy - arm_w, dx + arm_l, dy + arm_w], radius=int(S * 0.012), fill=(226, 232, 240, 245))

    # Center lightbar / Nexus crest
    draw.rounded_rectangle([int(S * 0.43), int(S * 0.43), int(S * 0.57), int(S * 0.456)], radius=int(S * 0.012), fill=(56, 189, 248, 255))
    draw.rounded_rectangle([int(S * 0.455), int(S * 0.495), int(S * 0.545), int(S * 0.518)], radius=int(S * 0.010), fill=(74, 222, 128, 235))

    # Right 4 face dots (Xbox/PS iconic neon quartet)
    dot_r = int(S * 0.026)
    fx, fy = int(S * 0.675), int(S * 0.505)
    spread = int(S * 0.052)
    face_dots = [
        (fx, fy - spread, (250, 204, 21, 255)),   # Top (Y / Triangle)
        (fx + spread, fy, (248, 113, 113, 255)),  # Right (B / Circle)
        (fx - spread, fy, (56, 189, 248, 255)),   # Left (X / Square)
        (fx, fy + spread, (74, 222, 128, 255)),   # Bottom (A / Cross)
    ]
    for bx, by, col in face_dots:
        draw.ellipse([bx - dot_r, by - dot_r, bx + dot_r, by + dot_r], fill=col)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def generate_startup_chime(out_paths: list[Path], sr: int = 44100, duration: float = 2.6):
    """
    Synthesizes an original lush PS5-inspired console startup chime:
    deep warm sub pad + Cmaj9 harmonic swell + crystalline arpeggio shimmer.
    """
    t = np.linspace(0, duration, int(sr * duration), endpoint=False, dtype=np.float64)

    # Smooth ambient envelope
    env_pad = np.clip(t / 0.45, 0.0, 1.0) ** 1.6 * np.exp(-np.maximum(t - 0.55, 0.0) * 1.15)
    env_tail = np.clip((duration - t) / 0.45, 0.0, 1.0)

    # Warm stereo detuned pad (C3, G3, B3, D4, E4)
    freqs_l = [130.81, 196.00, 246.94, 293.66, 329.63]
    freqs_r = [130.61, 196.32, 246.60, 294.12, 330.15]
    gains = [0.34, 0.24, 0.16, 0.14, 0.12]

    left = np.zeros_like(t)
    right = np.zeros_like(t)
    for fl, fr, g in zip(freqs_l, freqs_r, gains):
        left += g * (np.sin(2 * np.pi * fl * t) + 0.18 * np.sin(2 * np.pi * fl * 2 * t)) * env_pad
        right += g * (np.sin(2 * np.pi * fr * t) + 0.18 * np.sin(2 * np.pi * fr * 2 * t)) * env_pad

    # Ethereal crystalline chime sparkle rising (G4 -> B4 -> D5 -> G5)
    chimes = [
        (0.18, 392.00, 0.16, 2.2),
        (0.36, 493.88, 0.18, 2.1),
        (0.54, 587.33, 0.20, 1.9),
        (0.76, 783.99, 0.22, 1.6),
        (1.02, 987.77, 0.14, 1.5),
    ]
    for onset, f, amp, decay in chimes:
        dt = np.maximum(t - onset, 0.0)
        mask = (t >= onset).astype(np.float64)
        c_env = mask * np.clip(dt / 0.018, 0.0, 1.0) * np.exp(-dt * decay)
        tone = amp * (
            np.sin(2 * np.pi * f * dt)
            + 0.35 * np.sin(2 * np.pi * f * 2.0 * dt) * np.exp(-dt * 2.5)
            + 0.12 * np.sin(2 * np.pi * f * 3.0 * dt) * np.exp(-dt * 4.0)
        ) * c_env
        pan = 0.5 + 0.32 * math.sin(onset * 5.0)
        left += tone * (1.0 - pan * 0.65)
        right += tone * (0.35 + pan * 0.65)

    # Subtle sub-bass pulse on initial bloom
    sub_env = np.clip(t / 0.12, 0.0, 1.0) * np.exp(-t * 1.9)
    sub = 0.28 * np.sin(2 * np.pi * 65.41 * t) * sub_env
    left = (left + sub) * env_tail
    right = (right + sub) * env_tail

    # Soft normalize to -3 dBFS
    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    scale = 0.72 / peak
    pcm_l = np.clip(left * scale * 32767.0, -32767, 32767).astype(np.int16)
    pcm_r = np.clip(right * scale * 32767.0, -32767, 32767).astype(np.int16)

    interleaved = np.empty(pcm_l.size * 2, dtype=np.int16)
    interleaved[0::2] = pcm_l
    interleaved[1::2] = pcm_r

    for p in out_paths:
        with wave.open(str(p), "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(interleaved.tobytes())
        print(f"Wrote chime: {p} ({p.stat().st_size // 1024} KB)")


def main():
    logo_full = render_logo(512, transparent_bg=False)
    logo_trans = render_logo(512, transparent_bg=True)

    # PC assets
    logo_full.save(PC_ASSETS / "nexuspad.png", "PNG")
    logo_full.save(
        PC_ASSETS / "nexuspad.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Wrote PC logo & ico in {PC_ASSETS}")

    # Android assets
    logo_trans.save(ANDROID_DRAWABLE / "nexuspad_logo.png", "PNG")
    # Save badge PNG for adaptive icon foreground / mipmap fallback
    logo_full.resize((192, 192), Image.Resampling.LANCZOS).save(ANDROID_DRAWABLE / "nexuspad_badge.png", "PNG")
    print(f"Wrote Android logo PNGs in {ANDROID_DRAWABLE}")

    # Startup chime WAV for both PC and Android
    generate_startup_chime([
        PC_ASSETS / "startup_chime.wav",
        ANDROID_RAW / "startup_chime.wav",
    ])


if __name__ == "__main__":
    main()
