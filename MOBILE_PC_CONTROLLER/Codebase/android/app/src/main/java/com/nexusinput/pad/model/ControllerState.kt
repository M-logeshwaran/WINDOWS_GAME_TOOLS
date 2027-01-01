package com.nexusinput.pad.model

/**
 * Controller skin/protocol mode.
 * Mirrors nexus_input conventions: Xbox Series X|S & PS5 DualSense.
 */
enum class ControllerMode(val wireId: Int, val displayName: String) {
    XBOX(0, "Xbox"),
    PS5(1, "PS5")
}

/**
 * Unified button bit definitions shared across:
 *  - Internal Android input state
 *  - Bluetooth HID Gamepad Report (bits 0..15)
 *  - Wi-Fi UDP binary protocol (uint32 bitmask, bits 0..18)
 *  - Windows ViGEm receiver (VX360Gamepad / VDS4Gamepad)
 */
object GameButtons {
    const val A_CROSS = 1 shl 0
    const val B_CIRCLE = 1 shl 1
    const val X_SQUARE = 1 shl 2
    const val Y_TRIANGLE = 1 shl 3
    const val LB_L1 = 1 shl 4
    const val RB_R1 = 1 shl 5
    const val BACK_CREATE = 1 shl 6      // Xbox View / Back  | PS5 Create / Share
    const val START_OPTIONS = 1 shl 7    // Xbox Menu / Start | PS5 Options
    const val GUIDE_PS = 1 shl 8         // Xbox Guide        | PS5 Home
    const val L3 = 1 shl 9
    const val R3 = 1 shl 10
    const val SHARE_TOUCHPAD = 1 shl 11  // Xbox Share        | PS5 Touchpad Click
    const val MUTE_EXTRA = 1 shl 12      // PS5 Mic Mute      | Xbox Custom
    const val LT_L2_CLICK = 1 shl 13     // Digital trigger threshold
    const val RT_R2_CLICK = 1 shl 14     // Digital trigger threshold
    const val DPAD_UP = 1 shl 15
    const val DPAD_DOWN = 1 shl 16
    const val DPAD_LEFT = 1 shl 17
    const val DPAD_RIGHT = 1 shl 18

    data class ButtonOption(
        val bit: Int,
        val xboxLabel: String,
        val ps5Label: String,
        val key: String
    )

    val ALL_OPTIONS: List<ButtonOption> = listOf(
        ButtonOption(A_CROSS, "A", "✕ Cross", "CROSS"),
        ButtonOption(B_CIRCLE, "B", "○ Circle", "CIRCLE"),
        ButtonOption(X_SQUARE, "X", "□ Square", "SQUARE"),
        ButtonOption(Y_TRIANGLE, "Y", "△ Triangle", "TRIANGLE"),
        ButtonOption(LB_L1, "LB", "L1", "L1"),
        ButtonOption(RB_R1, "RB", "R1", "R1"),
        ButtonOption(LT_L2_CLICK, "LT (Trigger)", "L2 (Trigger)", "L2"),
        ButtonOption(RT_R2_CLICK, "RT (Trigger)", "R2 (Trigger)", "R2"),
        ButtonOption(L3, "L3", "L3", "L3"),
        ButtonOption(R3, "R3", "R3", "R3"),
        ButtonOption(BACK_CREATE, "View", "Create", "SHARE"),
        ButtonOption(START_OPTIONS, "Menu", "Options", "OPTIONS"),
        ButtonOption(GUIDE_PS, "Xbox", "PS", "PS"),
        ButtonOption(SHARE_TOUCHPAD, "Share", "Touchpad", "TOUCHPAD"),
        ButtonOption(MUTE_EXTRA, "Extra", "Mute", "MUTE"),
        ButtonOption(DPAD_UP, "D-Pad Up", "D-Pad Up", "DPAD_UP"),
        ButtonOption(DPAD_DOWN, "D-Pad Down", "D-Pad Down", "DPAD_DOWN"),
        ButtonOption(DPAD_LEFT, "D-Pad Left", "D-Pad Left", "DPAD_LEFT"),
        ButtonOption(DPAD_RIGHT, "D-Pad Right", "D-Pad Right", "DPAD_RIGHT")
    )

    fun labelFor(bit: Int, mode: ControllerMode): String {
        val opt = ALL_OPTIONS.firstOrNull { it.bit == bit } ?: return "?"
        return if (mode == ControllerMode.XBOX) opt.xboxLabel else opt.ps5Label
    }

    /**
     * Converts DPAD bits into standard HID 4-bit hat switch value:
     * 0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW, 8=Null/Center
     */
    fun toHidHat(buttons: Int): Int {
        val up = (buttons and DPAD_UP) != 0
        val down = (buttons and DPAD_DOWN) != 0
        val left = (buttons and DPAD_LEFT) != 0
        val right = (buttons and DPAD_RIGHT) != 0
        return when {
            up && right -> 1
            down && right -> 3
            down && left -> 5
            up && left -> 7
            up -> 0
            right -> 2
            down -> 4
            left -> 6
            else -> 8
        }
    }

    /**
     * Maps unified uint32 bitmask -> compact 16-bit HID button mask (buttons 1..16).
     */
    fun toHidButtons16(buttons: Int): Int {
        var out = 0
        if ((buttons and A_CROSS) != 0) out = out or (1 shl 0)
        if ((buttons and B_CIRCLE) != 0) out = out or (1 shl 1)
        if ((buttons and X_SQUARE) != 0) out = out or (1 shl 2)
        if ((buttons and Y_TRIANGLE) != 0) out = out or (1 shl 3)
        if ((buttons and LB_L1) != 0) out = out or (1 shl 4)
        if ((buttons and RB_R1) != 0) out = out or (1 shl 5)
        if ((buttons and LT_L2_CLICK) != 0) out = out or (1 shl 6)
        if ((buttons and RT_R2_CLICK) != 0) out = out or (1 shl 7)
        if ((buttons and BACK_CREATE) != 0) out = out or (1 shl 8)
        if ((buttons and START_OPTIONS) != 0) out = out or (1 shl 9)
        if ((buttons and L3) != 0) out = out or (1 shl 10)
        if ((buttons and R3) != 0) out = out or (1 shl 11)
        if ((buttons and GUIDE_PS) != 0) out = out or (1 shl 12)
        if ((buttons and SHARE_TOUCHPAD) != 0) out = out or (1 shl 13)
        if ((buttons and MUTE_EXTRA) != 0) out = out or (1 shl 14)
        return out
    }
}

/**
 * Immutable zero-cost snapshot sent over Bluetooth HID and Wi-Fi UDP.
 * Stick convention: +X = right, +Y = UP (-32767..+32767).
 * Trigger convention: 0..255 analog pressure.
 */
data class GamepadSnapshot(
    val mode: ControllerMode = ControllerMode.XBOX,
    val buttons: Int = 0,
    val lt: Int = 0,
    val rt: Int = 0,
    val lx: Short = 0,
    val ly: Short = 0,
    val rx: Short = 0,
    val ry: Short = 0
) {
    fun sameInputAs(other: GamepadSnapshot): Boolean {
        return mode == other.mode &&
            buttons == other.buttons &&
            lt == other.lt &&
            rt == other.rt &&
            lx == other.lx &&
            ly == other.ly &&
            rx == other.rx &&
            ry == other.ry
    }
}
