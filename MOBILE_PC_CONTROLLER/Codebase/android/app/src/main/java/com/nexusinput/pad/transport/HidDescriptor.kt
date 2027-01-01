package com.nexusinput.pad.transport

import com.nexusinput.pad.model.GameButtons
import com.nexusinput.pad.model.GamepadSnapshot

/**
 * Standard USB/BT HID Gamepad Report Descriptor (Report ID = 1).
 * Works natively with Windows 10/11 Bluetooth HID stack with zero PC software installed.
 *
 * Payload layout (13 bytes, excluding Report ID):
 *   [0..1]   16 digital buttons (uint16 LE)
 *   [2]      4-bit Hat Switch (0..7 = N..NW, 8 = neutral) + 4-bit padding
 *   [3..4]   Left Stick X  (int16 LE, -32767 left .. +32767 right)
 *   [5..6]   Left Stick Y  (int16 LE, -32767 up   .. +32767 down)
 *   [7..8]   Right Stick X (int16 LE, -32767 left .. +32767 right)
 *   [9..10]  Right Stick Y (int16 LE, -32767 up   .. +32767 down)
 *   [11]     L2 / LT analog trigger (uint8, 0..255)
 *   [12]     R2 / RT analog trigger (uint8, 0..255)
 */
object HidDescriptor {

    const val REPORT_ID: Int = 1
    const val REPORT_SIZE_BYTES: Int = 13

    val GAMEPAD_DESCRIPTOR: ByteArray = byteArrayOf(
        0x05.toByte(), 0x01.toByte(),       // Usage Page (Generic Desktop)
        0x09.toByte(), 0x05.toByte(),       // Usage (Game Pad)
        0xA1.toByte(), 0x01.toByte(),       // Collection (Application)
        0x85.toByte(), REPORT_ID.toByte(),  //   Report ID (1)

        // 16 Buttons (2 bytes)
        0x05.toByte(), 0x09.toByte(),       //   Usage Page (Button)
        0x19.toByte(), 0x01.toByte(),       //   Usage Minimum (1)
        0x29.toByte(), 0x10.toByte(),       //   Usage Maximum (16)
        0x15.toByte(), 0x00.toByte(),       //   Logical Minimum (0)
        0x25.toByte(), 0x01.toByte(),       //   Logical Maximum (1)
        0x75.toByte(), 0x01.toByte(),       //   Report Size (1)
        0x95.toByte(), 0x10.toByte(),       //   Report Count (16)
        0x81.toByte(), 0x02.toByte(),       //   Input (Data, Var, Abs)

        // Hat Switch / D-Pad (4 bits) + 4 bits padding (1 byte total)
        0x05.toByte(), 0x01.toByte(),       //   Usage Page (Generic Desktop)
        0x09.toByte(), 0x39.toByte(),       //   Usage (Hat switch)
        0x15.toByte(), 0x00.toByte(),       //   Logical Minimum (0)
        0x25.toByte(), 0x07.toByte(),       //   Logical Maximum (7)
        0x35.toByte(), 0x00.toByte(),       //   Physical Minimum (0)
        0x46.toByte(), 0x3B.toByte(), 0x01.toByte(), // Physical Maximum (315)
        0x65.toByte(), 0x14.toByte(),       //   Unit (Eng Rot: Degree)
        0x75.toByte(), 0x04.toByte(),       //   Report Size (4)
        0x95.toByte(), 0x01.toByte(),       //   Report Count (1)
        0x81.toByte(), 0x42.toByte(),       //   Input (Data, Var, Abs, Null State)
        0x65.toByte(), 0x00.toByte(),       //   Unit (None)
        0x75.toByte(), 0x04.toByte(),       //   Report Size (4)
        0x95.toByte(), 0x01.toByte(),       //   Report Count (1)
        0x81.toByte(), 0x01.toByte(),       //   Input (Const, Array, Abs)

        // 4 Analog Stick Axes: X, Y, Z, Rz (8 bytes, int16 LE)
        0x05.toByte(), 0x01.toByte(),       //   Usage Page (Generic Desktop)
        0x09.toByte(), 0x30.toByte(),       //   Usage (X)  -> Left Stick X
        0x09.toByte(), 0x31.toByte(),       //   Usage (Y)  -> Left Stick Y
        0x09.toByte(), 0x32.toByte(),       //   Usage (Z)  -> Right Stick X
        0x09.toByte(), 0x35.toByte(),       //   Usage (Rz) -> Right Stick Y
        0x16.toByte(), 0x01.toByte(), 0x80.toByte(), // Logical Minimum (-32767)
        0x26.toByte(), 0xFF.toByte(), 0x7F.toByte(), // Logical Maximum (+32767)
        0x75.toByte(), 0x10.toByte(),       //   Report Size (16)
        0x95.toByte(), 0x04.toByte(),       //   Report Count (4)
        0x81.toByte(), 0x02.toByte(),       //   Input (Data, Var, Abs)

        // 2 Analog Trigger Axes: Rx, Ry (2 bytes, uint8 0..255)
        0x09.toByte(), 0x33.toByte(),       //   Usage (Rx) -> L2 / LT
        0x09.toByte(), 0x34.toByte(),       //   Usage (Ry) -> R2 / RT
        0x15.toByte(), 0x00.toByte(),       //   Logical Minimum (0)
        0x26.toByte(), 0xFF.toByte(), 0x00.toByte(), // Logical Maximum (255)
        0x75.toByte(), 0x08.toByte(),       //   Report Size (8)
        0x95.toByte(), 0x02.toByte(),       //   Report Count (2)
        0x81.toByte(), 0x02.toByte(),       //   Input (Data, Var, Abs)

        0xC0.toByte()                       // End Collection
    )

    /**
     * Packs snapshot into a reusable 13-byte array (zero GC pressure).
     * Note: Internal Y axis is +UP; standard HID Y axis is +DOWN, so we invert Y here.
     */
    fun pack(snapshot: GamepadSnapshot, out: ByteArray) {
        val btn16 = GameButtons.toHidButtons16(snapshot.buttons)
        out[0] = (btn16 and 0xFF).toByte()
        out[1] = ((btn16 ushr 8) and 0xFF).toByte()
        out[2] = (GameButtons.toHidHat(snapshot.buttons) and 0x0F).toByte()

        val lx = snapshot.lx.toInt().coerceIn(-32767, 32767)
        val ly = (-snapshot.ly.toInt()).coerceIn(-32767, 32767)
        val rx = snapshot.rx.toInt().coerceIn(-32767, 32767)
        val ry = (-snapshot.ry.toInt()).coerceIn(-32767, 32767)

        out[3] = (lx and 0xFF).toByte()
        out[4] = ((lx ushr 8) and 0xFF).toByte()
        out[5] = (ly and 0xFF).toByte()
        out[6] = ((ly ushr 8) and 0xFF).toByte()
        out[7] = (rx and 0xFF).toByte()
        out[8] = ((rx ushr 8) and 0xFF).toByte()
        out[9] = (ry and 0xFF).toByte()
        out[10] = ((ry ushr 8) and 0xFF).toByte()

        out[11] = snapshot.lt.coerceIn(0, 255).toByte()
        out[12] = snapshot.rt.coerceIn(0, 255).toByte()
    }
}
