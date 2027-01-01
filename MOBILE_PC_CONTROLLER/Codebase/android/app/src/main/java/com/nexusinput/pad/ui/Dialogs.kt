package com.nexusinput.pad.ui

import android.app.AlertDialog
import android.bluetooth.BluetoothDevice
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Switch
import android.widget.TextView
import com.nexusinput.pad.R
import com.nexusinput.pad.model.AppSettings
import com.nexusinput.pad.model.ControlConfig
import com.nexusinput.pad.model.ControlShape
import com.nexusinput.pad.model.ControlType
import com.nexusinput.pad.model.ControllerMode
import com.nexusinput.pad.model.GameButtons
import com.nexusinput.pad.transport.BluetoothHidTransport
import com.nexusinput.pad.transport.TransportManager
import java.util.UUID

/**
 * Glass-styled dialogs for Connections (Bluetooth HID + Wi-Fi UDP),
 * Layout Editor Add/Edit Button (including Combo Macros, Turbo & Toggle),
 * and Controller Settings.
 */
object Dialogs {

    private fun dp(ctx: Context, v: Int): Int = (v * ctx.resources.displayMetrics.density).toInt()

    private fun pillBg(fillHex: String, strokeHex: String, radiusDp: Int = 14): GradientDrawable {
        return GradientDrawable().apply {
            cornerRadius = radiusDp * 2.5f
            setColor(Color.parseColor(fillHex))
            setStroke(2, Color.parseColor(strokeHex))
        }
    }

    private fun styledButton(ctx: Context, label: String, accent: Int, solid: Boolean = false): Button {
        return Button(ctx).apply {
            text = label
            isAllCaps = false
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(if (solid) Color.parseColor("#061018") else Color.WHITE)
            background = GradientDrawable().apply {
                cornerRadius = dp(ctx, 12).toFloat()
                if (solid) {
                    setColor(accent)
                } else {
                    setColor(Color.parseColor("#2A3348"))
                    setStroke(2, ThemePalettes.withAlpha(accent, 140))
                }
            }
            setPadding(dp(ctx, 14), dp(ctx, 8), dp(ctx, 14), dp(ctx, 8))
            minimumHeight = dp(ctx, 38)
        }
    }

    private fun sectionHeader(ctx: Context, title: String, accent: Int): TextView {
        return TextView(ctx).apply {
            text = title.uppercase()
            textSize = 11f
            letterSpacing = 0.08f
            setTypeface(null, Typeface.BOLD)
            setTextColor(accent)
            setPadding(0, dp(ctx, 12), 0, dp(ctx, 6))
        }
    }

