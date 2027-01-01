package com.nexusinput.pad.model

data class AppSettings(
    var mode: ControllerMode = ControllerMode.XBOX,
    var deadzone: Float = 0.08f,                // matches nexus_input default
    var leftStickSensitivity: Float = 1.0f,     // 0.5x .. 2.0x
    var rightStickSensitivity: Float = 1.0f,    // 0.5x .. 2.0x
    var triggerPressureEnabled: Boolean = true, // ON = analog % pressure, OFF = instant digital button
    var floatingStick: Boolean = false,
    var doubleTapStickClick: Boolean = true,
    var vibrationEnabled: Boolean = true,       // master vibration ON/OFF switch
    var hapticStrength: Float = 0.7f,           // 0 = soft, 1 = crisp max
    var startupSoundEnabled: Boolean = true,    // console-style startup chime
    var controlsOpacity: Float = 0.92f,
    var pollingRateHz: Int = 120,               // 60 or 120 Hz
    var keepScreenOn: Boolean = true,
    var snapToGrid: Boolean = false,            // freeform pixel drag by default!
    var wifiHost: String = "",
    var wifiPort: Int = 42420,
    var bluetoothEnabled: Boolean = true,
    var wifiEnabled: Boolean = true,
    var hudCollapsed: Boolean = false
)

/**
 * Factory for authentic ergonomic Xbox Series X|S and PS5 DualSense layouts.
 * Every button on a real controller is included out-of-the-box.
 */
object DefaultLayouts {

    fun forMode(mode: ControllerMode): MutableList<ControlConfig> {
        return when (mode) {
            ControllerMode.XBOX -> xboxLayout()
            ControllerMode.PS5 -> ps5Layout()
        }
    }

    /**
     * Xbox Series X|S Layout:
     *  - Asymmetric sticks (Left stick upper-left, D-Pad lower-left, ABXY right, Right stick lower-right)
     *  - LT / RT analog triggers + LB / RB curved bumpers
     *  - View, Xbox Guide orb, Share, Menu
     *  - Dedicated L3 / R3 click pills (plus stick double-tap option)
     */
    fun xboxLayout(): MutableList<ControlConfig> = mutableListOf(
        // Top Triggers (LT / RT)
        ControlConfig(
            id = "lt", type = ControlType.TRIGGER, shape = ControlShape.TRIGGER,
            x = 0.125f, y = 0.175f, widthRatio = 0.34f, heightRatio = 0.155f,
            label = "LT", actions = mutableListOf(GameButtons.LT_L2_CLICK),
            isLeftTrigger = true, analogSlide = true
        ),
        ControlConfig(
            id = "rt", type = ControlType.TRIGGER, shape = ControlShape.TRIGGER,
            x = 0.875f, y = 0.175f, widthRatio = 0.34f, heightRatio = 0.155f,
            label = "RT", actions = mutableListOf(GameButtons.RT_R2_CLICK),
            isRightTrigger = true, analogSlide = true
        ),
        // Bumpers (LB / RB)
        ControlConfig(
            id = "lb", type = ControlType.BUTTON, shape = ControlShape.BUMPER,
            x = 0.135f, y = 0.315f, widthRatio = 0.28f, heightRatio = 0.115f,
            label = "LB", actions = mutableListOf(GameButtons.LB_L1)
        ),
        ControlConfig(
            id = "rb", type = ControlType.BUTTON, shape = ControlShape.BUMPER,
            x = 0.865f, y = 0.315f, widthRatio = 0.28f, heightRatio = 0.115f,
            label = "RB", actions = mutableListOf(GameButtons.RB_R1)
        ),
        // Left Stick (upper-left asymmetric)
        ControlConfig(
            id = "stick_left", type = ControlType.STICK_LEFT, shape = ControlShape.CIRCLE,
            x = 0.145f, y = 0.56f, widthRatio = 0.34f, heightRatio = 0.34f,
            label = "LS"
        ),
        // D-Pad (lower-left inner)
        ControlConfig(
            id = "dpad", type = ControlType.DPAD, shape = ControlShape.CIRCLE,
            x = 0.315f, y = 0.775f, widthRatio = 0.31f, heightRatio = 0.31f,
            label = "D-PAD"
        ),
        // Right Stick (lower-right inner)
        ControlConfig(
            id = "stick_right", type = ControlType.STICK_RIGHT, shape = ControlShape.CIRCLE,
            x = 0.685f, y = 0.775f, widthRatio = 0.34f, heightRatio = 0.34f,
            label = "RS"
        ),
        // ABXY Face Buttons (authentic Xbox colors)
        ControlConfig(
            id = "btn_y", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.855f, y = 0.445f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "Y", actions = mutableListOf(GameButtons.Y_TRIANGLE), accentHex = "#FACC15"
        ),
        ControlConfig(
            id = "btn_x", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.785f, y = 0.555f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "X", actions = mutableListOf(GameButtons.X_SQUARE), accentHex = "#38BDF8"
        ),
        ControlConfig(
            id = "btn_b", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.925f, y = 0.555f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "B", actions = mutableListOf(GameButtons.B_CIRCLE), accentHex = "#F87171"
        ),
        ControlConfig(
            id = "btn_a", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.855f, y = 0.665f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "A", actions = mutableListOf(GameButtons.A_CROSS), accentHex = "#4ADE80"
        ),
        // Center System Cluster (Xbox Guide, View, Menu, Share)
        ControlConfig(
            id = "guide", type = ControlType.BUTTON, shape = ControlShape.SYSTEM_ORB,
            x = 0.50f, y = 0.35f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "XBOX", actions = mutableListOf(GameButtons.GUIDE_PS),
            accentHex = "#4ADE80", glyphType = "XBOX"
        ),
        ControlConfig(
            id = "back", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.415f, y = 0.46f, widthRatio = 0.135f, heightRatio = 0.088f,
            label = "VIEW", actions = mutableListOf(GameButtons.BACK_CREATE), glyphType = "VIEW"
        ),
        ControlConfig(
            id = "start", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.585f, y = 0.46f, widthRatio = 0.135f, heightRatio = 0.088f,
            label = "MENU", actions = mutableListOf(GameButtons.START_OPTIONS), glyphType = "MENU"
        ),
        ControlConfig(
            id = "share", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.50f, y = 0.56f, widthRatio = 0.13f, heightRatio = 0.08f,
            label = "SHARE", actions = mutableListOf(GameButtons.SHARE_TOUCHPAD), glyphType = "SHARE"
        ),
        // Dedicated L3 / R3 Click Buttons
        ControlConfig(
            id = "l3", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.275f, y = 0.385f, widthRatio = 0.13f, heightRatio = 0.09f,
            label = "L3", actions = mutableListOf(GameButtons.L3)
        ),
        ControlConfig(
            id = "r3", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.725f, y = 0.385f, widthRatio = 0.13f, heightRatio = 0.09f,
            label = "R3", actions = mutableListOf(GameButtons.R3)
        )
    )

