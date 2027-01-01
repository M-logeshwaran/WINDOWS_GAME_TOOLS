package com.nexusinput.pad.transport

import com.nexusinput.pad.model.ControllerMode
import com.nexusinput.pad.model.GamepadSnapshot
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Ultra-low-latency binary UDP transport v3.0 (multi-player P1..P4 + persistent deviceId).
 *
 * Wire Format (little-endian, magic "NP" = 0x4E 0x50, version = 1):
 *   0x01 State Report    (25 bytes): magic(2) ver(1) type(1) seq(u16) mode(u8) buttons(u32) lt(u8) rt(u8) lx,ly,rx,ry(4*i16) deviceId(u32)
 *   0x02 Discovery Ping  (4 bytes)
 *   0x03 Discovery Pong  (magic + ver + type + utf8 pc name)
 *   0x04 Mode Switch     (9 bytes): magic(2) ver(1) type(1) mode(u8) deviceId(u32)
 *   0x05 Rumble Feedback (6 bytes): magic(2) ver(1) type(1) largeMotor(u8) smallMotor(u8)
 *   0x06 Heartbeat       (16 bytes): magic(2) ver(1) type(1) timestampNs(i64) deviceId(u32)
 *   0x07 Player Assign   (5 bytes, PC -> Phone): magic(2) ver(1) type(1) slot(u8: 1..4)
 */
