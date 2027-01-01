package com.nexusinput.pad.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.SweepGradient
import android.graphics.Typeface
import android.util.AttributeSet
import android.view.View
import kotlin.math.min

/**
 * Circular scanning graphic with a cyan-to-violet (#5EE7FF -> #7C5CFF) gradient.
 * Pure presentation widget — no networking logic.
 */
class ScanningGraphicView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    var statusText: String = "READY"
        set(value) {
            field = value
            invalidate()
        }

    var isScanning: Boolean = false
        set(value) {
            field = value
            if (value) postInvalidateOnAnimation() else invalidate()
        }

    var isConnected: Boolean = false
        set(value) {
            field = value
            invalidate()
        }

    private var angleDeg = 0f
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.parseColor("#2A3350")
    }
    private val innerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#161B2B")
    }
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    private val rect = RectF()
    private var sweepShader: SweepGradient? = null
    private var lastW = 0

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width * 0.5f
        val cy = height * 0.5f
        val r = min(width, height) * 0.42f
        if (r <= 4f) return

        if (sweepShader == null || lastW != width) {
            lastW = width
            sweepShader = SweepGradient(
                cx, cy,
                intArrayOf(
                    Color.parseColor("#5EE7FF"),
                    Color.parseColor("#7C5CFF"),
                    Color.parseColor("#2A3350"),
                    Color.parseColor("#5EE7FF")
                ),
                floatArrayOf(0f, 0.42f, 0.72f, 1f)
            )
        }

        // Outer track
        trackPaint.strokeWidth = 6f
        canvas.drawCircle(cx, cy, r, trackPaint)

        // Inner circular surface
        canvas.drawCircle(cx, cy, r * 0.78f, innerPaint)
        trackPaint.strokeWidth = 2f
        canvas.drawCircle(cx, cy, r * 0.78f, trackPaint)

        // Cyan-to-violet gradient arc
        ringPaint.strokeWidth = 8f
        ringPaint.shader = sweepShader
        rect.set(cx - r, cy - r, cx + r, cy + r)
        canvas.save()
        canvas.rotate(angleDeg, cx, cy)
        val sweep = if (isConnected) 360f else if (isScanning) 210f else 135f
        canvas.drawArc(rect, 0f, sweep, false, ringPaint)
        canvas.restore()

        labelPaint.color = if (isConnected) Color.parseColor("#5EE7FF") else Color.parseColor("#F2F4FF")
        labelPaint.textSize = (r * 0.24f).coerceAtLeast(20f)
        canvas.drawText(statusText, cx, cy + labelPaint.textSize * 0.36f, labelPaint)

        if (isScanning && !isConnected) {
            angleDeg = (angleDeg + 3.2f) % 360f
            postInvalidateOnAnimation()
        }
    }
}