    /**
     * PS5 DualSense Layout:
     *  - Symmetric sticks (lower-center-left & lower-center-right)
     *  - D-Pad upper-left, Face Shapes (△ ○ ✕ □) upper-right
     *  - L2 / R2 adaptive-style analog triggers + L1 / R1 bumpers
     *  - Interactive Touchpad slab, Create, Options, PS button, Mic Mute bar
     *  - Dedicated L3 / R3 click pills
     */
    fun ps5Layout(): MutableList<ControlConfig> = mutableListOf(
        // Top Triggers (L2 / R2)
        ControlConfig(
            id = "l2", type = ControlType.TRIGGER, shape = ControlShape.TRIGGER,
            x = 0.125f, y = 0.175f, widthRatio = 0.34f, heightRatio = 0.155f,
            label = "L2", actions = mutableListOf(GameButtons.LT_L2_CLICK),
            isLeftTrigger = true, analogSlide = true
        ),
        ControlConfig(
            id = "r2", type = ControlType.TRIGGER, shape = ControlShape.TRIGGER,
            x = 0.875f, y = 0.175f, widthRatio = 0.34f, heightRatio = 0.155f,
            label = "R2", actions = mutableListOf(GameButtons.RT_R2_CLICK),
            isRightTrigger = true, analogSlide = true
        ),
        // Bumpers (L1 / R1)
        ControlConfig(
            id = "l1", type = ControlType.BUTTON, shape = ControlShape.BUMPER,
            x = 0.135f, y = 0.315f, widthRatio = 0.28f, heightRatio = 0.115f,
            label = "L1", actions = mutableListOf(GameButtons.LB_L1)
        ),
        ControlConfig(
            id = "r1", type = ControlType.BUTTON, shape = ControlShape.BUMPER,
            x = 0.865f, y = 0.315f, widthRatio = 0.28f, heightRatio = 0.115f,
            label = "R1", actions = mutableListOf(GameButtons.RB_R1)
        ),
        // D-Pad (upper-left)
        ControlConfig(
            id = "dpad", type = ControlType.DPAD, shape = ControlShape.CIRCLE,
            x = 0.145f, y = 0.55f, widthRatio = 0.32f, heightRatio = 0.32f,
            label = "D-PAD"
        ),
        // Face Shapes (△ ○ ✕ □ with iconic Sony accent colors)
        ControlConfig(
            id = "btn_triangle", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.855f, y = 0.445f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "△", actions = mutableListOf(GameButtons.Y_TRIANGLE),
            accentHex = "#2DD4BF", glyphType = "TRIANGLE"
        ),
        ControlConfig(
            id = "btn_square", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.785f, y = 0.555f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "□", actions = mutableListOf(GameButtons.X_SQUARE),
            accentHex = "#E879F9", glyphType = "SQUARE"
        ),
        ControlConfig(
            id = "btn_circle", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.925f, y = 0.555f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "○", actions = mutableListOf(GameButtons.B_CIRCLE),
            accentHex = "#FB7185", glyphType = "CIRCLE"
        ),
        ControlConfig(
            id = "btn_cross", type = ControlType.BUTTON, shape = ControlShape.CIRCLE,
            x = 0.855f, y = 0.665f, widthRatio = 0.145f, heightRatio = 0.145f,
            label = "✕", actions = mutableListOf(GameButtons.A_CROSS),
            accentHex = "#60A5FA", glyphType = "CROSS"
        ),
        // Symmetric Analog Sticks (lower center-left & center-right)
        ControlConfig(
            id = "stick_left", type = ControlType.STICK_LEFT, shape = ControlShape.CIRCLE,
            x = 0.325f, y = 0.775f, widthRatio = 0.34f, heightRatio = 0.34f,
            label = "L"
        ),
        ControlConfig(
            id = "stick_right", type = ControlType.STICK_RIGHT, shape = ControlShape.CIRCLE,
            x = 0.675f, y = 0.775f, widthRatio = 0.34f, heightRatio = 0.34f,
            label = "R"
        ),
        // DualSense Touchpad Slab
        ControlConfig(
            id = "touchpad", type = ControlType.TOUCHPAD, shape = ControlShape.ROUND_RECT,
            x = 0.50f, y = 0.325f, widthRatio = 0.44f, heightRatio = 0.19f,
            label = "TOUCHPAD", actions = mutableListOf(GameButtons.SHARE_TOUCHPAD)
        ),
        // Create & Options
        ControlConfig(
            id = "create", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.335f, y = 0.34f, widthRatio = 0.14f, heightRatio = 0.088f,
            label = "CREATE", actions = mutableListOf(GameButtons.BACK_CREATE), glyphType = "SHARE"
        ),
        ControlConfig(
            id = "options", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.665f, y = 0.34f, widthRatio = 0.14f, heightRatio = 0.088f,
            label = "OPTIONS", actions = mutableListOf(GameButtons.START_OPTIONS), glyphType = "MENU"
        ),
        // PS Button + Mute Bar
        ControlConfig(
            id = "ps", type = ControlType.BUTTON, shape = ControlShape.SYSTEM_ORB,
            x = 0.50f, y = 0.54f, widthRatio = 0.135f, heightRatio = 0.135f,
            label = "PS", actions = mutableListOf(GameButtons.GUIDE_PS),
            accentHex = "#38BDF8", glyphType = "PS"
        ),
        ControlConfig(
            id = "mute", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.50f, y = 0.655f, widthRatio = 0.13f, heightRatio = 0.068f,
            label = "MUTE", actions = mutableListOf(GameButtons.MUTE_EXTRA), glyphType = "MUTE"
        ),
        // Dedicated L3 / R3 Click Buttons
        ControlConfig(
            id = "l3", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.275f, y = 0.45f, widthRatio = 0.125f, heightRatio = 0.088f,
            label = "L3", actions = mutableListOf(GameButtons.L3)
        ),
        ControlConfig(
            id = "r3", type = ControlType.BUTTON, shape = ControlShape.PILL,
            x = 0.725f, y = 0.45f, widthRatio = 0.125f, heightRatio = 0.088f,
            label = "R3", actions = mutableListOf(GameButtons.R3)
        )
    )
}
