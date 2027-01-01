package com.nexusinput.pad

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.nexusinput.pad.model.AppSettings
import com.nexusinput.pad.model.ControlConfig
import com.nexusinput.pad.model.ControllerMode
import com.nexusinput.pad.model.GamepadSnapshot
import com.nexusinput.pad.model.LayoutRepository
import com.nexusinput.pad.service.HapticsEngine
import com.nexusinput.pad.transport.BluetoothHidTransport
import com.nexusinput.pad.transport.TransportManager
import com.nexusinput.pad.ui.Dialogs
import com.nexusinput.pad.ui.GamepadCanvasView
import com.nexusinput.pad.ui.ScanningGraphicView
import com.nexusinput.pad.ui.SplashOverlayView
import com.nexusinput.pad.ui.ThemePalettes

/**
 * NexusPad Android — UI-Only Redesign
 *
 * Design System:
 *   bg #0B0E17 | cards #161B2B | border #2A3350 | text #F2F4FF | muted #9AA3C0
 *   cyan #5EE7FF (dark text) | violet #7C5CFF (light text)
 *   radii: buttons 14dp, cards 18dp, touch surfaces 28dp | min touch target 44dp
 *
 * Preserves 100% of existing backend, networking, UDP/BT HID protocols, and gamepad buttons.
 * Adds Lock/Hide Top Bar toggle inside Landscape Controller screen.
 * Tabs with no backend (Touchpad, Keyboard, Media, Scan QR code) are shown honestly disabled.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var repository: LayoutRepository
    private lateinit var settings: AppSettings
    private lateinit var haptics: HapticsEngine
    private lateinit var transport: TransportManager
    private var deviceId: Int = 0
    private val uiHandler = Handler(Looper.getMainLooper())

    private lateinit var splashView: SplashOverlayView
    private lateinit var portraitShell: LinearLayout
    private lateinit var controllerScreen: FrameLayout
    private lateinit var canvasView: GamepadCanvasView

    // Shared portrait top header
    private lateinit var hdrPcNameTv: TextView
    private lateinit var hdrConnTypeTv: TextView
    private lateinit var hdrDot: View

    // Portrait tabs
    private val tabPages = mutableListOf<View>()
    private val navItems = mutableListOf<TextView>()
    private var currentTab = 0 // 0=Connect, 1=Touchpad, 2=Keyboard, 3=Media

    // Connect tab widgets
    private var connectModeWifi = true
    private lateinit var segWifiBtn: TextView
    private lateinit var segBtBtn: TextView
    private lateinit var scanGraphic: ScanningGraphicView
    private lateinit var stateBannerCard: LinearLayout
    private lateinit var stateTitleTv: TextView
    private lateinit var stateSubTv: TextView
    private lateinit var playerBadgeTv: TextView
    private lateinit var wifiControlsBox: LinearLayout
    private lateinit var btControlsBox: LinearLayout
    private lateinit var homeIpInput: EditText
    private lateinit var homePortInput: EditText
    private lateinit var foundPcsContainer: LinearLayout
    private lateinit var btDevicesContainer: LinearLayout
    private lateinit var playBtn: Button
    private lateinit var xboxProfileBtn: TextView
    private lateinit var ps5ProfileBtn: TextView

    // Landscape Controller HUD + Lock/Hide toggle
    private lateinit var topHud: LinearLayout
    private lateinit var unlockHudPill: TextView
    private var hudLocked = false
    private lateinit var statusPill: TextView
    private lateinit var xboxTab: TextView
    private lateinit var ps5Tab: TextView
    private lateinit var editBtn: TextView
    private lateinit var editorDock: LinearLayout
    private lateinit var editSelectedBtn: Button
    private lateinit var scaleMinusBtn: Button
    private lateinit var scalePlusBtn: Button
    private lateinit var gridToggleBtn: Button
    private lateinit var editorHintTv: TextView

    private var inPlayMode = false
    private var isScanning = false
    private var btStatus = BluetoothHidTransport.Status.OFF
    private var btDeviceName: String? = null
    private var wifiConnected = false
    private var wifiRttMs = -1
    private var assignedSlot = 0
    private var lastErrorMessage: String? = null
    private var permissionDenied = false
    private val discoveredPcs = mutableListOf<Pair<String, String>>()
    private var selectedControl: ControlConfig? = null

    private val btPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        if (results.values.all { it }) {
            permissionDenied = false
            lastErrorMessage = null
            transport.bluetooth.start(true)
        } else {
            permissionDenied = true
            lastErrorMessage = "Bluetooth permission denied. Allow Nearby Devices in Settings, or use Wi-Fi."
        }
        refreshAllUi()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        repository = LayoutRepository(this)
        deviceId = repository.getOrCreateDeviceId()
        settings = repository.loadSettings()
        haptics = HapticsEngine(this).apply {
            enabled = settings.vibrationEnabled
            strength = settings.hapticStrength
        }

        transport = TransportManager(
            context = this,
            deviceId = deviceId,
            onBtStatus = { st, name ->
                val wasConn = isAnyConnected()
                btStatus = st
                btDeviceName = name
                if (st == BluetoothHidTransport.Status.ERROR) {
                    lastErrorMessage = "Bluetooth HID failed to start. Toggle Bluetooth or use Wi-Fi."
                } else if (st == BluetoothHidTransport.Status.CONNECTED) {
                    lastErrorMessage = null
                } else if (wasConn && !isAnyConnected() && inPlayMode) {
                    Toast.makeText(this, "Controller disconnected", Toast.LENGTH_SHORT).show()
                }
                refreshAllUi()
            },
            onWifiStatus = { connected, host, rtt ->
                val wasConn = isAnyConnected()
                wifiConnected = connected
                wifiRttMs = rtt
                if (connected) {
                    isScanning = false
                    lastErrorMessage = null
                } else if (host.isNotBlank() && wasConn && !isAnyConnected()) {
                    assignedSlot = 0
                    lastErrorMessage = "Lost Wi-Fi link to $host. Check NexusPad Desktop and retry."
                    if (inPlayMode) Toast.makeText(this, "Wi-Fi lost — check PC app", Toast.LENGTH_SHORT).show()
                }
                refreshAllUi()
            },
            onRumble = { large, small -> haptics.playRumble(large, small) },
            onPcDiscovered = { ip, pcName ->
                runOnUiThread {
                    if (discoveredPcs.none { it.first == ip }) {
                        discoveredPcs.add(ip to pcName)
                        rebuildFoundPcsList()
                    }
                    refreshAllUi()
                }
            },
            onPlayerAssigned = { slot ->
                if (assignedSlot != slot) {
                    assignedSlot = slot
                    refreshAllUi()
                    Toast.makeText(this, "Assigned as Player $slot (P$slot)", Toast.LENGTH_SHORT).show()
                }
            }
        )

        buildRootViews()
        applyKeepScreenOn()

        val initialControls = repository.loadLayout(settings.mode)
        canvasView.haptics = haptics
        canvasView.applyConfig(settings, initialControls)
        selectTab(0)
        refreshAllUi()

        val hasBt = hasBtPermissions()
        transport.start(hasBt, settings.wifiHost, settings.wifiPort, settings.pollingRateHz)
        triggerScanLan()

        splashView.play(playSound = settings.startupSoundEnabled) {
            if (!hasBtPermissions()) requestBtPermissions()
        }
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
    private fun isAnyConnected(): Boolean = wifiConnected || btStatus == BluetoothHidTransport.Status.CONNECTED

    private fun boxBg(fillHex: String, strokeHex: String, radiusDp: Int = 18, strokePx: Int = 2): GradientDrawable {
        return GradientDrawable().apply {
            cornerRadius = dp(radiusDp).toFloat()
            setColor(Color.parseColor(fillHex))
            setStroke(strokePx, Color.parseColor(strokeHex))
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun attachPressScale(view: View) {
        view.setOnTouchListener { v, ev ->
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> if (v.isEnabled) v.animate().scaleX(0.965f).scaleY(0.965f).setDuration(90).start()
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> v.animate().scaleX(1f).scaleY(1f).setDuration(120).start()
            }
            false
        }
    }

    private fun makeBtn(label: String, fillHex: String, textHex: String, strokeHex: String? = null, enabledBtn: Boolean = true): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            isEnabled = enabledBtn
            alpha = if (enabledBtn) 1f else 0.42f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor(textHex))
            background = GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                setColor(Color.parseColor(fillHex))
                if (strokeHex != null) setStroke(2, Color.parseColor(strokeHex))
            }
            setPadding(dp(16), dp(10), dp(16), dp(10))
            minimumHeight = dp(48)
            attachPressScale(this)
        }
    }

    private fun triggerScanLan() {
        isScanning = true
        val port = if (::homePortInput.isInitialized) {
            (homePortInput.text.toString().toIntOrNull() ?: settings.wifiPort).coerceIn(1024, 65535)
        } else settings.wifiPort
        settings.wifiPort = port
        transport.wifi.broadcastDiscover(port)
        refreshAllUi()
        uiHandler.removeCallbacksAndMessages("scan_done")
        uiHandler.postAtTime({
            isScanning = false
            refreshAllUi()
        }, "scan_done", android.os.SystemClock.uptimeMillis() + 3000L)
    }

    private fun buildRootViews() {
        val root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#0B0E17")) }

        portraitShell = buildPortraitShell()
        controllerScreen = buildControllerScreen().apply { visibility = View.GONE }
        splashView = SplashOverlayView(this)

        root.addView(portraitShell, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(controllerScreen, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(splashView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)
    }

    // ------------------------------------------------------------------
    // PORTRAIT SHELL + PERSISTENT BOTTOM NAV
    // ------------------------------------------------------------------
    private fun buildPortraitShell(): LinearLayout {
        val shell = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0B0E17"))
        }

        // Persistent Header (PC Name + Connection Type + Settings gear)
        val hdr = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(10))
        }
        val logo = ImageView(this).apply { setImageResource(R.drawable.nexuspad_logo) }
        hdr.addView(logo, LinearLayout.LayoutParams(dp(36), dp(36)).apply { rightMargin = dp(10) })

        val meta = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        hdrPcNameTv = TextView(this).apply {
            text = "NexusPad"
            textSize = 18f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#F2F4FF"))
        }
        hdrConnTypeTv = TextView(this).apply {
            text = "Disconnected"
            textSize = 12f
            setTextColor(Color.parseColor("#9AA3C0"))
        }
        meta.addView(hdrPcNameTv); meta.addView(hdrConnTypeTv)
        hdr.addView(meta, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))

        hdrDot = View(this).apply {
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#9AA3C0")) }
        }
        hdr.addView(hdrDot, LinearLayout.LayoutParams(dp(10), dp(10)).apply { rightMargin = dp(12) })

        val gear = TextView(this).apply {
            text = "⚙"; textSize = 19f; gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#F2F4FF"))
            background = boxBg("#161B2B", "#2A3350", 14)
            setOnClickListener { openSettingsDialog() }
        }
        hdr.addView(gear, LinearLayout.LayoutParams(dp(44), dp(44)))
        shell.addView(hdr)

        // Swappable Tab Body
        val body = FrameLayout(this)
        val pConnect = buildConnectTab()
        val pTouch = buildTouchpadTab()
        val pKey = buildKeyboardTab()
        val pMedia = buildMediaTab()
        tabPages.addAll(listOf(pConnect, pTouch, pKey, pMedia))
        for (p in tabPages) {
            body.addView(p, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        }
        shell.addView(body, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        // Persistent Bottom Navigation (4 tabs, >= 48dp touch targets)
        val nav = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setBackgroundColor(Color.parseColor("#111625"))
            setPadding(dp(8), dp(8), dp(8), dp(10))
        }
        val topLine = View(this).apply { setBackgroundColor(Color.parseColor("#2A3350")) }
        shell.addView(topLine, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 2))

        val labels = listOf("Connect", "Touchpad", "Keyboard", "Media")
        labels.forEachIndexed { idx, label ->
            val tv = TextView(this).apply {
                text = label
                textSize = 13f
                gravity = Gravity.CENTER
                setTypeface(null, Typeface.BOLD)
                minimumHeight = dp(48)
                setOnClickListener { selectTab(idx) }
            }
            navItems.add(tv)
            nav.addView(tv, LinearLayout.LayoutParams(0, dp(48), 1f).apply {
                if (idx > 0) leftMargin = dp(4)
            })
        }
        shell.addView(nav)
        return shell
    }

    private fun selectTab(idx: Int) {
        currentTab = idx
        tabPages.forEachIndexed { i, v -> v.visibility = if (i == idx) View.VISIBLE else View.GONE }
        navItems.forEachIndexed { i, tv ->
            val active = i == idx
            tv.setTextColor(Color.parseColor(if (active) "#0B0E17" else "#9AA3C0"))
            tv.background = if (active) boxBg("#5EE7FF", "#5EE7FF", 14, 0) else null
        }
    }

    // ------------------------------------------------------------------
    // TAB 0 — CONNECT (100% live existing functions + disabled Scan QR)
    // ------------------------------------------------------------------
    private fun buildConnectTab(): ScrollView {
        val scroll = ScrollView(this).apply { isFillViewport = true }
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(24))
        }

        // Wi-Fi / Bluetooth Segmented Toggle
        val seg = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            background = boxBg("#161B2B", "#2A3350", 14)
            setPadding(dp(4), dp(4), dp(4), dp(4))
        }
        segWifiBtn = TextView(this).apply {
            text = "Wi-Fi"; textSize = 14f; gravity = Gravity.CENTER; setTypeface(null, Typeface.BOLD)
            minimumHeight = dp(44)
            setOnClickListener { connectModeWifi = true; refreshAllUi() }
        }
        segBtBtn = TextView(this).apply {
            text = "Bluetooth"; textSize = 14f; gravity = Gravity.CENTER; setTypeface(null, Typeface.BOLD)
            minimumHeight = dp(44)
            setOnClickListener { connectModeWifi = false; refreshAllUi() }
        }
        seg.addView(segWifiBtn, LinearLayout.LayoutParams(0, dp(44), 1f))
        seg.addView(segBtBtn, LinearLayout.LayoutParams(0, dp(44), 1f))
        col.addView(seg, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(16) })

        // Circular Cyan-to-Violet Scanning Graphic
        scanGraphic = ScanningGraphicView(this)
        col.addView(scanGraphic, LinearLayout.LayoutParams(dp(164), dp(164)).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            bottomMargin = dp(12)
        })

        // Status Card (Searching / Not Found / Connecting / Connected / Disconnected / Denied / Error)
        stateBannerCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = boxBg("#161B2B", "#2A3350", 18)
        }
        val stTop = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        stateTitleTv = TextView(this).apply {
            text = "Searching…"
            textSize = 16f; setTypeface(null, Typeface.BOLD); setTextColor(Color.parseColor("#F2F4FF"))
        }
        playerBadgeTv = TextView(this).apply {
            text = "P1"; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#0B0E17")); setPadding(dp(10), dp(4), dp(10), dp(4))
            visibility = View.GONE
        }
        stTop.addView(stateTitleTv, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        stTop.addView(playerBadgeTv)
        stateSubTv = TextView(this).apply {
            text = "Tap Scan LAN or enter your PC IP below."
            textSize = 13f; setTextColor(Color.parseColor("#9AA3C0")); setPadding(0, dp(4), 0, 0)
        }
        stateBannerCard.addView(stTop); stateBannerCard.addView(stateSubTv)
        col.addView(stateBannerCard, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(16) })

        // Primary PLAY Button (existing enterPlayMode)
        playBtn = makeBtn("PLAY  (OPEN CONTROLLER)", "#5EE7FF", "#0B0E17").apply {
            setOnClickListener { enterPlayMode() }
        }
        col.addView(playBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)).apply { bottomMargin = dp(12) })

        // Xbox / PS5 Profile Toggle (existing switchMode)
        val profRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        xboxProfileBtn = TextView(this).apply {
            text = "Xbox UI"; textSize = 14f; gravity = Gravity.CENTER; setTypeface(null, Typeface.BOLD)
            minimumHeight = dp(46)
            setOnClickListener { switchMode(ControllerMode.XBOX) }
        }
        ps5ProfileBtn = TextView(this).apply {
            text = "PS5 UI"; textSize = 14f; gravity = Gravity.CENTER; setTypeface(null, Typeface.BOLD)
            minimumHeight = dp(46)
            setOnClickListener { switchMode(ControllerMode.PS5) }
        }
        profRow.addView(xboxProfileBtn, LinearLayout.LayoutParams(0, dp(46), 1f).apply { rightMargin = dp(8) })
        profRow.addView(ps5ProfileBtn, LinearLayout.LayoutParams(0, dp(46), 1f))
        col.addView(profRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(16) })

        // Wi-Fi Panel
        wifiControlsBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
            background = boxBg("#161B2B", "#2A3350", 18)
        }
        val ipRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, 0, 0, dp(10)) }
        homeIpInput = EditText(this).apply {
            hint = "PC IP address"; setText(settings.wifiHost); textSize = 15f
            setTextColor(Color.parseColor("#F2F4FF")); setHintTextColor(Color.parseColor("#6B7596"))
            background = boxBg("#0B0E17", "#2A3350", 14)
            setPadding(dp(14), dp(10), dp(14), dp(10)); minimumHeight = dp(46)
            inputType = InputType.TYPE_CLASS_TEXT; isSingleLine = true
        }
        homePortInput = EditText(this).apply {
            hint = "Port"; setText(settings.wifiPort.toString()); textSize = 15f
            setTextColor(Color.parseColor("#F2F4FF")); setHintTextColor(Color.parseColor("#6B7596"))
            background = boxBg("#0B0E17", "#2A3350", 14)
            setPadding(dp(12), dp(10), dp(12), dp(10)); minimumHeight = dp(46)
            inputType = InputType.TYPE_CLASS_NUMBER; isSingleLine = true
        }
        ipRow.addView(homeIpInput, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2.2f).apply { rightMargin = dp(8) })
        ipRow.addView(homePortInput, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        wifiControlsBox.addView(ipRow)

        val wBtns = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val scanBtn = makeBtn("Scan LAN", "#222A42", "#F2F4FF", "#2A3350").apply { setOnClickListener { triggerScanLan() } }
        val connBtn = makeBtn("Connect", "#5EE7FF", "#0B0E17").apply {
            setOnClickListener {
                val ip = homeIpInput.text.toString().trim()
                val port = (homePortInput.text.toString().toIntOrNull() ?: 42420).coerceIn(1024, 65535)
                if (ip.isBlank()) {
                    lastErrorMessage = "Enter your PC IP address or tap Scan LAN."
                    refreshAllUi(); return@setOnClickListener
                }
                settings.wifiHost = ip; settings.wifiPort = port; settings.wifiEnabled = true
                repository.saveSettings(settings)
                transport.wifiEnabled = true
                transport.wifi.setTarget(ip, port)
                lastErrorMessage = null
                refreshAllUi()
            }
        }
        wBtns.addView(scanBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { rightMargin = dp(8) })
        wBtns.addView(connBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.2f))
        wifiControlsBox.addView(wBtns)

        foundPcsContainer = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(10), 0, 0) }
        wifiControlsBox.addView(foundPcsContainer)
        col.addView(wifiControlsBox, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) })

        // Bluetooth Panel
        btControlsBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
            background = boxBg("#161B2B", "#2A3350", 18)
            visibility = View.GONE
        }
        val pairBtn = makeBtn("Make Bluetooth Discoverable", "#7C5CFF", "#F2F4FF").apply {
            setOnClickListener { requestBluetoothDiscoverable() }
        }
        btControlsBox.addView(pairBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)).apply { bottomMargin = dp(10) })
        btDevicesContainer = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        btControlsBox.addView(btDevicesContainer)
        col.addView(btControlsBox, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) })

        // Disabled Scan QR Code button (honest backend gap)
        val qrBtn = makeBtn("Scan QR code (disabled — no backend)", "#161B2B", "#9AA3C0", "#2A3350", enabledBtn = false)
        col.addView(qrBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)).apply { bottomMargin = dp(10) })

        val customBtn = makeBtn("Customize Controller Layout", "#161B2B", "#F2F4FF", "#2A3350").apply {
            setOnClickListener { enterPlayMode(forcePreviewEditor = true) }
        }
        col.addView(customBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)))

        scroll.addView(col)
        return scroll
    }

    // ------------------------------------------------------------------
    // TAB 1 — TOUCHPAD (LIVE Win32 SendInput backend!)
    // ------------------------------------------------------------------
    @SuppressLint("ClickableViewAccessibility")
    private fun buildTouchpadTab(): LinearLayout {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(16))
        }

        var lastX = 0f
        var lastY = 0f
        var downX = 0f
        var downY = 0f
        var downTime = 0L
        var moved = false
        var twoFinger = false

        val pad = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
            background = boxBg("#161B2B", "#2A3350", 28)
            addView(TextView(this@MainActivity).apply {
                text = "Touchpad"
                textSize = 18f; setTypeface(null, Typeface.BOLD); setTextColor(Color.parseColor("#F2F4FF"))
            })
            addView(TextView(this@MainActivity).apply {
                text = "1 finger: move · tap: left click · 2 fingers: scroll"
                textSize = 13f; setTextColor(Color.parseColor("#9AA3C0")); setPadding(0, dp(6), 0, 0)
            })
            setOnTouchListener { _, ev ->
                if (!wifiConnected) {
                    if (ev.actionMasked == MotionEvent.ACTION_UP) {
                        Toast.makeText(this@MainActivity, "Connect via Wi-Fi on Connect tab first", Toast.LENGTH_SHORT).show()
                    }
                    return@setOnTouchListener true
                }
                when (ev.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        lastX = ev.x; lastY = ev.y
                        downX = ev.x; downY = ev.y
                        downTime = System.currentTimeMillis()
                        moved = false; twoFinger = false
                    }
                    MotionEvent.ACTION_POINTER_DOWN -> {
                        twoFinger = true
                        lastY = (ev.getY(0) + ev.getY(1)) * 0.5f
                    }
                    MotionEvent.ACTION_MOVE -> {
                        if (ev.pointerCount >= 2 || twoFinger) {
                            val cy = if (ev.pointerCount >= 2) (ev.getY(0) + ev.getY(1)) * 0.5f else ev.y
                            val dy = ((lastY - cy) * 1.4f).toInt()
                            if (dy != 0) {
                                transport.wifi.sendMouse(4, 0, -dy)
                                lastY = cy; moved = true
                            }
                        } else {
                            val dx = (ev.x - lastX).toInt()
                            val dy = (ev.y - lastY).toInt()
                            if (dx != 0 || dy != 0) {
                                transport.wifi.sendMouse(0, dx, dy)
                                lastX = ev.x; lastY = ev.y
                                if (kotlin.math.hypot(ev.x - downX, ev.y - downY) > 10f) moved = true
                            }
                        }
                    }
                    MotionEvent.ACTION_UP -> {
                        if (!moved && !twoFinger && (System.currentTimeMillis() - downTime) < 260L) {
                            transport.wifi.sendMouse(1)
                            haptics.tapLight()
                        }
                    }
                }
                true
            }
        }
        col.addView(pad, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f).apply { bottomMargin = dp(12) })

        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(makeBtn("Left click", "#161B2B", "#F2F4FF", "#2A3350").apply {
            setOnClickListener { transport.wifi.sendMouse(1); haptics.tapLight() }
        }, LinearLayout.LayoutParams(0, dp(52), 1f).apply { rightMargin = dp(8) })
        row.addView(makeBtn("Scroll ↑", "#161B2B", "#5EE7FF", "#2A3350").apply {
            setOnClickListener { transport.wifi.sendMouse(4, 0, 10); haptics.tapLight() }
        }, LinearLayout.LayoutParams(0, dp(52), 0.85f).apply { rightMargin = dp(6) })
        row.addView(makeBtn("Scroll ↓", "#161B2B", "#5EE7FF", "#2A3350").apply {
            setOnClickListener { transport.wifi.sendMouse(4, 0, -10); haptics.tapLight() }
        }, LinearLayout.LayoutParams(0, dp(52), 0.85f).apply { rightMargin = dp(8) })
        row.addView(makeBtn("Right click", "#161B2B", "#F2F4FF", "#2A3350").apply {
            setOnClickListener { transport.wifi.sendMouse(2); haptics.tapLight() }
        }, LinearLayout.LayoutParams(0, dp(52), 1f))
        col.addView(row)
        return col
    }

    // ------------------------------------------------------------------
    // TAB 2 — KEYBOARD (LIVE Win32 SendInput backend!)
    // ------------------------------------------------------------------
    private fun buildKeyboardTab(): ScrollView {
        val scroll = ScrollView(this)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(16))
        }

        // Sticky modifiers (bit0=Ctrl, bit1=Alt, bit2=Shift, bit3=Win)
        var modFlags = 0
        val modButtons = mutableMapOf<Int, Button>()

        fun refreshMods() {
            modButtons.forEach { (bit, btn) ->
                val on = (modFlags and bit) != 0
                btn.background = boxBg(if (on) "#7C5CFF" else "#161B2B", if (on) "#7C5CFF" else "#2A3350", 10)
                btn.setTextColor(Color.parseColor("#F2F4FF"))
            }
        }

        fun sendVk(vk: Int, extraMod: Int = 0) {
            if (!wifiConnected) {
                Toast.makeText(this, "Connect via Wi-Fi on Connect tab first", Toast.LENGTH_SHORT).show()
                return
            }
            transport.wifi.sendKey(modFlags or extraMod, vk)
            haptics.tapLight()
            if (extraMod == 0 && modFlags != 0) {
                modFlags = 0
                refreshMods()
            }
        }

        // Text input + Send button
        val inputRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val input = EditText(this).apply {
            hint = "Type text to send to PC…"
            textSize = 15f
            setTextColor(Color.parseColor("#F2F4FF")); setHintTextColor(Color.parseColor("#6B7596"))
            background = boxBg("#161B2B", "#2A3350", 14)
            setPadding(dp(14), dp(12), dp(14), dp(12)); minimumHeight = dp(48)
            isSingleLine = true
        }
        val sendBtn = makeBtn("Send", "#5EE7FF", "#0B0E17").apply {
            setOnClickListener {
                val txt = input.text.toString()
                if (txt.isNotEmpty()) {
                    if (!wifiConnected) {
                        Toast.makeText(this@MainActivity, "Connect via Wi-Fi first", Toast.LENGTH_SHORT).show()
                        return@setOnClickListener
                    }
                    transport.wifi.sendText(txt)
                    haptics.tapLight()
                    input.setText("")
                }
            }
        }
        inputRow.addView(input, LinearLayout.LayoutParams(0, dp(48), 1f).apply { rightMargin = dp(8) })
        inputRow.addView(sendBtn, LinearLayout.LayoutParams(dp(84), dp(48)))
        col.addView(inputRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) })

        // Shortcuts Row: Copy, Paste, Undo, Alt+Tab
        val scRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        listOf(
            Triple("Copy", 0x43, 1),      // Ctrl+C
            Triple("Paste", 0x56, 1),     // Ctrl+V
            Triple("Undo", 0x5A, 1),      // Ctrl+Z
            Triple("Alt+Tab", 0x09, 2)    // Alt+Tab
        ).forEachIndexed { idx, (lbl, vk, mod) ->
            val b = makeBtn(lbl, "#1C243D", "#5EE7FF", "#2A3350").apply {
                textSize = 12f
                setPadding(dp(6), 0, dp(6), 0)
                setOnClickListener { sendVk(vk, mod) }
            }
            scRow.addView(b, LinearLayout.LayoutParams(0, dp(46), 1f).apply { if (idx > 0) leftMargin = dp(6) })
        }
        col.addView(scRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(10) })

        fun addKeyRow(keys: List<Pair<String, Int>>) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            keys.forEachIndexed { idx, (k, vk) ->
                val b = Button(this).apply {
                    text = k; isAllCaps = false
                    textSize = if (k.length > 2) 11f else 13f
                    setTypeface(null, Typeface.BOLD)
                    setTextColor(Color.parseColor("#F2F4FF"))
                    background = boxBg("#161B2B", "#2A3350", 10)
                    minimumHeight = dp(46); setPadding(dp(2), 0, dp(2), 0)
                    setOnClickListener { sendVk(vk) }
                }
                val wt = when (k) { "Space" -> 2.8f; "Enter", "Bksp" -> 1.4f; else -> 1f }
                row.addView(b, LinearLayout.LayoutParams(0, dp(46), wt).apply { if (idx > 0) leftMargin = dp(4) })
            }
            col.addView(row, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(6) })
        }

        addKeyRow(listOf("Esc" to 0x1B, "Tab" to 0x09, "Del" to 0x2E, "↑" to 0x26, "←" to 0x25, "↓" to 0x28, "→" to 0x27))
        addKeyRow(('1'..'9').map { it.toString() to it.code } + listOf("0" to 0x30))
        addKeyRow("QWERTYUIOP".map { it.toString() to it.code })
        addKeyRow("ASDFGHJKL".map { it.toString() to it.code })
        addKeyRow("ZXCVBNM".map { it.toString() to it.code } + listOf("Bksp" to 0x08))

        // Bottom row: latchable Ctrl, Win, Alt + Space + Enter
        val botRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        listOf("Ctrl" to 1, "Win" to 8, "Alt" to 2).forEach { (lbl, bit) ->
            val b = Button(this).apply {
                text = lbl; isAllCaps = false; textSize = 12f; setTypeface(null, Typeface.BOLD)
                setTextColor(Color.parseColor("#F2F4FF"))
                background = boxBg("#161B2B", "#2A3350", 10)
                minimumHeight = dp(48); setPadding(dp(2), 0, dp(2), 0)
                setOnClickListener {
                    modFlags = modFlags xor bit
                    refreshMods()
                    haptics.tapLight()
                }
            }
            modButtons[bit] = b
            botRow.addView(b, LinearLayout.LayoutParams(0, dp(48), 1f).apply { rightMargin = dp(4) })
        }
        botRow.addView(Button(this).apply {
            text = "Space"; isAllCaps = false; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#F2F4FF")); background = boxBg("#161B2B", "#2A3350", 10)
            setOnClickListener { sendVk(0x20) }
        }, LinearLayout.LayoutParams(0, dp(48), 2.3f).apply { rightMargin = dp(4) })
        botRow.addView(Button(this).apply {
            text = "Enter"; isAllCaps = false; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#0B0E17")); background = boxBg("#5EE7FF", "#5EE7FF", 10, 0)
            setOnClickListener { sendVk(0x0D) }
        }, LinearLayout.LayoutParams(0, dp(48), 1.4f))
        col.addView(botRow)

        scroll.addView(col)
        return scroll
    }

    // ------------------------------------------------------------------
    // TAB 3 — MEDIA (LIVE Win32 SendInput backend!)
    // ------------------------------------------------------------------
    private fun buildMediaTab(): LinearLayout {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(8), dp(16), dp(16))
        }

        fun fireMedia(cmd: Int) {
            if (!wifiConnected) {
                Toast.makeText(this, "Connect via Wi-Fi on Connect tab first", Toast.LENGTH_SHORT).show()
                return
            }
            transport.wifi.sendMedia(cmd)
            haptics.tapPress()
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
            setPadding(dp(20), dp(26), dp(20), dp(26))
            background = boxBg("#161B2B", "#2A3350", 28)
        }
        card.addView(TextView(this).apply {
            text = "Media Controls"
            textSize = 20f; setTypeface(null, Typeface.BOLD); setTextColor(Color.parseColor("#F2F4FF"))
            setPadding(0, 0, 0, dp(6))
        })
        card.addView(TextView(this).apply {
            text = "Controls PC playback and system volume over Wi-Fi."
            textSize = 13f; setTextColor(Color.parseColor("#9AA3C0")); setPadding(0, 0, 0, dp(22))
        })

        val transportRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        transportRow.addView(makeBtn("Prev", "#222A42", "#F2F4FF", "#2A3350").apply {
            setOnClickListener { fireMedia(1) }
        }, LinearLayout.LayoutParams(0, dp(56), 1f).apply { rightMargin = dp(8) })
        transportRow.addView(makeBtn("Play / Pause", "#7C5CFF", "#F2F4FF").apply {
            setOnClickListener { fireMedia(0) }
        }, LinearLayout.LayoutParams(0, dp(60), 1.4f).apply { rightMargin = dp(8) })
        transportRow.addView(makeBtn("Next", "#222A42", "#F2F4FF", "#2A3350").apply {
            setOnClickListener { fireMedia(2) }
        }, LinearLayout.LayoutParams(0, dp(56), 1f))
        card.addView(transportRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(16) })

        val volRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        volRow.addView(makeBtn("Vol −", "#222A42", "#5EE7FF", "#2A3350").apply {
            setOnClickListener { fireMedia(4) }
        }, LinearLayout.LayoutParams(0, dp(52), 1f).apply { rightMargin = dp(8) })
        volRow.addView(makeBtn("Mute", "#222A42", "#F2F4FF", "#2A3350").apply {
            setOnClickListener { fireMedia(5) }
        }, LinearLayout.LayoutParams(0, dp(52), 1f).apply { rightMargin = dp(8) })
        volRow.addView(makeBtn("Vol +", "#222A42", "#5EE7FF", "#2A3350").apply {
            setOnClickListener { fireMedia(3) }
        }, LinearLayout.LayoutParams(0, dp(52), 1f))
        card.addView(volRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        col.addView(card)
        return col
    }

    private fun rebuildFoundPcsList() {
        foundPcsContainer.removeAllViews()
        for ((ip, pcName) in discoveredPcs) {
            val b = makeBtn("Connect  ·  $pcName ($ip)", "#13222E", "#5EE7FF", "#2E526B").apply {
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                setOnClickListener {
                    homeIpInput.setText(ip)
                    settings.wifiHost = ip
                    settings.wifiPort = (homePortInput.text.toString().toIntOrNull() ?: 42420).coerceIn(1024, 65535)
                    repository.saveSettings(settings)
                    transport.wifi.setTarget(ip, settings.wifiPort, pcName)
                    lastErrorMessage = null
                    refreshAllUi()
                }
            }
            foundPcsContainer.addView(b, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)).apply { bottomMargin = dp(8) })
        }
    }

    private fun rebuildBtList() {
        btDevicesContainer.removeAllViews()
        val paired = transport.bluetooth.getPairedDevices()
        if (paired.isEmpty()) {
            btDevicesContainer.addView(TextView(this).apply {
                text = if (permissionDenied) "Bluetooth permission denied — allow it in Settings." else "No paired PC found yet. Tap Discoverable above."
                textSize = 13f; setTextColor(Color.parseColor("#9AA3C0"))
            })
            return
        }
        for (dev in paired.take(5)) {
            val nm = runCatching { dev.name ?: dev.address }.getOrDefault(dev.address)
            val b = makeBtn("Pair / Connect  ·  $nm", "#1C243D", "#F2F4FF", "#2A3350").apply {
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                setOnClickListener { transport.bluetooth.connectToDevice(dev) }
            }
            btDevicesContainer.addView(b, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)).apply { bottomMargin = dp(8) })
        }
    }

    // ------------------------------------------------------------------
    // LANDSCAPE CONTROLLER SCREEN (buttons UNTOUCHED + Lock/Hide HUD!)
    // ------------------------------------------------------------------
    private fun buildControllerScreen(): FrameLayout {
        val root = FrameLayout(this)

        canvasView = GamepadCanvasView(this).apply {
            listener = object : GamepadCanvasView.Listener {
                override fun onSnapshot(snapshot: GamepadSnapshot, force: Boolean) = transport.submitState(snapshot, force)
                override fun onControlSelected(control: ControlConfig?) {
                    selectedControl = control
                    updateEditorDock()
                }
                override fun onLayoutChanged(controls: List<ControlConfig>) {
                    repository.saveLayout(settings.mode, controls)
                }
            }
        }
        root.addView(canvasView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        // Top HUD Bar (can be locked/hidden so nothing disturbs gameplay!)
        topHud = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(8), dp(12), dp(8))
        }
        val homeBtn = makeHudChip("◀ Home") { exitPlayMode() }
        statusPill = TextView(this).apply {
            text = "● Ready"; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#F2F4FF"))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            setOnClickListener { openConnectionDialog() }
        }
        topHud.addView(homeBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { rightMargin = dp(6) })
        topHud.addView(statusPill)
        topHud.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))

        val switcher = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            background = boxBg("#CC161B2B", "#2A3350", 14)
            setPadding(dp(3), dp(3), dp(3), dp(3))
        }
        xboxTab = TextView(this).apply {
            text = "Xbox"; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setPadding(dp(14), dp(6), dp(14), dp(6))
            setOnClickListener { switchMode(ControllerMode.XBOX) }
        }
        ps5Tab = TextView(this).apply {
            text = "PS5"; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setPadding(dp(14), dp(6), dp(14), dp(6))
            setOnClickListener { switchMode(ControllerMode.PS5) }
        }
        switcher.addView(xboxTab); switcher.addView(ps5Tab)
        topHud.addView(switcher)
        topHud.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))

        val addBtn = makeHudChip("+ Add") {
            Dialogs.showControlEditorDialog(this, settings.mode, null, onSave = { cfg ->
                canvasView.addCustomControl(cfg)
                Toast.makeText(this, "Added ${cfg.label}", Toast.LENGTH_SHORT).show()
            })
        }
        editBtn = makeHudChip("Edit") {
            canvasView.editMode = !canvasView.editMode
            editorDock.visibility = if (canvasView.editMode) View.VISIBLE else View.GONE
            refreshAllUi()
        }
        val lockBtn = makeHudChip("🔒 Lock") { setHudLocked(true) }
        val gearBtn = makeHudChip("⚙") { openSettingsDialog() }

        topHud.addView(addBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { rightMargin = dp(6) })
        topHud.addView(editBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { rightMargin = dp(6) })
        topHud.addView(lockBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { rightMargin = dp(6) })
        topHud.addView(gearBtn)
        root.addView(topHud, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP))

        // Tiny unobtrusive unlock pill shown only when top bar is locked/hidden
        unlockHudPill = TextView(this).apply {
            text = "🔓"
            textSize = 14f
            gravity = Gravity.CENTER
            alpha = 0.72f
            setPadding(dp(12), dp(6), dp(12), dp(6))
            background = boxBg("#99161B2B", "#2A3350", 14)
            visibility = View.GONE
            setOnClickListener { setHudLocked(false) }
        }
        root.addView(unlockHudPill, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply {
            topMargin = dp(6)
        })

        // Floating Editor Bottom Dock
        editorDock = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = boxBg("#E6161B2B", "#2A3350", 18)
            setPadding(dp(12), dp(8), dp(12), dp(8))
            visibility = View.GONE
        }
        editorHintTv = TextView(this).apply {
            text = "Drag freely · resize corner"
            textSize = 12f; setTextColor(Color.parseColor("#9AA3C0")); setPadding(dp(4), 0, dp(8), 0)
        }
        scaleMinusBtn = Button(this).apply { text = "−"; textSize = 15f; isEnabled = false; setOnClickListener { adjustSelectedScale(-0.08f) } }
        scalePlusBtn = Button(this).apply { text = "+"; textSize = 15f; isEnabled = false; setOnClickListener { adjustSelectedScale(0.08f) } }
        editSelectedBtn = Button(this).apply {
            text = "Edit"; isAllCaps = false; textSize = 12f; isEnabled = false; alpha = 0.45f
            setOnClickListener {
                val sel = selectedControl ?: return@setOnClickListener
                Dialogs.showControlEditorDialog(
                    this@MainActivity, settings.mode, sel,
                    onSave = { upd ->
                        val list = canvasView.getControls()
                        val idx = list.indexOfFirst { it.id == upd.id }
                        if (idx >= 0) {
                            list[idx] = upd
                            repository.saveLayout(settings.mode, list)
                            canvasView.invalidate()
                            selectedControl = upd
                            updateEditorDock()
                        }
                    },
                    onDelete = { canvasView.removeControl(it.id) }
                )
            }
        }
        gridToggleBtn = Button(this).apply {
            text = if (settings.snapToGrid) "Grid" else "Free"; isAllCaps = false; textSize = 12f
            setOnClickListener {
                settings.snapToGrid = !settings.snapToGrid
                repository.saveSettings(settings)
                canvasView.updateSettingsOnly(settings)
                text = if (settings.snapToGrid) "Grid" else "Free"
            }
        }
        val addInEdit = Button(this).apply {
            text = "+ Btn"; isAllCaps = false; textSize = 12f
            setOnClickListener { Dialogs.showControlEditorDialog(this@MainActivity, settings.mode, null, onSave = { canvasView.addCustomControl(it) }) }
        }
        val doneEdit = Button(this).apply {
            text = "Done"; isAllCaps = false; textSize = 12f
            setOnClickListener {
                canvasView.editMode = false
                editorDock.visibility = View.GONE
                repository.saveLayout(settings.mode, canvasView.getControls())
                refreshAllUi()
            }
        }
        editorDock.addView(editorHintTv)
        editorDock.addView(scaleMinusBtn, LinearLayout.LayoutParams(dp(44), dp(40)).apply { rightMargin = dp(4) })
        editorDock.addView(scalePlusBtn, LinearLayout.LayoutParams(dp(44), dp(40)).apply { rightMargin = dp(6) })
        editorDock.addView(editSelectedBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)).apply { rightMargin = dp(6) })
        editorDock.addView(gridToggleBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)).apply { rightMargin = dp(6) })
        editorDock.addView(addInEdit, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)).apply { rightMargin = dp(6) })
        editorDock.addView(doneEdit, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)))
        root.addView(editorDock, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply {
            bottomMargin = dp(10)
        })
        return root
    }

    private fun setHudLocked(locked: Boolean) {
        hudLocked = locked
        if (locked) {
            canvasView.editMode = false
            editorDock.visibility = View.GONE
            topHud.visibility = View.GONE
            unlockHudPill.visibility = View.VISIBLE
            Toast.makeText(this, "HUD locked — tap 🔓 at top to show controls", Toast.LENGTH_SHORT).show()
        } else {
            topHud.visibility = View.VISIBLE
            unlockHudPill.visibility = View.GONE
        }
        refreshAllUi()
    }

    private fun makeHudChip(text: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            this.text = text; textSize = 12f; setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#F2F4FF"))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = boxBg("#CC161B2B", "#2A3350", 14)
            setOnClickListener { onClick() }
        }
    }

    private fun adjustSelectedScale(delta: Float) {
        val sel = selectedControl ?: return
        sel.scale = (sel.scale + delta).coerceIn(0.55f, 2.0f)
        repository.saveLayout(settings.mode, canvasView.getControls())
        canvasView.invalidate()
        updateEditorDock()
    }

    private fun enterPlayMode(forcePreviewEditor: Boolean = false) {
        if (!forcePreviewEditor && !isAnyConnected()) {
            lastErrorMessage = "Connect to your PC first to launch the controller."
            refreshAllUi(); return
        }
        inPlayMode = true
        hudLocked = false
        topHud.visibility = View.VISIBLE
        unlockHudPill.visibility = View.GONE
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        portraitShell.visibility = View.GONE
        controllerScreen.visibility = View.VISIBLE
        if (forcePreviewEditor) {
            canvasView.editMode = true
            editorDock.visibility = View.VISIBLE
        }
        applyImmersiveFullscreen()
        haptics.tapPress()
        refreshAllUi()
    }

    private fun exitPlayMode() {
        canvasView.editMode = false
        editorDock.visibility = View.GONE
        hudLocked = false
        canvasView.releaseAllInputs()
        repository.saveLayout(settings.mode, canvasView.getControls())
        inPlayMode = false
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        controllerScreen.visibility = View.GONE
        portraitShell.visibility = View.VISIBLE
        restoreSystemBars()
        refreshAllUi()
    }

    private fun switchMode(newMode: ControllerMode) {
        if (settings.mode == newMode) return
        repository.saveLayout(settings.mode, canvasView.getControls())
        settings.mode = newMode
        repository.saveSettings(settings)
        canvasView.applyConfig(settings, repository.loadLayout(newMode))
        transport.onModeChanged(newMode)
        haptics.tapPress()
        refreshAllUi()
    }

    private fun refreshAllUi() {
        val connected = isAnyConnected()
        val btLive = btStatus == BluetoothHidTransport.Status.CONNECTED
        val slotCol = ThemePalettes.playerColor(if (assignedSlot in 1..4) assignedSlot else 1)

        // Shared portrait header (PC name & connection type on EVERY tab)
        val pcName = if (wifiConnected) transport.wifi.connectedPcName.ifBlank { settings.wifiHost }
        else if (btLive) btDeviceName ?: "Bluetooth PC" else "NexusPad"
        hdrPcNameTv.text = pcName
        hdrConnTypeTv.text = when {
            wifiConnected -> "Wi-Fi${if (assignedSlot in 1..4) " · P$assignedSlot" else ""}${if (wifiRttMs >= 0) " · ${wifiRttMs} ms" else ""}"
            btLive -> "Bluetooth HID"
            isScanning -> "Searching…"
            else -> "Disconnected"
        }
        hdrDot.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor(if (connected) "#5EE7FF" else if (permissionDenied || lastErrorMessage != null) "#FF8AA0" else "#9AA3C0"))
        }

        // Segmented toggle Wi-Fi / Bluetooth
        segWifiBtn.background = if (connectModeWifi) boxBg("#5EE7FF", "#5EE7FF", 12, 0) else null
        segWifiBtn.setTextColor(Color.parseColor(if (connectModeWifi) "#0B0E17" else "#9AA3C0"))
        segBtBtn.background = if (!connectModeWifi) boxBg("#7C5CFF", "#7C5CFF", 12, 0) else null
        segBtBtn.setTextColor(Color.parseColor(if (!connectModeWifi) "#F2F4FF" else "#9AA3C0"))
        wifiControlsBox.visibility = if (connectModeWifi) View.VISIBLE else View.GONE
        btControlsBox.visibility = if (!connectModeWifi) View.VISIBLE else View.GONE
        if (!connectModeWifi) rebuildBtList()

        // Circular scanning graphic + explicit states
        scanGraphic.isConnected = connected
        scanGraphic.isScanning = isScanning || btStatus == BluetoothHidTransport.Status.CONNECTING
        scanGraphic.statusText = when {
            connected -> if (wifiConnected && assignedSlot in 1..4) "P$assignedSlot LIVE" else "LINKED"
            permissionDenied -> "DENIED"
            isScanning -> "SCANNING"
            btStatus == BluetoothHidTransport.Status.CONNECTING -> "PAIRING"
            lastErrorMessage != null -> "ERROR"
            else -> "READY"
        }

        when {
            connected -> {
                stateBannerCard.background = boxBg("#13222E", "#5EE7FF", 18)
                stateTitleTv.text = "Connected · $pcName"
                stateSubTv.text = if (wifiConnected) "Wi-Fi active${if (wifiRttMs >= 0) " (${wifiRttMs} ms)" else ""} — ready for Xbox 360 gaming." else "Bluetooth HID connected — ready to play."
                if (wifiConnected && assignedSlot in 1..4) {
                    playerBadgeTv.text = "P$assignedSlot"; playerBadgeTv.visibility = View.VISIBLE
                    playerBadgeTv.background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(slotCol) }
                } else playerBadgeTv.visibility = View.GONE
            }
            permissionDenied -> {
                stateBannerCard.background = boxBg("#2A1922", "#6E344B", 18)
                stateTitleTv.text = "Permission denied"
                stateSubTv.text = "Allow Bluetooth / Nearby Devices in Android Settings, or switch to Wi-Fi above."
                playerBadgeTv.visibility = View.GONE
            }
            lastErrorMessage != null -> {
                stateBannerCard.background = boxBg("#2A1922", "#6E344B", 18)
                stateTitleTv.text = "Connection error"
                stateSubTv.text = lastErrorMessage
                playerBadgeTv.visibility = View.GONE
            }
            isScanning -> {
                stateBannerCard.background = boxBg("#161B2B", "#7C5CFF", 18)
                stateTitleTv.text = "Searching for PCs…"
                stateSubTv.text = "Make sure NexusPad Desktop is running on the same Wi-Fi network."
                playerBadgeTv.visibility = View.GONE
            }
            btStatus == BluetoothHidTransport.Status.CONNECTING -> {
                stateBannerCard.background = boxBg("#161B2B", "#7C5CFF", 18)
                stateTitleTv.text = "Connecting…"
                stateSubTv.text = "Linking Bluetooth HID to ${btDeviceName ?: "PC"}."
                playerBadgeTv.visibility = View.GONE
            }
            discoveredPcs.isEmpty() && connectModeWifi -> {
                stateBannerCard.background = boxBg("#161B2B", "#2A3350", 18)
                stateTitleTv.text = "No device found"
                stateSubTv.text = "Tap Scan LAN to search again, or enter your PC's IP address below."
                playerBadgeTv.visibility = View.GONE
            }
            else -> {
                stateBannerCard.background = boxBg("#161B2B", "#2A3350", 18)
                stateTitleTv.text = "Disconnected"
                stateSubTv.text = "Select a PC from the list below or connect manually."
                playerBadgeTv.visibility = View.GONE
            }
        }

        playBtn.isEnabled = connected
        playBtn.alpha = if (connected) 1f else 0.42f

        val isXbox = settings.mode == ControllerMode.XBOX
        xboxProfileBtn.background = boxBg(if (isXbox) "#1C2640" else "#161B2B", if (isXbox) "#5EE7FF" else "#2A3350", 14)
        xboxProfileBtn.setTextColor(Color.parseColor(if (isXbox) "#5EE7FF" else "#9AA3C0"))
        ps5ProfileBtn.background = boxBg(if (!isXbox) "#241E3D" else "#161B2B", if (!isXbox) "#7C5CFF" else "#2A3350", 14)
        ps5ProfileBtn.setTextColor(Color.parseColor(if (!isXbox) "#F2F4FF" else "#9AA3C0"))

        // Landscape HUD
        xboxTab.background = if (isXbox) boxBg("#5EE7FF", "#5EE7FF", 12, 0) else null
        xboxTab.setTextColor(Color.parseColor(if (isXbox) "#0B0E17" else "#9AA3C0"))
        ps5Tab.background = if (!isXbox) boxBg("#7C5CFF", "#7C5CFF", 12, 0) else null
        ps5Tab.setTextColor(Color.parseColor(if (!isXbox) "#F2F4FF" else "#9AA3C0"))

        editBtn.text = if (canvasView.editMode) "Done" else "Edit"
        editBtn.background = if (canvasView.editMode) boxBg("#5EE7FF", "#5EE7FF", 14, 0) else boxBg("#CC161B2B", "#2A3350", 14)
        editBtn.setTextColor(Color.parseColor(if (canvasView.editMode) "#0B0E17" else "#F2F4FF"))

        val pPref = if (wifiConnected && assignedSlot in 1..4) "P$assignedSlot · " else ""
        statusPill.text = "● " + when {
            wifiConnected && wifiRttMs >= 0 -> "${pPref}Wi-Fi ${wifiRttMs}ms"
            wifiConnected -> "${pPref}Wi-Fi"
            btLive -> "BT Live"
            else -> btStatus.label
        }
        statusPill.background = boxBg("#CC161B2B", if (connected) "#5EE7FF" else "#2A3350", 14)
        gridToggleBtn.text = if (settings.snapToGrid) "Grid" else "Free"
    }

    private fun updateEditorDock() {
        val sel = selectedControl
        if (sel != null) {
            editorHintTv.text = "${sel.label} · ${(sel.scale * 100).toInt()}%"
            editSelectedBtn.isEnabled = true; editSelectedBtn.alpha = 1f
            scaleMinusBtn.isEnabled = true; scalePlusBtn.isEnabled = true
        } else {
            editorHintTv.text = "Drag freely · resize corner"
            editSelectedBtn.isEnabled = false; editSelectedBtn.alpha = 0.45f
            scaleMinusBtn.isEnabled = false; scalePlusBtn.isEnabled = false
        }
    }

    private fun openConnectionDialog() {
        Dialogs.showConnectionDialog(
            ctx = this, settings = settings, transport = transport, discoveredPcs = discoveredPcs,
            onRequestDiscoverable = { requestBluetoothDiscoverable() },
            onSaveSettings = { updated ->
                settings = updated
                homeIpInput.setText(updated.wifiHost)
                homePortInput.setText(updated.wifiPort.toString())
                repository.saveSettings(updated)
                refreshAllUi()
            }
        )
    }

    private fun openSettingsDialog() {
        Dialogs.showSettingsDialog(
            this, settings,
            onSave = { updated ->
                settings = updated
                haptics.enabled = updated.vibrationEnabled
                haptics.strength = updated.hapticStrength
                transport.setPollingRate(updated.pollingRateHz)
                repository.saveSettings(updated)
                applyKeepScreenOn()
                canvasView.updateSettingsOnly(updated)
                refreshAllUi()
            },
            onResetLayout = {
                canvasView.setControlsList(repository.resetLayout(settings.mode))
                Toast.makeText(this, "${settings.mode.displayName} layout reset", Toast.LENGTH_SHORT).show()
            }
        )
    }

    private fun hasBtPermissions(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_ADVERTISE) == PackageManager.PERMISSION_GRANTED
        } else true
    }

    private fun requestBtPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            btPermLauncher.launch(arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_SCAN))
        }
    }

    private fun requestBluetoothDiscoverable() {
        if (!hasBtPermissions()) { requestBtPermissions(); return }
        runCatching {
            val intent = Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE).apply {
                putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 180)
            }
            startActivity(intent)
        }.onFailure {
            lastErrorMessage = "Could not enable Bluetooth discoverability. Check Android Settings."
            refreshAllUi()
        }
    }

    private fun applyKeepScreenOn() {
        if (settings.keepScreenOn) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun applyImmersiveFullscreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { ctl ->
                ctl.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                ctl.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    private fun restoreSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(true)
            window.insetsController?.show(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && inPlayMode) applyImmersiveFullscreen()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        when {
            inPlayMode && hudLocked -> setHudLocked(false)
            inPlayMode -> exitPlayMode()
            else -> super.onBackPressed()
        }
    }

    override fun onResume() {
        super.onResume()
        if (hasBtPermissions()) transport.bluetooth.start(true)
    }

    override fun onPause() {
        super.onPause()
        canvasView.releaseAllInputs()
    }

    override fun onDestroy() {
        super.onDestroy()
        uiHandler.removeCallbacksAndMessages(null)
        repository.saveLayout(settings.mode, canvasView.getControls())
        transport.stop()
    }
}
