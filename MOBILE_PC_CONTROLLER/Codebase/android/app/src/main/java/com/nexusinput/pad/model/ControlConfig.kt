package com.nexusinput.pad.model

enum class ControlType {
    BUTTON,
    TRIGGER,
    STICK_LEFT,
    STICK_RIGHT,
    DPAD,
    TOUCHPAD
}

enum class ControlShape {
    CIRCLE,
    PILL,
    BUMPER,
    TRIGGER,
    ROUND_RECT,
    SYSTEM_ORB
}

/**
 * Single configurable element on the liquid-glass gamepad canvas.
 * Uses normalized screen coordinates (0f..1f) so layouts stay crisp across any phone size.
 */
data class ControlConfig(
    val id: String,
    val type: ControlType,
    var shape: ControlShape = ControlShape.CIRCLE,
    var x: Float,
    var y: Float,
    var widthRatio: Float = 0.085f,     // fraction of screen height-relative unit (min dimension)
    var heightRatio: Float = 0.085f,
    var scale: Float = 1.0f,
    var label: String = "",
    var actions: MutableList<Int> = mutableListOf(), // single button or multi-button combo macro
    var accentHex: String? = null,      // optional override color (e.g. "#4ADE80")
    var turboEnabled: Boolean = false,
    var turboHz: Int = 15,
    var toggleMode: Boolean = false,
    var analogSlide: Boolean = true,    // for triggers: vertical slide for 0..255 analog
    var isCustom: Boolean = false,
    var visible: Boolean = true,
    var isLeftTrigger: Boolean = false,
    var isRightTrigger: Boolean = false,
    var glyphType: String = ""          // "CROSS", "CIRCLE", "SQUARE", "TRIANGLE", "XBOX", "PS", "VIEW", "MENU", "SHARE", "MUTE", ""
) {
    fun actionMask(): Int {
        var mask = 0
        for (bit in actions) mask = mask or bit
        return mask
    }

    fun copyMutable(): ControlConfig = copy(actions = actions.toMutableList())
}
