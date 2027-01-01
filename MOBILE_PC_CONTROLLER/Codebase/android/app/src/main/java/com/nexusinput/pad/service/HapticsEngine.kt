package com.nexusinput.pad.service

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/**
 * Low-latency tactile haptics for touch presses AND dual-motor PC rumble feedback.
 */
class HapticsEngine(context: Context) {

    private val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val mgr = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        mgr?.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }

    @Volatile
    var enabled: Boolean = true

    @Volatile
    var strength: Float = 0.7f

    fun tapPress() {
        if (!enabled) return
        val s = strength
        if (s <= 0.02f) return
        val v = vibrator ?: return
        if (!v.hasVibrator()) return
        val amp = (s * 200f).toInt().coerceIn(25, 255)
        runCatching {
            v.vibrate(VibrationEffect.createOneShot(12L, amp))
        }
    }

    fun tapClickStrong() {
        if (!enabled) return
        val s = strength
        if (s <= 0.02f) return
        val v = vibrator ?: return
        if (!v.hasVibrator()) return
        val amp = (s * 255f).toInt().coerceIn(40, 255)
        runCatching {
            v.vibrate(VibrationEffect.createOneShot(22L, amp))
        }
    }

    fun tapLight() {
        if (!enabled) return
        val s = strength
        if (s <= 0.02f) return
        val v = vibrator ?: return
        if (!v.hasVibrator()) return
        val amp = (s * 120f).toInt().coerceIn(18, 220)
        runCatching {
            v.vibrate(VibrationEffect.createOneShot(8L, amp))
        }
    }

    /**
     * Triggered by PC Wi-Fi receiver rumble packets (0..255 motors).
     */
    fun playRumble(largeMotor: Int, smallMotor: Int) {
        if (!enabled) return
        val v = vibrator ?: return
        if (!v.hasVibrator() || strength <= 0.02f) return
        val peak = maxOf(largeMotor, smallMotor).coerceIn(0, 255)
        if (peak < 8) {
            runCatching { v.cancel() }
            return
        }
        val amp = (peak * strength.coerceIn(0.2f, 1f)).toInt().coerceIn(20, 255)
        val durationMs = if (largeMotor > 100) 95L else 48L
        runCatching {
            v.vibrate(VibrationEffect.createOneShot(durationMs, amp))
        }
    }
}
