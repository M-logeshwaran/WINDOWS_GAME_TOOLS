package com.nexusinput.pad.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.media.MediaPlayer
import android.provider.Settings
import android.util.AttributeSet
import android.view.View
import com.nexusinput.pad.R
import kotlin.math.min

/**
 * Restrained, console-grade startup splash (matches NexusPad PC Receiver v3.0).
 * Respects Android reduced-motion settings automatically.
 */
class SplashOverlayView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    private val logo: Bitmap? = runCatching {
        BitmapFactory.decodeResource(context.resources, R.drawable.nexuspad_logo)
    }.getOrNull()

    private val paintBg = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintGlow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintRing = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val paintLogo = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val paintText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    private val paintSub = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
    }
    private val paintBar = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()

    private var startMs = 0L
    private var durationMs = 2050L
    private var running = false
    private var mediaPlayer: MediaPlayer? = null
    private var onComplete: (() -> Unit)? = null

    private fun isReducedMotion(): Boolean {
        return runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        }.getOrDefault(false)
    }

    fun play(playSound: Boolean, onFinished: () -> Unit) {
        onComplete = onFinished
        durationMs = if (isReducedMotion()) 550L else 2050L
        visibility = VISIBLE
        alpha = 1f
        startMs = System.currentTimeMillis()
        running = true

        if (playSound) {
            runCatching {
                mediaPlayer?.release()
                mediaPlayer = MediaPlayer.create(context, R.raw.startup_chime)?.apply {
                    setOnCompletionListener {
                        runCatching { it.release() }
                        if (mediaPlayer === it) mediaPlayer = null
                    }
                    start()
                }
            }
        }
        postInvalidateOnAnimation()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (!running) return
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        val elapsed = System.currentTimeMillis() - startMs
        val t = (elapsed.toFloat() / durationMs).coerceIn(0f, 1f)
        alpha = if (t < 0.82f) 1f else ((1f - t) / 0.18f).coerceIn(0f, 1f)

        paintBg.shader = null
        paintBg.color = Color.parseColor("#0B0E17")
        canvas.drawRect(0f, 0f, w, h, paintBg)

        val cx = w * 0.5f
        val cy = h * 0.43f
        val u = min(w, h)

        // Subtle cyan-violet radial depth
        val bloom = u * 0.44f
        paintGlow.shader = RadialGradient(
            cx - u * 0.06f, cy, bloom,
            ThemePalettes.withAlpha(Color.parseColor("#5EE7FF"), (48 * min(1f, t * 2.4f)).toInt()),
            Color.TRANSPARENT, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx - u * 0.06f, cy, bloom, paintGlow)

        paintGlow.shader = RadialGradient(
            cx + u * 0.06f, cy, bloom,
            ThemePalettes.withAlpha(Color.parseColor("#7C5CFF"), (48 * min(1f, t * 2.4f)).toInt()),
            Color.TRANSPARENT, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx + u * 0.06f, cy, bloom, paintGlow)

        // Single restrained expanding ring
        val rt = (t - 0.05f) / 0.72f
        if (rt in 0f..1f) {
            paintRing.color = ThemePalettes.withAlpha(Color.parseColor("#5EE7FF"), ((1f - rt) * 95).toInt())
            paintRing.strokeWidth = 3f
            canvas.drawCircle(cx, cy, u * (0.11f + rt * 0.28f), paintRing)
        }

        // Logo zoom reveal
        val pReveal = min(1f, t * 2.1f)
        val ease = 1f - (1f - pReveal) * (1f - pReveal) * (1f - pReveal)
        val logoSize = u * (0.22f + 0.06f * ease)
        if (logo != null) {
            paintLogo.alpha = (ease * 255f).toInt().coerceIn(0, 255)
            rect.set(cx - logoSize * 0.5f, cy - logoSize * 0.5f, cx + logoSize * 0.5f, cy + logoSize * 0.5f)
            canvas.drawBitmap(logo, null, rect, paintLogo)
        }

        val txtA = ((t - 0.14f) / 0.30f).coerceIn(0f, 1f)
        paintText.textSize = u * 0.068f
        paintText.color = ThemePalettes.withAlpha(Color.parseColor("#F1F5F9"), (txtA * 255).toInt())
        paintText.letterSpacing = 0.06f
        canvas.drawText("NexusPad", cx, cy + logoSize * 0.76f, paintText)

        paintSub.textSize = u * 0.028f
        paintSub.color = ThemePalettes.withAlpha(Color.parseColor("#8B9BB0"), (txtA * 255).toInt())
        canvas.drawText("Virtual Xbox Controller  ·  v3.0", cx, cy + logoSize * 0.90f, paintSub)

        // Hairline progress bar
        val barW = u * 0.42f
        val barH = 6f
        val bx = cx - barW * 0.5f
        val by = cy + logoSize * 1.07f
        paintBar.color = Color.parseColor("#2A3350")
        rect.set(bx, by, bx + barW, by + barH)
        canvas.drawRoundRect(rect, 3f, 3f, paintBar)
        paintBar.color = Color.parseColor("#5EE7FF")
        rect.set(bx, by, bx + barW * min(1f, t * 1.12f), by + barH)
        canvas.drawRoundRect(rect, 3f, 3f, paintBar)

        if (elapsed >= durationMs) {
            running = false
            visibility = GONE
            onComplete?.invoke()
            onComplete = null
        } else {
            postInvalidateOnAnimation()
        }
    }

    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        runCatching { mediaPlayer?.release() }
        mediaPlayer = null
    }
}
