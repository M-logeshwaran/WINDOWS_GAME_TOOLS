package com.nexusinput.pad.ui

import android.graphics.Color
import com.nexusinput.pad.model.ControllerMode

data class ThemePalette(
    val mode: ControllerMode,
    val bgCenter: Int,
    val bgEdge: Int,
    val accent: Int,
    val accentBright: Int,
    val accentGlow: Int,
    val glassFillTop: Int,
    val glassFillBottom: Int,
    val glassStroke: Int,
    val glassHighlight: Int,
    val textPrimary: Int,
    val textSecondary: Int,
    val secondaryGlow: Int,
    val danger: Int
)

/**
 * Shared UI Design System tokens:
 *   bg #0B0E17 | cards #161B2B | border #2A3350 | text #F2F4FF | muted #9AA3C0
 *   cyan #5EE7FF | violet #7C5CFF
 */
object ThemePalettes {

    val BG = Color.parseColor("#0B0E17")
    val CARD = Color.parseColor("#161B2B")
    val BORDER = Color.parseColor("#2A3350")
    val TEXT = Color.parseColor("#F2F4FF")
    val MUTED = Color.parseColor("#9AA3C0")
    val CYAN = Color.parseColor("#5EE7FF")
    val VIOLET = Color.parseColor("#7C5CFF")

    val XBOX = ThemePalette(
        mode = ControllerMode.XBOX,
        bgCenter = Color.parseColor("#121728"),
        bgEdge = BG,
        accent = CYAN,
        accentBright = CYAN,
        accentGlow = Color.parseColor("#305EE7FF"),
        glassFillTop = Color.parseColor("#441C2338"),
        glassFillBottom = Color.parseColor("#66121726"),
        glassStroke = BORDER,
        glassHighlight = Color.parseColor("#22FFFFFF"),
        textPrimary = TEXT,
        textSecondary = MUTED,
        secondaryGlow = Color.parseColor("#1E7C5CFF"),
        danger = Color.parseColor("#FF8AA0")
    )

    val PS5 = ThemePalette(
        mode = ControllerMode.PS5,
        bgCenter = Color.parseColor("#14172B"),
        bgEdge = BG,
        accent = VIOLET,
        accentBright = CYAN,
        accentGlow = Color.parseColor("#347C5CFF"),
        glassFillTop = Color.parseColor("#441F233D"),
        glassFillBottom = Color.parseColor("#66131729"),
        glassStroke = BORDER,
        glassHighlight = Color.parseColor("#26FFFFFF"),
        textPrimary = TEXT,
        textSecondary = MUTED,
        secondaryGlow = Color.parseColor("#225EE7FF"),
        danger = Color.parseColor("#FF8AA0")
    )

    val PLAYER_COLORS = intArrayOf(
        CYAN,                          // P1 Cyan
        VIOLET,                        // P2 Violet
        Color.parseColor("#F5C451"),   // P3 Amber
        Color.parseColor("#34D399")    // P4 Emerald
    )

    fun playerColor(slot: Int): Int {
        return if (slot in 1..4) PLAYER_COLORS[slot - 1] else CYAN
    }

    fun forMode(mode: ControllerMode): ThemePalette = if (mode == ControllerMode.XBOX) XBOX else PS5

    fun withAlpha(color: Int, alpha: Int): Int {
        val a = alpha.coerceIn(0, 255)
        return (a shl 24) or (color and 0x00FFFFFF)
    }

    fun parseColorSafe(hex: String?, fallback: Int): Int {
        if (hex.isNullOrBlank()) return fallback
        return runCatching { Color.parseColor(hex) }.getOrDefault(fallback)
    }
}
