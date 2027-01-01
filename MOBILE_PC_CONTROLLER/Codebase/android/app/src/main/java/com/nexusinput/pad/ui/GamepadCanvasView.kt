package com.nexusinput.pad.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.View
import com.nexusinput.pad.model.AppSettings
import com.nexusinput.pad.model.ControlConfig
import com.nexusinput.pad.model.ControlShape
import com.nexusinput.pad.model.ControlType
import com.nexusinput.pad.model.ControllerMode
import com.nexusinput.pad.model.GameButtons
import com.nexusinput.pad.model.GamepadSnapshot
import com.nexusinput.pad.service.HapticsEngine
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Hardware-accelerated Liquid-Glass Virtual Controller Canvas + Multi-Touch Engine + Layout Editor.
 *
 * Bypasses Android View hierarchy layout overhead for ultra-low-latency touch-to-report response,
 * supports 6–10 finger claw grip, analog slide triggers, smooth floating/fixed sticks,
 * turbo/macro/toggle custom buttons, and live drag-and-drop editing.
 */
class GamepadCanvasView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    interface Listener {
        fun onSnapshot(snapshot: GamepadSnapshot, force: Boolean = false)
        fun onControlSelected(control: ControlConfig?)
        fun onLayoutChanged(controls: List<ControlConfig>)
    }

    var listener: Listener? = null
    var haptics: HapticsEngine? = null

    private var settings = AppSettings()
    private var palette = ThemePalettes.XBOX
    private var controls: MutableList<ControlConfig> = mutableListOf()

    var editMode: Boolean = false
        set(value) {
            field = value
            if (!value) {
                selectedControlId = null
                draggingControlId = null
                listener?.onControlSelected(null)
            } else {
                releaseAllInputs()
            }
            invalidate()
        }

    var selectedControlId: String? = null
        private set

    // Active runtime state
    private val pointerToControl = HashMap<Int, ControlConfig>()
    private val pointerTouchPos = HashMap<Int, Pair<Float, Float>>()
    private val activeControlIds = HashSet<String>()
    private val latchedControlIds = HashSet<String>()
    private val pressScaleAnim = HashMap<String, Float>()

    // Stick runtime values (-1f..+1f, +Y = UP)
    private var lx = 0f
    private var ly = 0f
    private var rx = 0f
    private var ry = 0f
    private var leftStickPointerId = -1
    private var rightStickPointerId = -1
    private var leftStickOriginX = 0f
    private var leftStickOriginY = 0f
    private var rightStickOriginX = 0f
    private var rightStickOriginY = 0f
    private var lastLeftStickTapMs = 0L
    private var lastRightStickTapMs = 0L
    private var leftStickClickFlashUntil = 0L
    private var rightStickClickFlashUntil = 0L

    // Trigger runtime values (0..255)
    private var ltVal = 0
    private var rtVal = 0
    private var ltPointerId = -1
    private var rtPointerId = -1

    // D-Pad runtime
    private var dpadPointerId = -1
    private var dpadBits = 0

    // Touchpad finger indicator
    private var touchpadPointerId = -1
    private var touchpadRelX = 0.5f
    private var touchpadRelY = 0.5f

    // Layout editor drag & direct corner resize state
    private var draggingControlId: String? = null
    private var resizingControlId: String? = null
    private var dragPointerId = -1
    private var dragOffsetX = 0f
    private var dragOffsetY = 0f
    private var resizeStartDist = 1f
    private var resizeStartScale = 1f

    // Turbo pulse loop
    private val turboHandler = Handler(Looper.getMainLooper())
    private var turboTickRunning = false
    private val turboRunnable = object : Runnable {
        override fun run() {
            val hasTurbo = controls.any { c ->
                c.turboEnabled && (activeControlIds.contains(c.id) || latchedControlIds.contains(c.id))
            }
            if (hasTurbo) {
                emitSnapshot()
                turboHandler.postDelayed(this, 16L)
                invalidate()
            } else {
                turboTickRunning = false
            }
        }
    }

    // Ripple visual feedback
    private data class Ripple(val x: Float, val y: Float, val color: Int, val startMs: Long, val maxR: Float)
    private val ripples = ArrayList<Ripple>(12)

    // Cached Paints (zero allocations in onDraw!)
    private val paintBg = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintAura = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintGlow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintFill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintHighlight = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val paintGrid = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#18FFFFFF")
        strokeWidth = 1.5f
    }
    private val paintText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    private val paintSubText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
    }
    private val paintGlyph = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val paintSelect = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 4f
    }

    private val tmpRect = RectF()
    private val tmpRect2 = RectF()
    private val tmpPath = Path()
    private var bgShader: Shader? = null
    private var bgW = 0
    private var bgH = 0
    private var lastModeBg: ControllerMode? = null

    init {
        isFocusable = true
        isClickable = true
        setLayerType(LAYER_TYPE_HARDWARE, null)
    }

    fun applyConfig(newSettings: AppSettings, newControls: MutableList<ControlConfig>) {
        settings = newSettings
        palette = ThemePalettes.forMode(newSettings.mode)
        controls = newControls
        lastModeBg = null
        releaseAllInputs()
        invalidate()
    }

    fun updateSettingsOnly(newSettings: AppSettings) {
        val modeChanged = newSettings.mode != settings.mode
        settings = newSettings
        palette = ThemePalettes.forMode(newSettings.mode)
        if (modeChanged) lastModeBg = null
        invalidate()
    }

    fun setControlsList(newControls: MutableList<ControlConfig>) {
        controls = newControls
        invalidate()
    }

    fun getControls(): MutableList<ControlConfig> = controls

    fun selectControl(id: String?) {
        selectedControlId = id
        listener?.onControlSelected(controls.firstOrNull { it.id == id })
        invalidate()
    }

    fun addCustomControl(config: ControlConfig) {
        controls.add(config)
        selectedControlId = config.id
        listener?.onLayoutChanged(controls)
        listener?.onControlSelected(config)
        invalidate()
    }

    fun removeControl(id: String) {
        controls.removeAll { it.id == id }
        activeControlIds.remove(id)
        latchedControlIds.remove(id)
        if (selectedControlId == id) {
            selectedControlId = null
            listener?.onControlSelected(null)
        }
        listener?.onLayoutChanged(controls)
        emitSnapshot()
        invalidate()
    }

    fun releaseAllInputs() {
        pointerToControl.clear()
        pointerTouchPos.clear()
        activeControlIds.clear()
        latchedControlIds.clear()
        leftStickPointerId = -1
        rightStickPointerId = -1
        lx = 0f; ly = 0f; rx = 0f; ry = 0f
        ltPointerId = -1; rtPointerId = -1
        ltVal = 0; rtVal = 0
        dpadPointerId = -1; dpadBits = 0
        touchpadPointerId = -1
        emitSnapshot()
    }

    private fun unit(): Float = min(width, height).toFloat().coerceAtLeast(1f)

    private fun controlRect(c: ControlConfig, out: RectF) {
        val u = unit()
        val halfW = (c.widthRatio * u * c.scale) * 0.5f
        val halfH = (c.heightRatio * u * c.scale) * 0.5f
        val cx = c.x * width
        val cy = c.y * height
        out.set(cx - halfW, cy - halfH, cx + halfW, cy + halfH)
    }

    private fun hitTest(px: Float, py: Float): ControlConfig? {
        // Reverse order so custom / top-most buttons receive priority
        for (i in controls.size - 1 downTo 0) {
            val c = controls[i]
            if (!c.visible && !editMode) continue
            controlRect(c, tmpRect)
            val pad = if (editMode) 12f else 18f
            when (c.type) {
                ControlType.STICK_LEFT, ControlType.STICK_RIGHT, ControlType.DPAD -> {
                    val rad = (maxOf(tmpRect.width(), tmpRect.height()) * 0.5f) + pad
                    if (hypot(px - tmpRect.centerX(), py - tmpRect.centerY()) <= rad) return c
                }
                else -> {
                    if (c.shape == ControlShape.CIRCLE || c.shape == ControlShape.SYSTEM_ORB) {
                        val rad = (maxOf(tmpRect.width(), tmpRect.height()) * 0.5f) + pad
                        if (hypot(px - tmpRect.centerX(), py - tmpRect.centerY()) <= rad) return c
                    } else {
                        tmpRect2.set(tmpRect.left - pad, tmpRect.top - pad, tmpRect.right + pad, tmpRect.bottom + pad)
                        if (tmpRect2.contains(px, py)) return c
                    }
                }
            }
        }
        return null
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (width == 0 || height == 0) return true
        if (editMode) return handleEditTouch(event)

        val action = event.actionMasked
        val actionIndex = event.actionIndex
        val pointerId = event.getPointerId(actionIndex)

        var forceEmit = false
        when (action) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val px = event.getX(actionIndex)
                val py = event.getY(actionIndex)
                val hit = hitTest(px, py)
                if (hit != null) {
                    handleControlDown(pointerId, hit, px, py)
                }
            }

            MotionEvent.ACTION_MOVE -> {
                for (i in 0 until event.pointerCount) {
                    val pid = event.getPointerId(i)
                    val px = event.getX(i)
                    val py = event.getY(i)
                    val ctrl = pointerToControl[pid] ?: continue
                    pointerTouchPos[pid] = px to py
                    when (ctrl.type) {
                        ControlType.STICK_LEFT -> updateStick(true, ctrl, px, py)
                        ControlType.STICK_RIGHT -> updateStick(false, ctrl, px, py)
                        ControlType.TRIGGER -> updateTrigger(ctrl, py)
                        ControlType.DPAD -> updateDpad(ctrl, px, py)
                        ControlType.TOUCHPAD -> updateTouchpad(ctrl, px, py)
                        ControlType.BUTTON -> {
                            // Keep locked for reliable claw grip taps.
                        }
                    }
                }
            }

            MotionEvent.ACTION_POINTER_UP -> {
                handleControlUp(pointerId)
                forceEmit = true
            }

            MotionEvent.ACTION_UP -> {
                handleControlUp(pointerId)
                // Last finger lifted — sweep any lingering non-latched pointers so sticks/triggers always recenter!
                pointerToControl.clear()
                pointerTouchPos.clear()
                activeControlIds.clear()
                leftStickPointerId = -1; lx = 0f; ly = 0f
                rightStickPointerId = -1; rx = 0f; ry = 0f
                ltPointerId = -1; ltVal = 0
                rtPointerId = -1; rtVal = 0
                dpadPointerId = -1; dpadBits = 0
                touchpadPointerId = -1
                forceEmit = true
            }

            MotionEvent.ACTION_CANCEL -> {
                releaseAllInputs()
                forceEmit = true
            }
        }

        emitSnapshot(force = forceEmit)
        invalidate()
        return true
    }

    private fun handleEditTouch(event: MotionEvent): Boolean {
        val action = event.actionMasked
        when (action) {
            MotionEvent.ACTION_DOWN -> {
                val px = event.x
                val py = event.y

                // Priority 1: Check bottom-right direct resize handle of currently selected control
                val curSel = selectedControlId?.let { id -> controls.firstOrNull { it.id == id } }
                if (curSel != null) {
                    controlRect(curSel, tmpRect)
                    val hx = tmpRect.right + 8f
                    val hy = tmpRect.bottom + 8f
                    if (hypot(px - hx, py - hy) <= 38f) {
                        resizingControlId = curSel.id
                        draggingControlId = null
                        dragPointerId = event.getPointerId(0)
                        resizeStartDist = hypot(px - tmpRect.centerX(), py - tmpRect.centerY()).coerceAtLeast(24f)
                        resizeStartScale = curSel.scale
                        haptics?.tapLight()
                        invalidate()
                        return true
                    }
                }

                // Priority 2: Select & freely drag any control
                val hit = hitTest(px, py)
                if (hit != null) {
                    selectedControlId = hit.id
                    draggingControlId = hit.id
                    resizingControlId = null
                    dragPointerId = event.getPointerId(0)
                    dragOffsetX = px - hit.x * width
                    dragOffsetY = py - hit.y * height
                    listener?.onControlSelected(hit)
                } else {
                    selectedControlId = null
                    draggingControlId = null
                    resizingControlId = null
                    listener?.onControlSelected(null)
                }
                invalidate()
            }
            MotionEvent.ACTION_MOVE -> {
                val idx = event.findPointerIndex(dragPointerId)
                if (idx < 0) return true
                val px = event.getX(idx)
                val py = event.getY(idx)

                val resizeId = resizingControlId
                if (resizeId != null) {
                    val ctrl = controls.firstOrNull { it.id == resizeId } ?: return true
                    val cx = ctrl.x * width
                    val cy = ctrl.y * height
                    val dist = hypot(px - cx, py - cy).coerceAtLeast(20f)
                    ctrl.scale = (resizeStartScale * (dist / resizeStartDist)).coerceIn(0.55f, 2.0f)
                    listener?.onControlSelected(ctrl)
                    invalidate()
                    return true
                }

                val dragId = draggingControlId ?: return true
                val ctrl = controls.firstOrNull { it.id == dragId } ?: return true
                var nx = ((px - dragOffsetX) / width).coerceIn(0.03f, 0.97f)
                var ny = ((py - dragOffsetY) / height).coerceIn(0.06f, 0.95f)
                if (settings.snapToGrid) {
                    nx = (nx * 40f).roundToInt() / 40f
                    ny = (ny * 28f).roundToInt() / 28f
                }
                ctrl.x = nx
                ctrl.y = ny
                invalidate()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (draggingControlId != null || resizingControlId != null) {
                    draggingControlId = null
                    resizingControlId = null
                    dragPointerId = -1
                    listener?.onLayoutChanged(controls)
                }
            }
        }
        return true
    }

    private fun handleControlDown(pointerId: Int, ctrl: ControlConfig, px: Float, py: Float) {
        pointerToControl[pointerId] = ctrl
        pointerTouchPos[pointerId] = px to py
        val now = System.currentTimeMillis()
        controlRect(ctrl, tmpRect)

        when (ctrl.type) {
            ControlType.BUTTON -> {
                if (ctrl.toggleMode) {
                    if (latchedControlIds.contains(ctrl.id)) {
                        latchedControlIds.remove(ctrl.id)
                    } else {
                        latchedControlIds.add(ctrl.id)
                    }
                } else {
                    activeControlIds.add(ctrl.id)
                }
                haptics?.tapPress()
                spawnRipple(tmpRect.centerX(), tmpRect.centerY(), controlAccent(ctrl), tmpRect.width() * 0.85f)
                if (ctrl.turboEnabled) startTurboLoop()
            }

            ControlType.TOUCHPAD -> {
                touchpadPointerId = pointerId
                activeControlIds.add(ctrl.id)
                updateTouchpad(ctrl, px, py)
                haptics?.tapLight()
                spawnRipple(px, py, palette.accentBright, tmpRect.width() * 0.35f)
            }

            ControlType.TRIGGER -> {
                if (ctrl.isLeftTrigger) ltPointerId = pointerId
                if (ctrl.isRightTrigger) rtPointerId = pointerId
                activeControlIds.add(ctrl.id)
                if (settings.triggerPressureEnabled && ctrl.analogSlide) {
                    updateTrigger(ctrl, py)
                } else {
                    if (ctrl.isLeftTrigger) ltVal = 255
                    if (ctrl.isRightTrigger) rtVal = 255
                }
                haptics?.tapClickStrong()
            }

            ControlType.STICK_LEFT -> {
                leftStickPointerId = pointerId
                if (settings.floatingStick) {
                    leftStickOriginX = px
                    leftStickOriginY = py
                } else {
                    leftStickOriginX = tmpRect.centerX()
                    leftStickOriginY = tmpRect.centerY()
                }
                if (settings.doubleTapStickClick && (now - lastLeftStickTapMs) < 260L) {
                    leftStickClickFlashUntil = now + 220L
                    haptics?.tapClickStrong()
                }
                lastLeftStickTapMs = now
                updateStick(true, ctrl, px, py)
                haptics?.tapLight()
            }

            ControlType.STICK_RIGHT -> {
                rightStickPointerId = pointerId
                if (settings.floatingStick) {
                    rightStickOriginX = px
                    rightStickOriginY = py
                } else {
                    rightStickOriginX = tmpRect.centerX()
                    rightStickOriginY = tmpRect.centerY()
                }
                if (settings.doubleTapStickClick && (now - lastRightStickTapMs) < 260L) {
                    rightStickClickFlashUntil = now + 220L
                    haptics?.tapClickStrong()
                }
                lastRightStickTapMs = now
                updateStick(false, ctrl, px, py)
                haptics?.tapLight()
            }

            ControlType.DPAD -> {
                dpadPointerId = pointerId
                activeControlIds.add(ctrl.id)
                updateDpad(ctrl, px, py)
                haptics?.tapPress()
            }
        }
    }

    private fun handleControlUp(pointerId: Int) {
        val ctrl = pointerToControl.remove(pointerId) ?: return
        pointerTouchPos.remove(pointerId)

        when (ctrl.type) {
            ControlType.BUTTON -> {
                if (!ctrl.toggleMode) {
                    activeControlIds.remove(ctrl.id)
                }
            }
            ControlType.TOUCHPAD -> {
                if (touchpadPointerId == pointerId) touchpadPointerId = -1
                activeControlIds.remove(ctrl.id)
            }
            ControlType.TRIGGER -> {
                activeControlIds.remove(ctrl.id)
                if (ctrl.isLeftTrigger && ltPointerId == pointerId) {
                    ltPointerId = -1
                    ltVal = 0
                }
                if (ctrl.isRightTrigger && rtPointerId == pointerId) {
                    rtPointerId = -1
                    rtVal = 0
                }
            }
            ControlType.STICK_LEFT -> {
                if (leftStickPointerId == pointerId) {
                    leftStickPointerId = -1
                    lx = 0f; ly = 0f
                }
            }
            ControlType.STICK_RIGHT -> {
                if (rightStickPointerId == pointerId) {
                    rightStickPointerId = -1
                    rx = 0f; ry = 0f
                }
            }
            ControlType.DPAD -> {
                if (dpadPointerId == pointerId) {
                    dpadPointerId = -1
                    dpadBits = 0
                    activeControlIds.remove(ctrl.id)
                }
            }
        }
    }

    private fun updateStick(isLeft: Boolean, ctrl: ControlConfig, px: Float, py: Float) {
        controlRect(ctrl, tmpRect)
        val maxR = (tmpRect.width() * 0.42f).coerceAtLeast(24f)
        val ox = if (isLeft) leftStickOriginX else rightStickOriginX
        val oy = if (isLeft) leftStickOriginY else rightStickOriginY

        val dx = px - ox
        val dy = py - oy
        val dist = hypot(dx, dy)
        val clamped = if (dist > maxR) maxR else dist
        val normMag = (clamped / maxR).coerceIn(0f, 1f)

        val dz = settings.deadzone.coerceIn(0f, 0.35f)
        val sens = (if (isLeft) settings.leftStickSensitivity else settings.rightStickSensitivity).coerceIn(0.5f, 2.0f)
        val scaledMag = if (normMag < dz) 0f else (((normMag - dz) / (1f - dz)) * sens).coerceIn(0f, 1f)
        val nx = if (dist > 0.001f) (dx / dist) * scaledMag else 0f
        val ny = if (dist > 0.001f) (-dy / dist) * scaledMag else 0f // +Y = UP

        if (isLeft) {
            lx = nx; ly = ny
        } else {
            rx = nx; ry = ny
        }
    }

    private fun updateTrigger(ctrl: ControlConfig, py: Float) {
        controlRect(ctrl, tmpRect)
        // Top of trigger = instant 100% pull (super snappy tap!), drag down/within for smooth 0..255 analog
        val frac = ((py - tmpRect.top) / tmpRect.height().coerceAtLeast(1f)).coerceIn(0f, 1f)
        val analog = if (!settings.triggerPressureEnabled || !ctrl.analogSlide) {
            255
        } else {
            // Smooth ramp: top 25% gives crisp light pressure or deep drag gives 100%
            ((0.35f + frac * 0.65f) * 255f).roundToInt().coerceIn(0, 255)
        }
        if (ctrl.isLeftTrigger) ltVal = analog
        if (ctrl.isRightTrigger) rtVal = analog
    }

    private fun updateDpad(ctrl: ControlConfig, px: Float, py: Float) {
        controlRect(ctrl, tmpRect)
        val dx = px - tmpRect.centerX()
        val dy = py - tmpRect.centerY()
        val threshold = tmpRect.width() * 0.14f
        var bits = 0
        if (abs(dy) >= threshold) {
            bits = if (dy < 0) bits or GameButtons.DPAD_UP else bits or GameButtons.DPAD_DOWN
        }
        if (abs(dx) >= threshold) {
            bits = if (dx < 0) bits or GameButtons.DPAD_LEFT else bits or GameButtons.DPAD_RIGHT
        }
        // If user taps dead center, still bias toward strongest cardinal
        if (bits == 0 && hypot(dx, dy) > 4f) {
            bits = if (abs(dx) > abs(dy)) {
                if (dx < 0) GameButtons.DPAD_LEFT else GameButtons.DPAD_RIGHT
            } else {
                if (dy < 0) GameButtons.DPAD_UP else GameButtons.DPAD_DOWN
            }
        }
        if (bits != dpadBits) {
            dpadBits = bits
            haptics?.tapLight()
        }
    }

    private fun updateTouchpad(ctrl: ControlConfig, px: Float, py: Float) {
        controlRect(ctrl, tmpRect)
        touchpadRelX = ((px - tmpRect.left) / tmpRect.width().coerceAtLeast(1f)).coerceIn(0f, 1f)
        touchpadRelY = ((py - tmpRect.top) / tmpRect.height().coerceAtLeast(1f)).coerceIn(0f, 1f)
    }

    private fun startTurboLoop() {
        if (!turboTickRunning) {
            turboTickRunning = true
            turboHandler.postDelayed(turboRunnable, 16L)
        }
    }

    private fun spawnRipple(x: Float, y: Float, color: Int, maxR: Float) {
        if (ripples.size > 10) ripples.removeAt(0)
        ripples.add(Ripple(x, y, color, System.currentTimeMillis(), maxR))
    }

    private fun emitSnapshot(force: Boolean = false) {
        var btnMask = dpadBits
        val nowMs = System.currentTimeMillis()
        var effectiveLt = ltVal
        var effectiveRt = rtVal

        if (nowMs < leftStickClickFlashUntil) btnMask = btnMask or GameButtons.L3
        if (nowMs < rightStickClickFlashUntil) btnMask = btnMask or GameButtons.R3

        for (c in controls) {
            val isHeld = activeControlIds.contains(c.id) || latchedControlIds.contains(c.id)
            if (!isHeld) continue
            if (c.type == ControlType.BUTTON || c.type == ControlType.TOUCHPAD) {
                var emitNow = true
                if (c.turboEnabled) {
                    val periodMs = (1000f / c.turboHz.coerceIn(5, 30)).coerceAtLeast(30f)
                    emitNow = ((nowMs % periodMs.toLong()) < (periodMs * 0.5f).toLong())
                }
                if (emitNow) {
                    val mask = c.actionMask()
                    btnMask = btnMask or mask
                    if ((mask and GameButtons.LT_L2_CLICK) != 0 && effectiveLt < 255) effectiveLt = 255
                    if ((mask and GameButtons.RT_R2_CLICK) != 0 && effectiveRt < 255) effectiveRt = 255
                }
            }
        }

        if (effectiveLt > 75) btnMask = btnMask or GameButtons.LT_L2_CLICK
        if (effectiveRt > 75) btnMask = btnMask or GameButtons.RT_R2_CLICK

        val snap = GamepadSnapshot(
            mode = settings.mode,
            buttons = btnMask,
            lt = effectiveLt,
            rt = effectiveRt,
            lx = (lx * 32767f).roundToInt().coerceIn(-32767, 32767).toShort(),
            ly = (ly * 32767f).roundToInt().coerceIn(-32767, 32767).toShort(),
            rx = (rx * 32767f).roundToInt().coerceIn(-32767, 32767).toShort(),
            ry = (ry * 32767f).roundToInt().coerceIn(-32767, 32767).toShort()
        )
        listener?.onSnapshot(snap, force)
    }

    private fun controlAccent(c: ControlConfig): Int {
        return ThemePalettes.parseColorSafe(c.accentHex, palette.accentBright)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        drawBackground(canvas, w, h)
        if (editMode && settings.snapToGrid) drawSnapGrid(canvas, w, h)

        val now = System.currentTimeMillis()
        var needsAnim = false

        // Draw subtle liquid energy ripples beneath buttons
        var rIdx = ripples.size - 1
        while (rIdx >= 0) {
            val r = ripples[rIdx]
            val t = (now - r.startMs) / 260f
            if (t >= 1f) {
                ripples.removeAt(rIdx)
            } else {
                val radius = r.maxR * (0.35f + t * 0.65f)
                paintStroke.color = ThemePalettes.withAlpha(r.color, ((1f - t) * 145).toInt())
                paintStroke.strokeWidth = 5f * (1f - t * 0.6f)
                canvas.drawCircle(r.x, r.y, radius, paintStroke)
                needsAnim = true
            }
            rIdx--
        }

        // Draw every controller element
        val globalAlpha = (settings.controlsOpacity * 255f).toInt().coerceIn(85, 255)
        for (c in controls) {
            if (!c.visible && !editMode) continue

            val isPressed = activeControlIds.contains(c.id) || latchedControlIds.contains(c.id)
            val targetScale = if (isPressed && c.type != ControlType.STICK_LEFT && c.type != ControlType.STICK_RIGHT) 0.93f else 1.0f
            val currentScale = pressScaleAnim[c.id] ?: 1.0f
            val nextScale = currentScale + (targetScale - currentScale) * 0.35f
            if (abs(nextScale - targetScale) > 0.004f) needsAnim = true
            pressScaleAnim[c.id] = nextScale

            controlRect(c, tmpRect)
            val alpha = if (!c.visible && editMode) 90 else globalAlpha

            canvas.save()
            canvas.scale(nextScale, nextScale, tmpRect.centerX(), tmpRect.centerY())

            when (c.type) {
                ControlType.STICK_LEFT -> drawStick(canvas, c, tmpRect, true, alpha, now)
                ControlType.STICK_RIGHT -> drawStick(canvas, c, tmpRect, false, alpha, now)
                ControlType.DPAD -> drawDpad(canvas, c, tmpRect, alpha)
                ControlType.TRIGGER -> drawTrigger(canvas, c, tmpRect, alpha)
                ControlType.TOUCHPAD -> drawTouchpad(canvas, c, tmpRect, isPressed, alpha)
                ControlType.BUTTON -> drawButton(canvas, c, tmpRect, isPressed, alpha)
            }

            canvas.restore()

            // Selection ring + direct bottom-right resize handle in Layout Editor mode
            if (editMode && selectedControlId == c.id) {
                paintSelect.color = palette.accentBright
                tmpRect2.set(tmpRect.left - 8f, tmpRect.top - 8f, tmpRect.right + 8f, tmpRect.bottom + 8f)
                canvas.drawRoundRect(tmpRect2, 22f, 22f, paintSelect)
                // Small corner indicators
                paintFill.shader = null
                paintFill.color = palette.accentBright
                canvas.drawCircle(tmpRect2.left, tmpRect2.top, 6f, paintFill)
                canvas.drawCircle(tmpRect2.right, tmpRect2.top, 6f, paintFill)
                canvas.drawCircle(tmpRect2.left, tmpRect2.bottom, 6f, paintFill)

                // Large interactive bottom-right resize handle
                val hx = tmpRect2.right
                val hy = tmpRect2.bottom
                paintGlow.shader = null
                paintGlow.color = ThemePalettes.withAlpha(palette.accentBright, 110)
                canvas.drawCircle(hx, hy, 22f, paintGlow)
                paintFill.color = palette.accentBright
                canvas.drawCircle(hx, hy, 14f, paintFill)
                paintGlyph.color = Color.parseColor("#061018")
                paintGlyph.strokeWidth = 3.5f
                canvas.drawLine(hx - 6f, hy - 6f, hx + 6f, hy + 6f, paintGlyph)
                canvas.drawLine(hx + 6f, hy + 6f, hx + 1f, hy + 6f, paintGlyph)
                canvas.drawLine(hx + 6f, hy + 6f, hx + 6f, hy + 1f, paintGlyph)
            }
        }

        if (now < leftStickClickFlashUntil || now < rightStickClickFlashUntil) {
            needsAnim = true
        }
        if (needsAnim) {
            postInvalidateOnAnimation()
        }
    }

    private fun drawBackground(canvas: Canvas, w: Float, h: Float) {
        if (bgShader == null || bgW != width || bgH != height || lastModeBg != settings.mode) {
            bgW = width
            bgH = height
            lastModeBg = settings.mode
            bgShader = RadialGradient(
                w * 0.5f, h * 0.42f, maxOf(w, h) * 0.72f,
                palette.bgCenter, palette.bgEdge, Shader.TileMode.CLAMP
            )
        }
        paintBg.shader = bgShader
        canvas.drawRect(0f, 0f, w, h, paintBg)

        // Subtle dual side-grip ambient aura
        val sideGlow = RadialGradient(
            w * 0.14f, h * 0.62f, h * 0.55f,
            ThemePalettes.withAlpha(palette.accent, 34), Color.TRANSPARENT, Shader.TileMode.CLAMP
        )
        paintAura.shader = sideGlow
        canvas.drawCircle(w * 0.14f, h * 0.62f, h * 0.55f, paintAura)

        val rightGlow = RadialGradient(
            w * 0.86f, h * 0.62f, h * 0.55f,
            ThemePalettes.withAlpha(palette.accentBright, 30), Color.TRANSPARENT, Shader.TileMode.CLAMP
        )
        paintAura.shader = rightGlow
        canvas.drawCircle(w * 0.86f, h * 0.62f, h * 0.55f, paintAura)

        // Subtle liquid contour silhouette line across bottom center
        tmpPath.reset()
        tmpPath.moveTo(0f, h * 0.82f)
        tmpPath.cubicTo(w * 0.25f, h * 0.96f, w * 0.36f, h * 0.68f, w * 0.5f, h * 0.68f)
        tmpPath.cubicTo(w * 0.64f, h * 0.68f, w * 0.75f, h * 0.96f, w, h * 0.82f)
        paintStroke.color = ThemePalettes.withAlpha(palette.accentBright, 26)
        paintStroke.strokeWidth = 2.2f
        canvas.drawPath(tmpPath, paintStroke)

        // PS5 DualSense glowing lightbar strip along top center edge
        if (settings.mode == ControllerMode.PS5) {
            paintGlow.shader = LinearGradient(
                w * 0.34f, 0f, w * 0.66f, 0f,
                intArrayOf(Color.TRANSPARENT, palette.accentBright, Color.TRANSPARENT),
                floatArrayOf(0f, 0.5f, 1f),
                Shader.TileMode.CLAMP
            )
            canvas.drawRect(w * 0.30f, 0f, w * 0.70f, 5f, paintGlow)
            paintGlow.shader = null
        }
    }

    private fun drawSnapGrid(canvas: Canvas, w: Float, h: Float) {
        val cols = 20
        val rows = 14
        for (i in 1 until cols) {
            val x = w * (i.toFloat() / cols)
            canvas.drawLine(x, 0f, x, h, paintGrid)
        }
        for (j in 1 until rows) {
            val y = h * (j.toFloat() / rows)
            canvas.drawLine(0f, y, w, y, paintGrid)
        }
    }

    private fun drawGlassRect(canvas: Canvas, rect: RectF, radius: Float, accent: Int, pressed: Boolean, alpha: Int) {
        // Outer glow bloom when pressed
        if (pressed) {
            paintGlow.shader = null
            paintGlow.color = ThemePalettes.withAlpha(accent, (alpha * 0.38f).toInt())
            tmpRect2.set(rect.left - 8f, rect.top - 8f, rect.right + 8f, rect.bottom + 8f)
            canvas.drawRoundRect(tmpRect2, radius + 8f, radius + 8f, paintGlow)
        }

        // Frosted liquid gradient body
        val topCol = if (pressed) ThemePalettes.withAlpha(accent, (alpha * 0.45f).toInt())
        else ThemePalettes.withAlpha(palette.glassFillTop, (alpha * 0.78f).toInt())
        val botCol = if (pressed) ThemePalettes.withAlpha(accent, (alpha * 0.22f).toInt())
        else ThemePalettes.withAlpha(palette.glassFillBottom, (alpha * 0.88f).toInt())
        paintFill.shader = LinearGradient(rect.left, rect.top, rect.left, rect.bottom, topCol, botCol, Shader.TileMode.CLAMP)
        canvas.drawRoundRect(rect, radius, radius, paintFill)
        paintFill.shader = null

        // Top crescent specular liquid highlight
        canvas.save()
        tmpPath.reset()
        tmpPath.addRoundRect(rect, radius, radius, Path.Direction.CW)
        canvas.clipPath(tmpPath)
        paintHighlight.shader = LinearGradient(
            rect.left, rect.top, rect.left, rect.top + rect.height() * 0.48f,
            ThemePalettes.withAlpha(Color.WHITE, if (pressed) 78 else 48),
            Color.TRANSPARENT, Shader.TileMode.CLAMP
        )
        canvas.drawRect(rect.left, rect.top, rect.right, rect.top + rect.height() * 0.48f, paintHighlight)
        canvas.restore()

        // Hairline glass border
        paintStroke.color = if (pressed) ThemePalettes.withAlpha(accent, alpha)
        else ThemePalettes.withAlpha(palette.glassStroke, (alpha * 0.55f).toInt())
        paintStroke.strokeWidth = if (pressed) 3.2f else 2f
        canvas.drawRoundRect(rect, radius, radius, paintStroke)
    }

    private fun drawButton(canvas: Canvas, c: ControlConfig, rect: RectF, pressed: Boolean, alpha: Int) {
        val accent = controlAccent(c)
        val cx = rect.centerX()
        val cy = rect.centerY()
        val isLatched = latchedControlIds.contains(c.id)

        when (c.shape) {
            ControlShape.CIRCLE, ControlShape.SYSTEM_ORB -> {
                val r = min(rect.width(), rect.height()) * 0.5f
                if (pressed || c.shape == ControlShape.SYSTEM_ORB) {
                    val glowAlpha = if (pressed) 0.48f else 0.20f
                    paintGlow.shader = RadialGradient(
                        cx, cy, r * 1.45f,
                        ThemePalettes.withAlpha(accent, (alpha * glowAlpha).toInt()),
                        Color.TRANSPARENT, Shader.TileMode.CLAMP
                    )
                    canvas.drawCircle(cx, cy, r * 1.45f, paintGlow)
                    paintGlow.shader = null
                }

                // Translucent liquid glass sphere
                val topCol = if (pressed) ThemePalettes.withAlpha(accent, (alpha * 0.52f).toInt())
                else ThemePalettes.withAlpha(Color.parseColor("#2A364F"), (alpha * 0.68f).toInt())
                val botCol = if (pressed) ThemePalettes.withAlpha(accent, (alpha * 0.28f).toInt())
                else ThemePalettes.withAlpha(Color.parseColor("#0D1320"), (alpha * 0.85f).toInt())
                paintFill.shader = LinearGradient(cx, rect.top, cx, rect.bottom, topCol, botCol, Shader.TileMode.CLAMP)
                canvas.drawCircle(cx, cy, r, paintFill)
                paintFill.shader = null

                // Inner specular arc
                paintHighlight.shader = LinearGradient(
                    cx, cy - r, cx, cy,
                    ThemePalettes.withAlpha(Color.WHITE, if (pressed) 95 else 62),
                    Color.TRANSPARENT, Shader.TileMode.CLAMP
                )
                tmpRect2.set(cx - r * 0.78f, cy - r * 0.86f, cx + r * 0.78f, cy + r * 0.1f)
                canvas.drawOval(tmpRect2, paintHighlight)

                // Outer rim ring colored subtly by Xbox/PS button identity
                paintStroke.color = if (pressed) accent
                else ThemePalettes.withAlpha(accent, (alpha * 0.68f).toInt())
                paintStroke.strokeWidth = if (pressed) 4f else 2.4f
                canvas.drawCircle(cx, cy, r, paintStroke)

                // Draw crisp vector glyph or text label
                drawButtonGlyph(canvas, c, cx, cy, r, if (pressed) Color.WHITE else accent, alpha)
            }

            ControlShape.BUMPER -> {
                val radius = rect.height() * 0.48f
                drawGlassRect(canvas, rect, radius, accent, pressed, alpha)
                paintText.textSize = rect.height() * 0.42f
                paintText.color = ThemePalettes.withAlpha(if (pressed) Color.WHITE else palette.textPrimary, alpha)
                canvas.drawText(c.label, cx, cy + paintText.textSize * 0.35f, paintText)
            }

            ControlShape.PILL, ControlShape.ROUND_RECT, ControlShape.TRIGGER -> {
                val radius = if (c.shape == ControlShape.PILL) rect.height() * 0.5f else 20f
                drawGlassRect(canvas, rect, radius, accent, pressed, alpha)
                paintText.textSize = (rect.height() * 0.38f).coerceAtMost(34f)
                paintText.color = ThemePalettes.withAlpha(if (pressed) Color.WHITE else palette.textPrimary, alpha)
                canvas.drawText(c.label, cx, cy + paintText.textSize * 0.35f, paintText)
            }
        }

        // Indicator dot for Turbo / Toggle custom buttons
        if (c.turboEnabled || isLatched) {
            paintFill.shader = null
            paintFill.color = if (isLatched) Color.parseColor("#FACC15") else palette.accentBright
            canvas.drawCircle(rect.right - 10f, rect.top + 10f, 6f, paintFill)
        }
    }

    private fun drawButtonGlyph(canvas: Canvas, c: ControlConfig, cx: Float, cy: Float, r: Float, color: Int, alpha: Int) {
        val gColor = ThemePalettes.withAlpha(color, alpha)
        val s = r * 0.40f
        paintGlyph.color = gColor
        paintGlyph.strokeWidth = (r * 0.115f).coerceAtLeast(3.5f)

        when (c.glyphType) {
            "CROSS" -> {
                canvas.drawLine(cx - s, cy - s, cx + s, cy + s, paintGlyph)
                canvas.drawLine(cx + s, cy - s, cx - s, cy + s, paintGlyph)
            }
            "CIRCLE" -> {
                canvas.drawCircle(cx, cy, s * 1.05f, paintGlyph)
            }
            "SQUARE" -> {
                tmpRect2.set(cx - s * 0.95f, cy - s * 0.95f, cx + s * 0.95f, cy + s * 0.95f)
                canvas.drawRoundRect(tmpRect2, 5f, 5f, paintGlyph)
            }
            "TRIANGLE" -> {
                tmpPath.reset()
                tmpPath.moveTo(cx, cy - s * 1.08f)
                tmpPath.lineTo(cx + s * 1.12f, cy + s * 0.88f)
                tmpPath.lineTo(cx - s * 1.12f, cy + s * 0.88f)
                tmpPath.close()
                canvas.drawPath(tmpPath, paintGlyph)
            }
            "XBOX" -> {
                // Stylized glowing Xbox X-sphere mark
                canvas.drawCircle(cx, cy, r * 0.62f, paintGlyph)
                val k = r * 0.36f
                canvas.drawLine(cx - k, cy - k * 0.85f, cx + k, cy + k * 0.95f, paintGlyph)
                canvas.drawLine(cx + k, cy - k * 0.85f, cx - k, cy + k * 0.95f, paintGlyph)
            }
            "PS" -> {
                paintText.textSize = r * 0.72f
                paintText.color = ThemePalettes.withAlpha(Color.WHITE, alpha)
                canvas.drawText("PS", cx, cy + paintText.textSize * 0.35f, paintText)
            }
            else -> {
                val display = if (c.label.length > 5) c.label.take(5) else c.label
                paintText.textSize = when {
                    display.length <= 1 -> (r * 0.92f).coerceAtMost(48f)
                    display.length <= 2 -> (r * 0.70f).coerceAtMost(38f)
                    display.length <= 3 -> (r * 0.54f).coerceAtMost(30f)
                    else -> (r * 0.42f).coerceAtMost(24f)
                }
                paintText.color = ThemePalettes.withAlpha(if (c.isCustom) palette.textPrimary else color, alpha)
                canvas.drawText(display, cx, cy + paintText.textSize * 0.35f, paintText)
            }
        }
    }

    private fun drawTrigger(canvas: Canvas, c: ControlConfig, rect: RectF, alpha: Int) {
        val value = if (c.isLeftTrigger) ltVal else rtVal
        val frac = (value / 255f).coerceIn(0f, 1f)
        val accent = controlAccent(c)
        val pressed = frac > 0.05f
        val radius = rect.height() * 0.38f

        drawGlassRect(canvas, rect, radius, accent, pressed, alpha)

        // Analog liquid pressure fill rising from bottom inside trigger
        if (frac > 0.01f) {
            canvas.save()
            tmpPath.reset()
            tmpPath.addRoundRect(rect, radius, radius, Path.Direction.CW)
            canvas.clipPath(tmpPath)
            val fillH = rect.height() * frac
            paintFill.shader = LinearGradient(
                rect.left, rect.bottom - fillH, rect.left, rect.bottom,
                ThemePalettes.withAlpha(accent, (alpha * 0.88f).toInt()),
                ThemePalettes.withAlpha(palette.accent, (alpha * 0.55f).toInt()),
                Shader.TileMode.CLAMP
            )
            canvas.drawRect(rect.left, rect.bottom - fillH, rect.right, rect.bottom, paintFill)
            paintFill.shader = null
            canvas.restore()
        }

        paintText.textSize = rect.height() * 0.42f
        paintText.color = ThemePalettes.withAlpha(if (pressed) Color.WHITE else palette.textPrimary, alpha)
        val label = if (settings.triggerPressureEnabled && c.analogSlide && frac > 0.05f) {
            "${c.label}  ${(frac * 100).roundToInt()}%"
        } else {
            c.label
        }
        canvas.drawText(label, rect.centerX(), rect.centerY() + paintText.textSize * 0.34f, paintText)
    }

    private fun drawTouchpad(canvas: Canvas, c: ControlConfig, rect: RectF, pressed: Boolean, alpha: Int) {
        drawGlassRect(canvas, rect, 22f, palette.accentBright, pressed, alpha)

        // Subtle DualSense micro-dot grid texture inside touchpad
        paintFill.shader = null
        paintFill.color = ThemePalettes.withAlpha(palette.accentBright, if (pressed) 75 else 30)
        val cols = 9
        val rows = 3
        for (i in 1 until cols) {
            for (j in 1 until rows) {
                val dx = rect.left + rect.width() * (i.toFloat() / cols)
                val dy = rect.top + rect.height() * (j.toFloat() / rows)
                canvas.drawCircle(dx, dy, 2.2f, paintFill)
            }
        }

        if (touchpadPointerId != -1) {
            val fx = rect.left + rect.width() * touchpadRelX
            val fy = rect.top + rect.height() * touchpadRelY
            paintGlow.shader = RadialGradient(fx, fy, 42f, palette.accentBright, Color.TRANSPARENT, Shader.TileMode.CLAMP)
            canvas.drawCircle(fx, fy, 42f, paintGlow)
            paintGlow.shader = null
        }

        paintSubText.textSize = (rect.height() * 0.24f).coerceAtMost(24f)
        paintSubText.color = ThemePalettes.withAlpha(palette.textSecondary, (alpha * 0.78f).toInt())
        canvas.drawText("TOUCHPAD", rect.centerX(), rect.bottom - 14f, paintSubText)
    }

    private fun drawStick(canvas: Canvas, c: ControlConfig, rect: RectF, isLeft: Boolean, alpha: Int, nowMs: Long) {
        val cx = if (settings.floatingStick && ((isLeft && leftStickPointerId != -1) || (!isLeft && rightStickPointerId != -1))) {
            if (isLeft) leftStickOriginX else rightStickOriginX
        } else rect.centerX()
        val cy = if (settings.floatingStick && ((isLeft && leftStickPointerId != -1) || (!isLeft && rightStickPointerId != -1))) {
            if (isLeft) leftStickOriginY else rightStickOriginY
        } else rect.centerY()

        val outerR = min(rect.width(), rect.height()) * 0.5f
        val sx = if (isLeft) lx else rx
        val sy = if (isLeft) ly else ry
        val active = if (isLeft) leftStickPointerId != -1 else rightStickPointerId != -1
        val clickedFlash = if (isLeft) nowMs < leftStickClickFlashUntil else nowMs < rightStickClickFlashUntil

        // Outer glass socket well
        paintFill.shader = RadialGradient(
            cx, cy, outerR,
            ThemePalettes.withAlpha(Color.parseColor("#0A0F1A"), (alpha * 0.85f).toInt()),
            ThemePalettes.withAlpha(Color.parseColor("#1B263B"), (alpha * 0.58f).toInt()),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, outerR, paintFill)
        paintFill.shader = null

        // Outer neon ring
        paintStroke.color = if (active || clickedFlash) palette.accentBright
        else ThemePalettes.withAlpha(palette.glassStroke, (alpha * 0.48f).toInt())
        paintStroke.strokeWidth = if (active || clickedFlash) 3.4f else 2.2f
        canvas.drawCircle(cx, cy, outerR, paintStroke)

        // Subtle inner cross guides
        paintStroke.color = ThemePalettes.withAlpha(palette.textSecondary, 36)
        paintStroke.strokeWidth = 1.5f
        canvas.drawLine(cx - outerR * 0.65f, cy, cx + outerR * 0.65f, cy, paintStroke)
        canvas.drawLine(cx, cy - outerR * 0.65f, cx, cy + outerR * 0.65f, paintStroke)

        // Thumbstick cap position
        val travel = outerR * 0.54f
        val kx = cx + sx * travel
        val ky = cy - sy * travel
        val knobR = outerR * 0.44f

        if (active || clickedFlash) {
            paintGlow.shader = RadialGradient(
                kx, ky, knobR * 1.45f,
                ThemePalettes.withAlpha(palette.accentBright, 115),
                Color.TRANSPARENT, Shader.TileMode.CLAMP
            )
            canvas.drawCircle(kx, ky, knobR * 1.45f, paintGlow)
            paintGlow.shader = null
        }

        // Knurled liquid-glass cap
        paintFill.shader = RadialGradient(
            kx - knobR * 0.28f, ky - knobR * 0.28f, knobR * 1.2f,
            ThemePalettes.withAlpha(if (clickedFlash) palette.accentBright else Color.parseColor("#3B4A68"), alpha),
            ThemePalettes.withAlpha(Color.parseColor("#0D1320"), alpha),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(kx, ky, knobR, paintFill)
        paintFill.shader = null

        paintStroke.color = if (active || clickedFlash) palette.accentBright
        else ThemePalettes.withAlpha(Color.WHITE, (alpha * 0.52f).toInt())
        paintStroke.strokeWidth = 2.6f
        canvas.drawCircle(kx, ky, knobR, paintStroke)

        // Inner concave ring on thumb cap
        paintStroke.color = ThemePalettes.withAlpha(palette.accentBright, if (active) 190 else 80)
        paintStroke.strokeWidth = 1.6f
        canvas.drawCircle(kx, ky, knobR * 0.62f, paintStroke)

        paintText.textSize = knobR * 0.52f
        paintText.color = ThemePalettes.withAlpha(Color.WHITE, (alpha * 0.85f).toInt())
        canvas.drawText(c.label, kx, ky + paintText.textSize * 0.34f, paintText)
    }

    private fun drawDpad(canvas: Canvas, c: ControlConfig, rect: RectF, alpha: Int) {
        val cx = rect.centerX()
        val cy = rect.centerY()
        val r = min(rect.width(), rect.height()) * 0.5f

        // Frosted circular dish behind D-Pad
        paintFill.shader = RadialGradient(
            cx, cy, r,
            ThemePalettes.withAlpha(Color.parseColor("#0D1320"), (alpha * 0.82f).toInt()),
            ThemePalettes.withAlpha(Color.parseColor("#1D283D"), (alpha * 0.50f).toInt()),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, r, paintFill)
        paintFill.shader = null
        paintStroke.color = ThemePalettes.withAlpha(palette.glassStroke, (alpha * 0.36f).toInt())
        paintStroke.strokeWidth = 2f
        canvas.drawCircle(cx, cy, r, paintStroke)

        val armW = r * 0.58f
        val armL = r * 0.90f
        val up = (dpadBits and GameButtons.DPAD_UP) != 0
        val down = (dpadBits and GameButtons.DPAD_DOWN) != 0
        val left = (dpadBits and GameButtons.DPAD_LEFT) != 0
        val right = (dpadBits and GameButtons.DPAD_RIGHT) != 0

        // Up
        tmpRect2.set(cx - armW * 0.5f, cy - armL, cx + armW * 0.5f, cy - armW * 0.25f)
        drawGlassRect(canvas, tmpRect2, 14f, palette.accentBright, up, alpha)
        // Down
        tmpRect2.set(cx - armW * 0.5f, cy + armW * 0.25f, cx + armW * 0.5f, cy + armL)
        drawGlassRect(canvas, tmpRect2, 14f, palette.accentBright, down, alpha)
        // Left
        tmpRect2.set(cx - armL, cy - armW * 0.5f, cx - armW * 0.25f, cy + armW * 0.5f)
        drawGlassRect(canvas, tmpRect2, 14f, palette.accentBright, left, alpha)
        // Right
        tmpRect2.set(cx + armW * 0.25f, cy - armW * 0.5f, cx + armL, cy + armW * 0.5f)
        drawGlassRect(canvas, tmpRect2, 14f, palette.accentBright, right, alpha)

        // Directional chevron ticks
        val tri = r * 0.14f
        paintFill.shader = null
        paintFill.color = ThemePalettes.withAlpha(if (up) Color.WHITE else palette.textSecondary, alpha)
        canvas.drawCircle(cx, cy - armL * 0.68f, tri * 0.55f, paintFill)
        paintFill.color = ThemePalettes.withAlpha(if (down) Color.WHITE else palette.textSecondary, alpha)
        canvas.drawCircle(cx, cy + armL * 0.68f, tri * 0.55f, paintFill)
        paintFill.color = ThemePalettes.withAlpha(if (left) Color.WHITE else palette.textSecondary, alpha)
        canvas.drawCircle(cx - armL * 0.68f, cy, tri * 0.55f, paintFill)
        paintFill.color = ThemePalettes.withAlpha(if (right) Color.WHITE else palette.textSecondary, alpha)
        canvas.drawCircle(cx + armL * 0.68f, cy, tri * 0.55f, paintFill)
    }

    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        turboHandler.removeCallbacksAndMessages(null)
    }
}
