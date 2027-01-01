package com.nexusinput.pad.transport

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.nexusinput.pad.model.ControllerMode
import com.nexusinput.pad.model.GamepadSnapshot
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Unified transport router v3.0.
 * Prevents duplicate Windows controllers: when Wi-Fi UDP is connected, Bluetooth HID
 * input reports are automatically paused so 1 phone ALWAYS equals 1 PC controller.
 */
class TransportManager(
    context: Context,
    deviceId: Int,
    private val onBtStatus: (BluetoothHidTransport.Status, String?) -> Unit,
    private val onWifiStatus: (Boolean, String, Int) -> Unit,
    private val onRumble: (Int, Int) -> Unit,
    private val onPcDiscovered: (String, String) -> Unit,
    private val onPlayerAssigned: (Int) -> Unit
) {

    private val mainHandler = Handler(Looper.getMainLooper())
    private val scheduler = Executors.newSingleThreadScheduledExecutor()

    val bluetooth = BluetoothHidTransport(context) { status, name ->
        mainHandler.post { onBtStatus(status, name) }
    }

    val wifi = WifiUdpTransport(
        deviceId = deviceId,
        onStatusChange = { connected, host, rtt ->
            mainHandler.post { onWifiStatus(connected, host, rtt) }
        },
        onRumble = { large, small ->
            mainHandler.post { onRumble(large, small) }
        },
        onDiscovered = { ip, name ->
            mainHandler.post { onPcDiscovered(ip, name) }
        },
        onPlayerAssigned = { slot ->
            mainHandler.post { onPlayerAssigned(slot) }
        }
    )

    private val latestSnapshot = AtomicReference(GamepadSnapshot())
    @Volatile
    private var lastSentSnapshot = GamepadSnapshot()
    @Volatile
    private var lastSendTimeNs = 0L
    @Volatile
    private var minIntervalNs = 8_333_333L // 120 Hz default

    @Volatile
    var bluetoothEnabled: Boolean = true
    @Volatile
    var wifiEnabled: Boolean = true

    private var heartbeatTask: ScheduledFuture<*>? = null
    private var trailingFlushTask: ScheduledFuture<*>? = null

    fun start(hasBtPerm: Boolean, wifiHost: String, wifiPort: Int, pollingRateHz: Int) {
        setPollingRate(pollingRateHz)
        if (bluetoothEnabled) bluetooth.start(hasBtPerm)
        if (wifiEnabled) wifi.start(wifiHost, wifiPort)

        heartbeatTask?.cancel(false)
        heartbeatTask = scheduler.scheduleAtFixedRate({
            if (wifiEnabled && wifi.hostIp.isNotBlank()) {
                wifi.sendHeartbeat()
            }
        }, 500L, 1100L, TimeUnit.MILLISECONDS)
    }

    fun setPollingRate(hz: Int) {
        val clamped = hz.coerceIn(60, 125)
        minIntervalNs = (1_000_000_000L / clamped)
    }

    fun onModeChanged(mode: ControllerMode) {
        if (wifiEnabled) wifi.sendModeSwitch(mode)
        submitState(latestSnapshot.get().copy(mode = mode), force = true)
    }

    private fun dispatchNow(snapshot: GamepadSnapshot) {
        lastSentSnapshot = snapshot
        lastSendTimeNs = System.nanoTime()

        val wifiActive = wifiEnabled && wifi.hostIp.isNotBlank() && wifi.isConnected
        if (wifiActive) {
            // Wi-Fi mode owns the single Xbox 360 virtual controller — do NOT duplicate over BT!
            wifi.sendState(snapshot)
        } else {
            if (wifiEnabled && wifi.hostIp.isNotBlank()) {
                wifi.sendState(snapshot)
            }
            if (bluetoothEnabled && bluetooth.isConnected()) {
                bluetooth.sendReport(snapshot)
            }
        }
    }

    private fun scheduleTrailingFlush(delayMs: Long) {
        trailingFlushTask?.cancel(false)
        trailingFlushTask = scheduler.schedule({
            val latest = latestSnapshot.get()
            dispatchNow(latest)
        }, delayMs, TimeUnit.MILLISECONDS)
    }

    fun submitState(snapshot: GamepadSnapshot, force: Boolean = false) {
        latestSnapshot.set(snapshot)
        val prev = lastSentSnapshot
        val buttonChanged = prev.buttons != snapshot.buttons || prev.mode != snapshot.mode
        val leftStickReturnedToCenter =
            (prev.lx.toInt() != 0 || prev.ly.toInt() != 0) &&
                snapshot.lx.toInt() == 0 && snapshot.ly.toInt() == 0
        val rightStickReturnedToCenter =
            (prev.rx.toInt() != 0 || prev.ry.toInt() != 0) &&
                snapshot.rx.toInt() == 0 && snapshot.ry.toInt() == 0
        val triggerReturnedToZero =
            (prev.lt != 0 && snapshot.lt == 0) || (prev.rt != 0 && snapshot.rt == 0)
        val returnedToNeutral = leftStickReturnedToCenter || rightStickReturnedToCenter || triggerReturnedToZero

        val anyChanged = !prev.sameInputAs(snapshot)
        if (!force && !anyChanged) return

        val now = System.nanoTime()
        if (!force && !buttonChanged && !returnedToNeutral && (now - lastSendTimeNs) < minIntervalNs) {
            // Never permanently drop the final state — schedule a quick trailing flush!
            scheduleTrailingFlush(14L)
            return
        }

        trailingFlushTask?.cancel(false)
        dispatchNow(snapshot)

        // Over Wi-Fi UDP, send one lightweight redundant confirm when a stick/trigger returns to neutral
        // so even a single lost packet can never leave a stick stuck off-center in games.
        if (returnedToNeutral || (force && snapshot.lx.toInt() == 0 && snapshot.ly.toInt() == 0 && snapshot.rx.toInt() == 0 && snapshot.ry.toInt() == 0)) {
            scheduleTrailingFlush(22L)
        }
    }

    fun stop() {
        trailingFlushTask?.cancel(false)
        heartbeatTask?.cancel(false)
        bluetooth.stop()
        wifi.stop()
    }
}
