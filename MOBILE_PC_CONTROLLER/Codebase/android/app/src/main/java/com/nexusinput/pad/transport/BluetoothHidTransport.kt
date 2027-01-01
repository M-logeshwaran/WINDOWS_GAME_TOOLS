package com.nexusinput.pad.transport

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothHidDevice
import android.bluetooth.BluetoothHidDeviceAppQosSettings
import android.bluetooth.BluetoothHidDeviceAppSdpSettings
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import com.nexusinput.pad.model.GamepadSnapshot
import java.util.concurrent.Executors

/**
 * Standalone Bluetooth HID Gamepad transport (Android 9+ / API 28+).
 * Zero PC software required — Windows pairs directly as a standard Bluetooth HID Gamepad.
 * Note: For native Xbox 360 / DualShock 4 emulation, pair with Windows GameFun/nexus_input
 * or Steam Input (or use the Wi-Fi UDP + ViGEm receiver).
 */
@SuppressLint("MissingPermission")
class BluetoothHidTransport(
    private val context: Context,
    private val onStatusChange: (status: Status, deviceName: String?) -> Unit
) {

    enum class Status(val label: String) {
        UNSUPPORTED("No BT"),
        PERMISSION_NEEDED("Permit BT"),
        OFF("BT Off"),
        INITIALIZING("Starting"),
        READY("BT Ready"),
        CONNECTING("Linking..."),
        CONNECTED("BT Live"),
        ERROR("BT Error")
    }

    private val executor = Executors.newSingleThreadExecutor()
    private val reportBuffer = ByteArray(HidDescriptor.REPORT_SIZE_BYTES)
    private var bluetoothAdapter: BluetoothAdapter? = null
    private var hidDevice: BluetoothHidDevice? = null
    private var connectedHost: BluetoothDevice? = null
    private var registered = false

    @Volatile
    var status: Status = Status.OFF
        private set

    @Volatile
    var connectedDeviceName: String? = null
        private set

    private fun updateStatus(newStatus: Status, hostName: String? = connectedDeviceName) {
        status = newStatus
        connectedDeviceName = hostName
        onStatusChange(newStatus, hostName)
    }

    private val callback = object : BluetoothHidDevice.Callback() {
        override fun onAppStatusChanged(pluggedDevice: BluetoothDevice?, registered: Boolean) {
            this@BluetoothHidTransport.registered = registered
            if (registered) {
                if (connectedHost == null) {
                    updateStatus(Status.READY, pluggedDevice?.let { safeName(it) })
                }
            } else {
                connectedHost = null
                updateStatus(Status.INITIALIZING, null)
            }
        }

        override fun onConnectionStateChanged(device: BluetoothDevice, state: Int) {
            when (state) {
                BluetoothProfile.STATE_CONNECTED -> {
                    connectedHost = device
                    updateStatus(Status.CONNECTED, safeName(device))
                }
                BluetoothProfile.STATE_CONNECTING -> {
                    updateStatus(Status.CONNECTING, safeName(device))
                }
                BluetoothProfile.STATE_DISCONNECTED -> {
                    if (connectedHost?.address == device.address) {
                        connectedHost = null
                    }
                    updateStatus(if (registered) Status.READY else Status.OFF, null)
                }
            }
        }

        override fun onGetReport(device: BluetoothDevice?, type: Byte, id: Byte, bufferSize: Int) {
            if (device != null && type == BluetoothHidDevice.REPORT_TYPE_INPUT) {
                hidDevice?.replyReport(device, type, id, reportBuffer)
            }
        }
    }

    private val serviceListener = object : BluetoothProfile.ServiceListener {
        override fun onServiceConnected(profile: Int, proxy: BluetoothProfile) {
            if (profile != BluetoothProfile.HID_DEVICE) return
            val hid = proxy as BluetoothHidDevice
            hidDevice = hid
            val sdp = BluetoothHidDeviceAppSdpSettings(
                "NexusPad Controller",
                "Low-Latency Wireless Gamepad",
                "NexusInput",
                BluetoothHidDevice.SUBCLASS2_GAMEPAD,
                HidDescriptor.GAMEPAD_DESCRIPTOR
            )
            // Low-latency QoS hint (~8ms service interval = 125 Hz polling)
            val qos = BluetoothHidDeviceAppQosSettings(
                BluetoothHidDeviceAppQosSettings.SERVICE_BEST_EFFORT,
                800, 9, 0, 8000, BluetoothHidDeviceAppQosSettings.MAX
            )
            runCatching {
                hid.registerApp(sdp, null, qos, executor, callback)
            }.onFailure {
                updateStatus(Status.ERROR, null)
            }
        }

        override fun onServiceDisconnected(profile: Int) {
            if (profile == BluetoothProfile.HID_DEVICE) {
                hidDevice = null
                connectedHost = null
                registered = false
                updateStatus(Status.OFF, null)
            }
        }
    }

    fun start(hasPermission: Boolean) {
        val mgr = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter = mgr?.adapter
        bluetoothAdapter = adapter
        if (adapter == null) {
            updateStatus(Status.UNSUPPORTED, null)
            return
        }
        if (!hasPermission) {
            updateStatus(Status.PERMISSION_NEEDED, null)
            return
        }
        if (!adapter.isEnabled) {
            updateStatus(Status.OFF, null)
            return
        }
        if (hidDevice != null && registered) {
            updateStatus(if (connectedHost != null) Status.CONNECTED else Status.READY, connectedHost?.let { safeName(it) })
            return
        }
        updateStatus(Status.INITIALIZING, null)
        runCatching {
            adapter.getProfileProxy(context, serviceListener, BluetoothProfile.HID_DEVICE)
        }.onFailure {
            updateStatus(Status.ERROR, null)
        }
    }

    fun getPairedDevices(): List<BluetoothDevice> {
        val adapter = bluetoothAdapter ?: return emptyList()
        return runCatching {
            adapter.bondedDevices?.toList()?.sortedBy { safeName(it) } ?: emptyList()
        }.getOrDefault(emptyList())
    }

    fun connectToDevice(device: BluetoothDevice): Boolean {
        val hid = hidDevice ?: return false
        updateStatus(Status.CONNECTING, safeName(device))
        return runCatching {
            hid.connect(device)
        }.getOrDefault(false)
    }

    fun disconnectCurrent() {
        val host = connectedHost ?: return
        runCatching {
            hidDevice?.disconnect(host)
        }
    }

    fun sendReport(snapshot: GamepadSnapshot): Boolean {
        val host = connectedHost ?: return false
        val hid = hidDevice ?: return false
        HidDescriptor.pack(snapshot, reportBuffer)
        return runCatching {
            hid.sendReport(host, HidDescriptor.REPORT_ID, reportBuffer)
        }.getOrDefault(false)
    }

    fun isConnected(): Boolean = connectedHost != null && status == Status.CONNECTED

    fun stop() {
        runCatching {
            connectedHost?.let { hidDevice?.disconnect(it) }
            hidDevice?.unregisterApp()
            hidDevice?.let { bluetoothAdapter?.closeProfileProxy(BluetoothProfile.HID_DEVICE, it) }
        }
        hidDevice = null
        connectedHost = null
        registered = false
        updateStatus(Status.OFF, null)
    }

    private fun safeName(device: BluetoothDevice): String {
        return runCatching { device.name ?: device.address }.getOrDefault("Bluetooth PC")
    }
}
