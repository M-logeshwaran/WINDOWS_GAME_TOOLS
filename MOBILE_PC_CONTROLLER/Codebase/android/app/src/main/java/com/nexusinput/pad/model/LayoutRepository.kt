package com.nexusinput.pad.model

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Zero-dependency SharedPreferences JSON repository for settings & separate Xbox/PS5 layouts.
 */
class LayoutRepository(context: Context) {

    private val prefs = context.getSharedPreferences("nexus_pad_store", Context.MODE_PRIVATE)

    /**
     * Persistent non-zero 32-bit device ID so the PC receiver always recognizes
     * this exact phone as one single Xbox 360 controller slot (P1..P4), even across
     * app restarts, reconnects, and Xbox <-> PS5 skin switches.
     */
    fun getOrCreateDeviceId(): Int {
        val existing = prefs.getInt("device_id", 0)
        if (existing != 0) return existing
        var id = java.util.UUID.randomUUID().mostSignificantBits.toInt()
        if (id == 0) id = 0x5A17C3E1
        prefs.edit().putInt("device_id", id).apply()
        return id
    }

    fun loadSettings(): AppSettings {
        val modeName = prefs.getString("mode", ControllerMode.XBOX.name) ?: ControllerMode.XBOX.name
        val mode = runCatching { ControllerMode.valueOf(modeName) }.getOrDefault(ControllerMode.XBOX)
        return AppSettings(
            mode = mode,
            deadzone = prefs.getFloat("deadzone", 0.08f).coerceIn(0f, 0.35f),
            leftStickSensitivity = prefs.getFloat("left_stick_sens", 1.0f).coerceIn(0.5f, 2.0f),
            rightStickSensitivity = prefs.getFloat("right_stick_sens", 1.0f).coerceIn(0.5f, 2.0f),
            triggerPressureEnabled = prefs.getBoolean("trigger_pressure_enabled", true),
            floatingStick = prefs.getBoolean("floating_stick", false),
            doubleTapStickClick = prefs.getBoolean("double_tap_stick_click", true),
            vibrationEnabled = prefs.getBoolean("vibration_enabled", true),
            hapticStrength = prefs.getFloat("haptic_strength", 0.7f).coerceIn(0f, 1f),
            startupSoundEnabled = prefs.getBoolean("startup_sound_enabled", true),
            controlsOpacity = prefs.getFloat("controls_opacity", 0.92f).coerceIn(0.35f, 1f),
            pollingRateHz = prefs.getInt("polling_rate_hz", 120).let { if (it >= 90) 120 else 60 },
            keepScreenOn = prefs.getBoolean("keep_screen_on", true),
            snapToGrid = prefs.getBoolean("snap_to_grid", false),
            wifiHost = prefs.getString("wifi_host", "") ?: "",
            wifiPort = prefs.getInt("wifi_port", 42420).coerceIn(1024, 65535),
            bluetoothEnabled = prefs.getBoolean("bt_enabled", true),
            wifiEnabled = prefs.getBoolean("wifi_enabled", true),
            hudCollapsed = false
        )
    }

    fun saveSettings(s: AppSettings) {
        prefs.edit()
            .putString("mode", s.mode.name)
            .putFloat("deadzone", s.deadzone)
            .putFloat("left_stick_sens", s.leftStickSensitivity)
            .putFloat("right_stick_sens", s.rightStickSensitivity)
            .putBoolean("trigger_pressure_enabled", s.triggerPressureEnabled)
            .putBoolean("floating_stick", s.floatingStick)
            .putBoolean("double_tap_stick_click", s.doubleTapStickClick)
            .putBoolean("vibration_enabled", s.vibrationEnabled)
            .putFloat("haptic_strength", s.hapticStrength)
            .putBoolean("startup_sound_enabled", s.startupSoundEnabled)
            .putFloat("controls_opacity", s.controlsOpacity)
            .putInt("polling_rate_hz", s.pollingRateHz)
            .putBoolean("keep_screen_on", s.keepScreenOn)
            .putBoolean("snap_to_grid", s.snapToGrid)
            .putString("wifi_host", s.wifiHost)
            .putInt("wifi_port", s.wifiPort)
            .putBoolean("bt_enabled", s.bluetoothEnabled)
            .putBoolean("wifi_enabled", s.wifiEnabled)
            .apply()
    }