class WifiUdpTransport(
    private val deviceId: Int,
    private val onStatusChange: (connected: Boolean, host: String, rttMs: Int) -> Unit,
    private val onRumble: (largeMotor: Int, smallMotor: Int) -> Unit,
    private val onDiscovered: (ip: String, name: String) -> Unit,
    private val onPlayerAssigned: (slot: Int) -> Unit
) {

    companion object {
        const val MAGIC_0: Byte = 0x4E // 'N'
        const val MAGIC_1: Byte = 0x50 // 'P'
        const val VERSION: Byte = 1

        const val TYPE_STATE: Byte = 0x01
        const val TYPE_DISCOVER_PING: Byte = 0x02
        const val TYPE_DISCOVER_PONG: Byte = 0x03
        const val TYPE_MODE_SWITCH: Byte = 0x04
        const val TYPE_RUMBLE: Byte = 0x05
        const val TYPE_HEARTBEAT: Byte = 0x06
        const val TYPE_PLAYER_ASSIGN: Byte = 0x07
        const val TYPE_MOUSE: Byte = 0x10
        const val TYPE_KEY: Byte = 0x11
        const val TYPE_TEXT: Byte = 0x12
        const val TYPE_MEDIA: Byte = 0x13

        const val DEFAULT_PORT = 42420
    }

    private val running = AtomicBoolean(false)
    private val sendExec = Executors.newSingleThreadExecutor()
    private val seq = AtomicInteger(1)

    private var socket: DatagramSocket? = null
    private var rxThread: Thread? = null
    private var targetAddress: InetAddress? = null
    private var targetPort: Int = DEFAULT_PORT

    @Volatile
    var hostIp: String = ""
        private set

    @Volatile
    var connectedPcName: String = ""
        private set

    @Volatile
    var playerSlot: Int = 0 // 0 = unassigned, 1..4 = P1..P4
        private set

    @Volatile
    var isConnected: Boolean = false
        private set

    @Volatile
    var rttMs: Int = -1
        private set

    @Volatile
    private var lastPongTimeMs: Long = 0L

    private val txBuffer = ByteArray(25)
    private val txByteBuf = ByteBuffer.wrap(txBuffer).order(ByteOrder.LITTLE_ENDIAN)

    fun start(host: String, port: Int = DEFAULT_PORT) {
        stop()
        targetPort = port.coerceIn(1024, 65535)
        running.set(true)

        sendExec.execute {
            runCatching {
                val sock = DatagramSocket(null).apply {
                    reuseAddress = true
                    trafficClass = 0x10 // IPTOS_LOWDELAY
                    soTimeout = 1200
                    bind(InetSocketAddress(0))
                    broadcast = true
                }
                socket = sock
                startReceiver(sock)
                if (host.isNotBlank()) {
                    setTargetInternal(host.trim(), targetPort)
                }
            }
        }
    }

    fun setTarget(host: String, port: Int = targetPort, pcName: String = "") {
        targetPort = port.coerceIn(1024, 65535)
        if (pcName.isNotBlank()) connectedPcName = pcName
        sendExec.execute {
            setTargetInternal(host.trim(), targetPort)
        }
    }

    private fun setTargetInternal(host: String, port: Int) {
        hostIp = host
        if (host.isBlank()) {
            targetAddress = null
            isConnected = false
            rttMs = -1
            playerSlot = 0
            onStatusChange(false, "", -1)
            return
        }
        runCatching {
            targetAddress = InetAddress.getByName(host)
            lastPongTimeMs = 0L
            playerSlot = 0
            sendHeartbeatInternal()
        }.onFailure {
            targetAddress = null
            isConnected = false
            onStatusChange(false, host, -1)
        }
    }

    fun broadcastDiscover(port: Int = targetPort) {
        sendExec.execute {
            val sock = socket ?: return@execute
            val ping = byteArrayOf(MAGIC_0, MAGIC_1, VERSION, TYPE_DISCOVER_PING)
            runCatching {
                val bcast = InetAddress.getByName("255.255.255.255")
                sock.send(DatagramPacket(ping, ping.size, bcast, port))
            }
        }
    }

    fun sendModeSwitch(mode: ControllerMode) {
        sendExec.execute {
            val sock = socket ?: return@execute
            val addr = targetAddress ?: return@execute
            val buf = ByteBuffer.allocate(9).order(ByteOrder.LITTLE_ENDIAN)
            buf.put(MAGIC_0).put(MAGIC_1).put(VERSION).put(TYPE_MODE_SWITCH)
            buf.put(mode.wireId.toByte())
            buf.putInt(deviceId)
            val bytes = buf.array()
            runCatching {
                sock.send(DatagramPacket(bytes, bytes.size, addr, targetPort))
            }
        }
    }

    fun sendState(snapshot: GamepadSnapshot) {
        val sock = socket ?: return
        val addr = targetAddress ?: return
        val currentSeq = seq.getAndIncrement() and 0xFFFF

        sendExec.execute {
            txByteBuf.clear()
            txByteBuf.put(MAGIC_0)
            txByteBuf.put(MAGIC_1)
            txByteBuf.put(VERSION)
            txByteBuf.put(TYPE_STATE)
            txByteBuf.putShort(currentSeq.toShort())
            txByteBuf.put(snapshot.mode.wireId.toByte())
            txByteBuf.putInt(snapshot.buttons)
            txByteBuf.put(snapshot.lt.coerceIn(0, 255).toByte())
            txByteBuf.put(snapshot.rt.coerceIn(0, 255).toByte())
            txByteBuf.putShort(snapshot.lx)
            txByteBuf.putShort(snapshot.ly)
            txByteBuf.putShort(snapshot.rx)
            txByteBuf.putShort(snapshot.ry)
            txByteBuf.putInt(deviceId)
            runCatching {
                sock.send(DatagramPacket(txBuffer, txBuffer.size, addr, targetPort))
            }
        }
    }

    fun sendHeartbeat() {
        sendExec.execute {
            sendHeartbeatInternal()
            val now = System.currentTimeMillis()
            if (isConnected && now - lastPongTimeMs > 3400L) {
                isConnected = false
                rttMs = -1
                playerSlot = 0
                onStatusChange(false, hostIp, -1)
            }
        }
    }

    /** Action: 0=move, 1=left click, 2=right click, 3=middle click, 4=scroll, 5=left down, 6=left up */
    fun sendMouse(action: Int, dx: Int = 0, dy: Int = 0) {
        sendExec.execute {
            val sock = socket ?: return@execute
            val addr = targetAddress ?: return@execute
            val buf = ByteBuffer.allocate(9).order(ByteOrder.LITTLE_ENDIAN)
            buf.put(MAGIC_0).put(MAGIC_1).put(VERSION).put(TYPE_MOUSE)
            buf.put(action.toByte())
            buf.putShort(dx.coerceIn(-32000, 32000).toShort())
            buf.putShort(dy.coerceIn(-32000, 32000).toShort())
            val bytes = buf.array()
            runCatching { sock.send(DatagramPacket(bytes, bytes.size, addr, targetPort)) }
        }
    }

    /** modFlags: bit0=Ctrl, bit1=Alt, bit2=Shift, bit3=Win | vkCode: Windows Virtual-Key */
    fun sendKey(modFlags: Int, vkCode: Int) {
        sendExec.execute {
            val sock = socket ?: return@execute
            val addr = targetAddress ?: return@execute
            val pkt = byteArrayOf(MAGIC_0, MAGIC_1, VERSION, TYPE_KEY, modFlags.toByte(), vkCode.toByte())
            runCatching { sock.send(DatagramPacket(pkt, pkt.size, addr, targetPort)) }
        }
    }

    fun sendText(text: String) {
        if (text.isEmpty()) return
        sendExec.execute {
            val sock = socket ?: return@execute
            val addr = targetAddress ?: return@execute
            val raw = text.toByteArray(Charsets.UTF_8)
            val len = raw.size.coerceAtMost(240)
            val buf = ByteBuffer.allocate(6 + len).order(ByteOrder.LITTLE_ENDIAN)
            buf.put(MAGIC_0).put(MAGIC_1).put(VERSION).put(TYPE_TEXT)
            buf.putShort(len.toShort())
            buf.put(raw, 0, len)
            val bytes = buf.array()
            runCatching { sock.send(DatagramPacket(bytes, bytes.size, addr, targetPort)) }
        }
    }

    /** cmd: 0=Play/Pause, 1=Prev, 2=Next, 3=Vol+, 4=Vol-, 5=Mute */
    fun sendMedia(cmd: Int) {
        sendExec.execute {
            val sock = socket ?: return@execute
            val addr = targetAddress ?: return@execute
            val pkt = byteArrayOf(MAGIC_0, MAGIC_1, VERSION, TYPE_MEDIA, cmd.toByte())
            runCatching { sock.send(DatagramPacket(pkt, pkt.size, addr, targetPort)) }
        }
    }

    private fun sendHeartbeatInternal() {
        val sock = socket ?: return
        val addr = targetAddress ?: return
        val buf = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN)
        buf.put(MAGIC_0).put(MAGIC_1).put(VERSION).put(TYPE_HEARTBEAT)
        buf.putLong(System.nanoTime())
        buf.putInt(deviceId)
        val bytes = buf.array()
        runCatching {
            sock.send(DatagramPacket(bytes, bytes.size, addr, targetPort))
        }
    }

    private fun startReceiver(sock: DatagramSocket) {
        rxThread = Thread({
            val rx = ByteArray(256)
            val pkt = DatagramPacket(rx, rx.size)
            while (running.get() && !sock.isClosed) {
                try {
                    sock.receive(pkt)
                    if (pkt.length < 4 || rx[0] != MAGIC_0 || rx[1] != MAGIC_1) continue
                    when (rx[3]) {
                        TYPE_DISCOVER_PONG -> {
                            val ip = pkt.address?.hostAddress ?: continue
                            val name = if (pkt.length > 4) {
                                String(rx, 4, pkt.length - 4, Charsets.UTF_8).trim()
                            } else "Windows PC"
                            if (ip == hostIp) connectedPcName = name
                            onDiscovered(ip, name)
                        }
                        TYPE_RUMBLE -> {
                            if (pkt.length >= 6) {
                                val large = rx[4].toInt() and 0xFF
                                val small = rx[5].toInt() and 0xFF
                                onRumble(large, small)
                            }
                        }
                        TYPE_HEARTBEAT -> {
                            if (pkt.length >= 12) {
                                val sentNs = ByteBuffer.wrap(rx, 4, 8).order(ByteOrder.LITTLE_ENDIAN).long
                                val elapsedMs = ((System.nanoTime() - sentNs) / 1_000_000L).toInt().coerceIn(0, 999)
                                lastPongTimeMs = System.currentTimeMillis()
                                isConnected = true
                                rttMs = elapsedMs
                                onStatusChange(true, pkt.address?.hostAddress ?: hostIp, elapsedMs)
                            }
                        }
                        TYPE_PLAYER_ASSIGN -> {
                            if (pkt.length >= 5) {
                                val slot = rx[4].toInt() and 0xFF
                                if (slot in 1..4) {
                                    playerSlot = slot
                                    onPlayerAssigned(slot)
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                    // Timeout or closed
                }
            }
        }, "NexusPad-UDP-RX").apply { isDaemon = true; start() }
    }

    fun stop() {
        running.set(false)
        isConnected = false
        rttMs = -1
        playerSlot = 0
        runCatching { socket?.close() }
        socket = null
        targetAddress = null
        rxThread = null
    }
}