    private fun makeRoot(ctx: Context, title: String, subtitle: String?, accent: Int): Pair<ScrollView, LinearLayout> {
        val scroll = ScrollView(ctx)
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(ctx, 20), dp(ctx, 16), dp(ctx, 20), dp(ctx, 16))
        }
        val titleTv = TextView(ctx).apply {
            text = title
            textSize = 18f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
        }
        root.addView(titleTv)
        if (!subtitle.isNullOrBlank()) {
            val sub = TextView(ctx).apply {
                text = subtitle
                textSize = 12f
                setTextColor(Color.parseColor("#94A3B8"))
                setPadding(0, dp(ctx, 3), 0, dp(ctx, 6))
            }
            root.addView(sub)
        }
        val line = View(ctx).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(ctx, 1)).apply {
                topMargin = dp(ctx, 6)
                bottomMargin = dp(ctx, 6)
            }
            setBackgroundColor(ThemePalettes.withAlpha(accent, 90))
        }
        root.addView(line)
        scroll.addView(root)
        return scroll to root
    }

    fun showConnectionDialog(
        ctx: Context,
        settings: AppSettings,
        transport: TransportManager,
        discoveredPcs: List<Pair<String, String>>,
        onRequestDiscoverable: () -> Unit,
        onSaveSettings: (AppSettings) -> Unit
    ) {
        val pal = ThemePalettes.forMode(settings.mode)
        val (scroll, root) = makeRoot(
            ctx,
            "Connect to PC",
            "Wi-Fi pairs with NexusPad-PC (Xbox 360 XInput for all games) · Bluetooth HID works standalone",
            pal.accentBright
        )

        val dialog = AlertDialog.Builder(ctx, R.style.Theme_NexusPad_Dialog)
            .setView(scroll)
            .create()

        // --- BLUETOOTH HID SECTION ---
        root.addView(sectionHeader(ctx, "Bluetooth HID (Standalone — No PC App)", pal.accentBright))
        val btStatusTv = TextView(ctx).apply {
            val st = transport.bluetooth.status
            val name = transport.bluetooth.connectedDeviceName
            text = "Status: ${st.label}" + if (name != null) "  ($name)" else ""
            textSize = 13f
            setTextColor(if (st == BluetoothHidTransport.Status.CONNECTED) pal.accentBright else Color.parseColor("#CBD5E1"))
            setPadding(0, 0, 0, dp(ctx, 8))
        }
        root.addView(btStatusTv)

        val btBtnRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        val makeDiscBtn = styledButton(ctx, "Make Discoverable", pal.accentBright, false).apply {
            setOnClickListener { onRequestDiscoverable() }
        }
        val btDiscBtn = styledButton(ctx, "Disconnect BT", pal.danger, false).apply {
            setOnClickListener {
                transport.bluetooth.disconnectCurrent()
                dialog.dismiss()
            }
        }
        btBtnRow.addView(makeDiscBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { rightMargin = dp(ctx, 8) })
        btBtnRow.addView(btDiscBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(btBtnRow)

        val paired: List<BluetoothDevice> = transport.bluetooth.getPairedDevices()
        if (paired.isNotEmpty()) {
            val label = TextView(ctx).apply {
                text = "Tap a paired PC to connect:"
                textSize = 12f
                setTextColor(Color.parseColor("#94A3B8"))
                setPadding(0, dp(ctx, 8), 0, dp(ctx, 4))
            }
            root.addView(label)
            for (dev in paired.take(5)) {
                val devName = runCatching { dev.name ?: dev.address }.getOrDefault(dev.address)
                val b = styledButton(ctx, "BT  •  $devName", pal.accent, false).apply {
                    gravity = Gravity.START or Gravity.CENTER_VERTICAL
                    setOnClickListener {
                        transport.bluetooth.connectToDevice(dev)
                        dialog.dismiss()
                    }
                }
                root.addView(b, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = dp(ctx, 6)
                })
            }
        }

        // --- WI-FI UDP SECTION ---
        root.addView(sectionHeader(ctx, "Wi-Fi UDP (Native Xbox 360 XInput — All Games)", pal.accentBright))
        val wifiStatusTv = TextView(ctx).apply {
            val w = transport.wifi
            text = if (w.isConnected) "Connected to ${w.hostIp}  •  ${w.rttMs} ms RTT"
            else if (w.hostIp.isNotBlank()) "Waiting for PC at ${w.hostIp}:${settings.wifiPort}..."
            else "Enter PC IP or tap Scan LAN"
            textSize = 13f
            setTextColor(if (w.isConnected) pal.accentBright else Color.parseColor("#CBD5E1"))
            setPadding(0, 0, 0, dp(ctx, 8))
        }
        root.addView(wifiStatusTv)

        val ipRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        val ipInput = EditText(ctx).apply {
            hint = "PC IP (e.g. 192.168.1.10)"
            setText(settings.wifiHost)
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
            background = pillBg("#1C2436", "#475569", 10)
            setPadding(dp(ctx, 12), dp(ctx, 8), dp(ctx, 12), dp(ctx, 8))
            inputType = InputType.TYPE_CLASS_TEXT
            isSingleLine = true
        }
        val portInput = EditText(ctx).apply {
            hint = "Port"
            setText(settings.wifiPort.toString())
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
            background = pillBg("#1C2436", "#475569", 10)
            setPadding(dp(ctx, 10), dp(ctx, 8), dp(ctx, 10), dp(ctx, 8))
            inputType = InputType.TYPE_CLASS_NUMBER
            isSingleLine = true
        }
        ipRow.addView(ipInput, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2.3f).apply { rightMargin = dp(ctx, 8) })
        ipRow.addView(portInput, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(ipRow)

        val wifiBtnRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(ctx, 8), 0, 0)
        }
        val scanBtn = styledButton(ctx, "Scan LAN", pal.accentBright, false).apply {
            setOnClickListener {
                val port = portInput.text.toString().toIntOrNull() ?: 42420
                transport.wifi.broadcastDiscover(port)
                wifiStatusTv.text = "Scanning Wi-Fi LAN for pc_receiver..."
            }
        }
        val connectWifiBtn = styledButton(ctx, "Connect Wi-Fi", pal.accentBright, true).apply {
            setOnClickListener {
                val ip = ipInput.text.toString().trim()
                val port = (portInput.text.toString().toIntOrNull() ?: 42420).coerceIn(1024, 65535)
                settings.wifiHost = ip
                settings.wifiPort = port
                settings.wifiEnabled = true
                onSaveSettings(settings)
                transport.wifiEnabled = true
                transport.wifi.setTarget(ip, port)
                dialog.dismiss()
            }
        }
        wifiBtnRow.addView(scanBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { rightMargin = dp(ctx, 8) })
        wifiBtnRow.addView(connectWifiBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.3f))
        root.addView(wifiBtnRow)

        if (discoveredPcs.isNotEmpty()) {
            val foundLabel = TextView(ctx).apply {
                text = "Found PCs:"
                textSize = 12f
                setTextColor(Color.parseColor("#94A3B8"))
                setPadding(0, dp(ctx, 8), 0, dp(ctx, 4))
            }
            root.addView(foundLabel)
            for ((ip, pcName) in discoveredPcs) {
                val b = styledButton(ctx, "PC  •  $pcName ($ip)", pal.accentBright, false).apply {
                    gravity = Gravity.START or Gravity.CENTER_VERTICAL
                    setOnClickListener {
                        ipInput.setText(ip)
                        settings.wifiHost = ip
                        settings.wifiPort = (portInput.text.toString().toIntOrNull() ?: 42420).coerceIn(1024, 65535)
                        onSaveSettings(settings)
                        transport.wifi.setTarget(ip, settings.wifiPort)
                        dialog.dismiss()
                    }
                }
                root.addView(b, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = dp(ctx, 6)
                })
            }
        }

        val closeBtn = styledButton(ctx, "Close", Color.parseColor("#64748B"), false).apply {
            setOnClickListener { dialog.dismiss() }
        }
        root.addView(closeBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(ctx, 12)
        })

        dialog.show()
    }

    /**
     * Add a brand-new custom button OR edit an existing control (label, combo macro, shape, color, turbo, toggle, scale).
     */
    fun showControlEditorDialog(
        ctx: Context,
        mode: ControllerMode,
        existing: ControlConfig?,
        onSave: (ControlConfig) -> Unit,
        onDelete: ((ControlConfig) -> Unit)? = null
    ) {
        val pal = ThemePalettes.forMode(mode)
        val isNew = existing == null
        val target = existing?.copyMutable() ?: ControlConfig(
            id = "custom_${UUID.randomUUID().toString().take(8)}",
            type = ControlType.BUTTON,
            shape = ControlShape.CIRCLE,
            x = 0.50f,
            y = 0.72f,
            widthRatio = 0.145f,
            heightRatio = 0.145f,
            label = "M1",
            actions = mutableListOf(GameButtons.A_CROSS),
            accentHex = if (mode == ControllerMode.XBOX) "#4ADE80" else "#38BDF8",
            isCustom = true
        )

        val (scroll, root) = makeRoot(
            ctx,
            if (isNew) "Add Custom Button" else "Edit Control: ${target.label}",
            "Map single button or multi-button combo macro, Turbo rapid-fire, or Toggle latch",
            pal.accentBright
        )
        val dialog = AlertDialog.Builder(ctx, R.style.Theme_NexusPad_Dialog)
            .setView(scroll)
            .create()

        // Label
        root.addView(sectionHeader(ctx, "Label & Size", pal.accentBright))
        val labelInput = EditText(ctx).apply {
            setText(target.label)
            hint = "Button label (e.g. M1, A+B, L3)"
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
            background = pillBg("#1C2436", "#475569", 10)
            setPadding(dp(ctx, 12), dp(ctx, 8), dp(ctx, 12), dp(ctx, 8))
            isSingleLine = true
        }
        root.addView(labelInput)

        val scaleLabel = TextView(ctx).apply {
            text = "Scale: ${(target.scale * 100).toInt()}%"
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 12f
            setPadding(0, dp(ctx, 10), 0, dp(ctx, 2))
        }
        val scaleBar = SeekBar(ctx).apply {
            max = 120
            progress = ((target.scale - 0.6f) * 100f).toInt().coerceIn(0, 120)
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                    val s = 0.6f + p / 100f
                    target.scale = s
                    scaleLabel.text = "Scale: ${(s * 100).toInt()}%"
                }
                override fun onStartTrackingTouch(sb: SeekBar?) {}
                override fun onStopTrackingTouch(sb: SeekBar?) {}
            })
        }
        root.addView(scaleLabel)
        root.addView(scaleBar)

        // Shape picker for buttons
        var chosenShape = target.shape
        if (target.type == ControlType.BUTTON) {
            root.addView(sectionHeader(ctx, "Shape & Color", pal.accentBright))
            val shapeRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
            val shapes = listOf(
                ControlShape.CIRCLE to "Circle",
                ControlShape.PILL to "Pill",
                ControlShape.ROUND_RECT to "Square"
            )
            val shapeBtns = mutableListOf<Button>()
            fun refreshShapeBtns() {
                shapes.forEachIndexed { idx, (sh, _) ->
                    val active = sh == chosenShape
                    shapeBtns[idx].background = pillBg(
                        if (active) "#22344D" else "#161E2E",
                        if (active) (if (mode == ControllerMode.XBOX) "#4ADE80" else "#38BDF8") else "#334155",
                        10
                    )
                }
            }
            for ((sh, name) in shapes) {
                val b = styledButton(ctx, name, pal.accentBright, false).apply {
                    setOnClickListener {
                        chosenShape = sh
                        if (sh == ControlShape.PILL) {
                            target.widthRatio = 0.21f; target.heightRatio = 0.11f
                        } else {
                            target.widthRatio = 0.145f; target.heightRatio = 0.145f
                        }
                        refreshShapeBtns()
                    }
                }
                shapeBtns.add(b)
                shapeRow.addView(b, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    rightMargin = dp(ctx, 6)
                })
            }
            refreshShapeBtns()
            root.addView(shapeRow)

            // Color swatches
            val colors = listOf("#4ADE80", "#38BDF8", "#F87171", "#FACC15", "#E879F9", "#FB923C", "#FFFFFF")
            val colorRow = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(ctx, 10), 0, 0)
                gravity = Gravity.CENTER_VERTICAL
            }
            val swatchViews = mutableListOf<View>()
            fun refreshSwatches() {
                swatchViews.forEachIndexed { i, v ->
                    val selected = target.accentHex.equals(colors[i], ignoreCase = true)
                    v.background = GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setColor(Color.parseColor(colors[i]))
                        setStroke(if (selected) 6 else 2, if (selected) Color.WHITE else Color.parseColor("#334155"))
                    }
                }
            }
            for (hex in colors) {
                val v = View(ctx).apply {
                    setOnClickListener {
                        target.accentHex = hex
                        refreshSwatches()
                    }
                }
                swatchViews.add(v)
                colorRow.addView(v, LinearLayout.LayoutParams(dp(ctx, 30), dp(ctx, 30)).apply {
                    rightMargin = dp(ctx, 10)
                })
            }
            refreshSwatches()
            root.addView(colorRow)

            // Action / Macro Multi-Select
            root.addView(sectionHeader(ctx, "Mapped Action(s) — Select 1+ for Combo Macro", pal.accentBright))
            val selectedSet = target.actions.toMutableSet()
            val grid = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            val chunks = GameButtons.ALL_OPTIONS.chunked(3)
            for (rowItems in chunks) {
                val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
                for (opt in rowItems) {
                    val cb = CheckBox(ctx).apply {
                        text = if (mode == ControllerMode.XBOX) opt.xboxLabel else opt.ps5Label
                        textSize = 11.5f
                        setTextColor(Color.parseColor("#E2E8F0"))
                        isChecked = selectedSet.contains(opt.bit)
                        setOnCheckedChangeListener { _, checked ->
                            if (checked) selectedSet.add(opt.bit) else selectedSet.remove(opt.bit)
                        }
                    }
                    row.addView(cb, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                }
                grid.addView(row)
            }
            root.addView(grid)

            // Turbo & Toggle switches
            root.addView(sectionHeader(ctx, "Behavior", pal.accentBright))
            val turboSwitch = Switch(ctx).apply {
                text = "Turbo / Rapid-Fire"
                setTextColor(Color.WHITE)
                isChecked = target.turboEnabled
            }
            val turboHzTv = TextView(ctx).apply {
                text = "Turbo Rate: ${target.turboHz} Hz"
                setTextColor(Color.parseColor("#94A3B8"))
                textSize = 12f
            }
            val turboBar = SeekBar(ctx).apply {
                max = 25
                progress = (target.turboHz - 5).coerceIn(0, 25)
                setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                        target.turboHz = 5 + p
                        turboHzTv.text = "Turbo Rate: ${target.turboHz} Hz"
                    }
                    override fun onStartTrackingTouch(sb: SeekBar?) {}
                    override fun onStopTrackingTouch(sb: SeekBar?) {}
                })
            }
            val toggleSwitch = Switch(ctx).apply {
                text = "Toggle / Latch (tap once to hold)"
                setTextColor(Color.WHITE)
                isChecked = target.toggleMode
                setPadding(0, dp(ctx, 8), 0, 0)
            }
            turboSwitch.setOnCheckedChangeListener { _, c -> target.turboEnabled = c }
            toggleSwitch.setOnCheckedChangeListener { _, c -> target.toggleMode = c }
            root.addView(turboSwitch)
            root.addView(turboHzTv)
            root.addView(turboBar)
            root.addView(toggleSwitch)

            // Save button writes selectedSet back
            val visSwitch = Switch(ctx).apply {
                text = "Visible on screen"
                setTextColor(Color.WHITE)
                isChecked = target.visible
                setOnCheckedChangeListener { _, c -> target.visible = c }
                setPadding(0, dp(ctx, 8), 0, 0)
            }
            root.addView(visSwitch)

            val btnRow = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(ctx, 14), 0, 0)
            }
            if (!isNew && onDelete != null) {
                val delBtn = styledButton(ctx, if (target.isCustom) "Delete" else "Hide", pal.danger, false).apply {
                    setOnClickListener {
                        if (target.isCustom) onDelete(target) else {
                            target.visible = false
                            onSave(target)
                        }
                        dialog.dismiss()
                    }
                }
                btnRow.addView(delBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { rightMargin = dp(ctx, 8) })
            }
            val saveBtn = styledButton(ctx, if (isNew) "Add Button" else "Save", pal.accentBright, true).apply {
                setOnClickListener {
                    val lbl = labelInput.text.toString().trim()
                    target.label = if (lbl.isNotEmpty()) lbl else target.label
                    target.shape = chosenShape
                    target.actions = if (selectedSet.isNotEmpty()) selectedSet.toMutableList() else mutableListOf(GameButtons.A_CROSS)
                    if (!isNew && target.actions.size > 1) target.glyphType = "" // show custom macro label
                    onSave(target)
                    dialog.dismiss()
                }
            }
            btnRow.addView(saveBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.4f))
            root.addView(btnRow)
        } else {
            // Trigger / Stick / D-Pad / Touchpad quick editor
            if (target.type == ControlType.TRIGGER) {
                val analogSwitch = Switch(ctx).apply {
                    text = "Analog Slide Pressure (0–100%)"
                    setTextColor(Color.WHITE)
                    isChecked = target.analogSlide
                    setOnCheckedChangeListener { _, c -> target.analogSlide = c }
                    setPadding(0, dp(ctx, 10), 0, 0)
                }
                root.addView(analogSwitch)
            }
            val visSwitch = Switch(ctx).apply {
                text = "Visible on screen"
                setTextColor(Color.WHITE)
                isChecked = target.visible
                setOnCheckedChangeListener { _, c -> target.visible = c }
                setPadding(0, dp(ctx, 8), 0, 0)
            }
            root.addView(visSwitch)

            val saveBtn = styledButton(ctx, "Save Changes", pal.accentBright, true).apply {
                setOnClickListener {
                    val lbl = labelInput.text.toString().trim()
                    if (lbl.isNotEmpty()) target.label = lbl
                    onSave(target)
                    dialog.dismiss()
                }
            }
            root.addView(saveBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(ctx, 14)
            })
        }

        dialog.show()
    }

    fun showSettingsDialog(
        ctx: Context,
        settings: AppSettings,
        onSave: (AppSettings) -> Unit,
        onResetLayout: () -> Unit
    ) {
        val cyan = Color.parseColor("#5EE7FF")
        val violet = Color.parseColor("#7C5CFF")
        val muted = Color.parseColor("#9AA3C0")
        val (scroll, root) = makeRoot(
            ctx,
            "Settings",
            "Tune analog sensitivity, trigger pressure mode, vibration, and display.",
            cyan
        )
        root.setBackgroundColor(Color.parseColor("#0B0E17"))

        val dialog = AlertDialog.Builder(ctx, R.style.Theme_NexusPad_Dialog)
            .setView(scroll)
            .create()

        fun makeSectionCard(title: String, accentColor: Int = cyan): LinearLayout {
            root.addView(sectionHeader(ctx, title, accentColor))
            val card = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                background = GradientDrawable().apply {
                    cornerRadius = dp(ctx, 18).toFloat()
                    setColor(Color.parseColor("#161B2B"))
                    setStroke(2, Color.parseColor("#2A3350"))
                }
                setPadding(dp(ctx, 16), dp(ctx, 14), dp(ctx, 16), dp(ctx, 14))
            }
            root.addView(card, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(ctx, 10)
            })
            return card
        }

        fun addSliderRow(
            card: LinearLayout,
            labelInit: String,
            max: Int,
            progressInit: Int,
            onProgress: (Int) -> String
        ) {
            val tv = TextView(ctx).apply {
                text = labelInit
                textSize = 14f
                setTypeface(null, Typeface.BOLD)
                setTextColor(Color.parseColor("#F2F4FF"))
                setPadding(0, dp(ctx, 4), 0, dp(ctx, 4))
            }
            val bar = SeekBar(ctx).apply {
                this.max = max
                this.progress = progressInit.coerceIn(0, max)
                setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                        tv.text = onProgress(p)
                    }
                    override fun onStartTrackingTouch(sb: SeekBar?) {}
                    override fun onStopTrackingTouch(sb: SeekBar?) {}
                })
            }
            card.addView(tv)
            card.addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(ctx, 36)).apply {
                bottomMargin = dp(ctx, 6)
            })
        }

        fun addSwitchRow(card: LinearLayout, title: String, subtitle: String, checked: Boolean, onChange: (Boolean) -> Unit) {
            val sw = Switch(ctx).apply {
                text = title
                textSize = 14f
                setTextColor(Color.parseColor("#F2F4FF"))
                isChecked = checked
                minimumHeight = dp(ctx, 44)
                setOnCheckedChangeListener { _, c -> onChange(c) }
            }
            card.addView(sw)
            if (subtitle.isNotBlank()) {
                card.addView(TextView(ctx).apply {
                    text = subtitle
                    textSize = 12f
                    setTextColor(muted)
                    setPadding(0, 0, 0, dp(ctx, 8))
                })
            }
        }

        // --- CARD 1: ANALOG STICKS ---
        val stickCard = makeSectionCard("Analog Sticks", cyan)
        addSliderRow(
            stickCard,
            "Left Stick Sensitivity: ${"%.1f".format(settings.leftStickSensitivity)}x",
            15,
            ((settings.leftStickSensitivity - 0.5f) * 10f).toInt()
        ) { p ->
            val v = 0.5f + p / 10f
            settings.leftStickSensitivity = v
            "Left Stick Sensitivity: ${"%.1f".format(v)}x"
        }
        addSliderRow(
            stickCard,
            "Right Stick Sensitivity: ${"%.1f".format(settings.rightStickSensitivity)}x",
            15,
            ((settings.rightStickSensitivity - 0.5f) * 10f).toInt()
        ) { p ->
            val v = 0.5f + p / 10f
            settings.rightStickSensitivity = v
            "Right Stick Sensitivity: ${"%.1f".format(v)}x"
        }
        addSliderRow(
            stickCard,
            "Stick Deadzone: ${(settings.deadzone * 100).toInt()}%",
            30,
            (settings.deadzone * 100).toInt()
        ) { p ->
            settings.deadzone = p / 100f
            "Stick Deadzone: $p%"
        }
        addSwitchRow(stickCard, "Floating Analog Sticks", "Anchor stick wherever your thumb touches.", settings.floatingStick) {
            settings.floatingStick = it
        }
        addSwitchRow(stickCard, "Double-Tap Stick for L3 / R3", "Quickly double-tap a stick to click it.", settings.doubleTapStickClick) {
            settings.doubleTapStickClick = it
        }

        // --- CARD 2: TRIGGERS (L2/LT & R2/RT PRESSURE MODE) ---
        val trigCard = makeSectionCard("Triggers (L2/LT & R2/RT)", violet)
        addSwitchRow(
            trigCard,
            "Pressure Mode (Analog %)",
            "ON = slide for 0%–100% pressure. OFF = instant button press (0 or 100%).",
            settings.triggerPressureEnabled
        ) { settings.triggerPressureEnabled = it }

        // --- CARD 3: VIBRATION & AUDIO ---
        val fbCard = makeSectionCard("Vibration & Audio", cyan)
        addSwitchRow(fbCard, "Vibration & PC Rumble", "Enable touch haptics and game rumble feedback.", settings.vibrationEnabled) {
            settings.vibrationEnabled = it
        }
        addSliderRow(
            fbCard,
            "Vibration Strength: ${(settings.hapticStrength * 100).toInt()}%",
            100,
            (settings.hapticStrength * 100).toInt()
        ) { p ->
            settings.hapticStrength = p / 100f
            "Vibration Strength: $p%"
        }
        addSwitchRow(fbCard, "Console Startup Sound", "Play the startup chime when opening NexusPad.", settings.startupSoundEnabled) {
            settings.startupSoundEnabled = it
        }

        // --- CARD 4: DISPLAY & PERFORMANCE ---
        val perfCard = makeSectionCard("Display & Performance", violet)
        addSliderRow(
            perfCard,
            "Controls Opacity: ${(settings.controlsOpacity * 100).toInt()}%",
            65,
            ((settings.controlsOpacity - 0.35f) * 100).toInt()
        ) { p ->
            settings.controlsOpacity = 0.35f + p / 100f
            "Controls Opacity: ${35 + p}%"
        }
        addSwitchRow(perfCard, "120 Hz Polling Rate", "Ultra-low latency (OFF uses 60 Hz to save battery).", settings.pollingRateHz >= 90) {
            settings.pollingRateHz = if (it) 120 else 60
        }
        addSwitchRow(perfCard, "Snap to Grid in Editor", "OFF lets you drag controls freely anywhere.", settings.snapToGrid) {
            settings.snapToGrid = it
        }
        addSwitchRow(perfCard, "Keep Screen On", "Prevents display sleep while playing.", settings.keepScreenOn) {
            settings.keepScreenOn = it
        }

        // Footer actions
        val btnRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(ctx, 10), 0, dp(ctx, 4))
        }
        val resetBtn = styledButton(ctx, "Reset ${settings.mode.displayName} Layout", Color.parseColor("#FF8AA0"), false).apply {
            minimumHeight = dp(ctx, 48)
            setOnClickListener {
                onResetLayout()
                dialog.dismiss()
            }
        }
        val saveBtn = styledButton(ctx, "Save & Apply", cyan, true).apply {
            minimumHeight = dp(ctx, 48)
            setOnClickListener {
                onSave(settings)
                dialog.dismiss()
            }
        }
        btnRow.addView(resetBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { rightMargin = dp(ctx, 8) })
        btnRow.addView(saveBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.2f))
        root.addView(btnRow)

        dialog.show()
    }
}