    fun loadLayout(mode: ControllerMode): MutableList<ControlConfig> {
        val raw = prefs.getString("layout_${mode.name}", null) ?: return DefaultLayouts.forMode(mode)
        return runCatching {
            val arr = JSONArray(raw)
            val list = mutableListOf<ControlConfig>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                val actionsArr = obj.optJSONArray("actions") ?: JSONArray()
                val actions = mutableListOf<Int>()
                for (j in 0 until actionsArr.length()) {
                    actions.add(actionsArr.getInt(j))
                }
                list.add(
                    ControlConfig(
                        id = obj.getString("id"),
                        type = ControlType.valueOf(obj.getString("type")),
                        shape = ControlShape.valueOf(obj.optString("shape", ControlShape.CIRCLE.name)),
                        x = obj.getDouble("x").toFloat().coerceIn(0.03f, 0.97f),
                        y = obj.getDouble("y").toFloat().coerceIn(0.06f, 0.95f),
                        widthRatio = obj.optDouble("w", 0.14).toFloat(),
                        heightRatio = obj.optDouble("h", 0.14).toFloat(),
                        scale = obj.optDouble("scale", 1.0).toFloat().coerceIn(0.55f, 1.9f),
                        label = obj.optString("label", ""),
                        actions = actions,
                        accentHex = if (obj.has("accent") && !obj.isNull("accent")) obj.getString("accent") else null,
                        turboEnabled = obj.optBoolean("turbo", false),
                        turboHz = obj.optInt("turboHz", 15).coerceIn(5, 30),
                        toggleMode = obj.optBoolean("toggle", false),
                        analogSlide = obj.optBoolean("analog", true),
                        isCustom = obj.optBoolean("custom", false),
                        visible = obj.optBoolean("visible", true),
                        isLeftTrigger = obj.optBoolean("isLT", false),
                        isRightTrigger = obj.optBoolean("isRT", false),
                        glyphType = obj.optString("glyph", "")
                    )
                )
            }
            if (list.isEmpty()) DefaultLayouts.forMode(mode) else list
        }.getOrElse { DefaultLayouts.forMode(mode) }
    }

    fun saveLayout(mode: ControllerMode, controls: List<ControlConfig>) {
        val arr = JSONArray()
        for (c in controls) {
            val actionsArr = JSONArray()
            for (bit in c.actions) actionsArr.put(bit)
            val obj = JSONObject()
                .put("id", c.id)
                .put("type", c.type.name)
                .put("shape", c.shape.name)
                .put("x", c.x.toDouble())
                .put("y", c.y.toDouble())
                .put("w", c.widthRatio.toDouble())
                .put("h", c.heightRatio.toDouble())
                .put("scale", c.scale.toDouble())
                .put("label", c.label)
                .put("actions", actionsArr)
                .put("turbo", c.turboEnabled)
                .put("turboHz", c.turboHz)
                .put("toggle", c.toggleMode)
                .put("analog", c.analogSlide)
                .put("custom", c.isCustom)
                .put("visible", c.visible)
                .put("isLT", c.isLeftTrigger)
                .put("isRT", c.isRightTrigger)
                .put("glyph", c.glyphType)
            if (c.accentHex != null) obj.put("accent", c.accentHex) else obj.put("accent", JSONObject.NULL)
            arr.put(obj)
        }
        prefs.edit().putString("layout_${mode.name}", arr.toString()).apply()
    }

    fun resetLayout(mode: ControllerMode): MutableList<ControlConfig> {
        prefs.edit().remove("layout_${mode.name}").apply()
        return DefaultLayouts.forMode(mode)
    }
}
