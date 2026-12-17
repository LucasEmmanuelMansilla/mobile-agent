package dev.baqueano.agentos.core

enum class Direction { UP, DOWN, LEFT, RIGHT }

/** A device action as the native layer executes it (JS `DeviceAction` minus `wait`). */
sealed interface DeviceCommand {
  data class Tap(val index: Int) : DeviceCommand
  data class Type(val index: Int, val text: String, val submit: Boolean) : DeviceCommand {
    /** Logged on every action: what the owner writes stays out of the logs. */
    override fun toString() = "Type(index=$index, chars=${text.length}, submit=$submit)"
  }
  data class Scroll(val direction: Direction, val index: Int?) : DeviceCommand
  data object Back : DeviceCommand
  data object Home : DeviceCommand
  data class LaunchApp(val packageName: String) : DeviceCommand

  /**
   * Done through Android's APIs instead of the screen, the same on every brand. Android's answer
   * is the result. App names stay out of the logs.
   */
  sealed interface System : DeviceCommand
  data class OpenApp(val name: String) : System {
    override fun toString() = "OpenApp(chars=${name.length})"
  }
  data class OpenSettings(val page: String) : System
  /** [level] in percent, or one notch towards [direction] (UP or DOWN). */
  data class SetVolume(val stream: String, val level: Int?, val direction: Direction?) : System
  data class Flashlight(val on: Boolean) : System
  data object DeviceStatus : System
}

/**
 * Decodes the action map received from JS (Expo passes numbers as Double). Invalid input
 * becomes a failed Result with a human-readable message, never an exception at the bridge.
 */
object ActionDecoder {
  fun decode(map: Map<String, Any?>): Result<DeviceCommand> = runCatching {
    when (val kind = map["kind"] as? String ?: fail("Missing kind")) {
      "tap" -> DeviceCommand.Tap(index(map["target"]) ?: fail("Missing target.index"))
      "type" -> DeviceCommand.Type(
        index = index(map["target"]) ?: fail("Missing target.index"),
        text = map["text"] as? String ?: fail("Missing text"),
        submit = map["submit"] as? Boolean ?: false,
      )
      "scroll" -> DeviceCommand.Scroll(direction(map["direction"]), index(map["target"]))
      "back" -> DeviceCommand.Back
      "home" -> DeviceCommand.Home
      "launchApp" -> DeviceCommand.LaunchApp(map["packageName"] as? String ?: fail("Missing packageName"))
      "openApp" -> DeviceCommand.OpenApp(map["name"] as? String ?: fail("Missing name"))
      "openSettings" -> DeviceCommand.OpenSettings(
        (map["page"] as? String)?.takeIf { it in SystemPages.ACTIONS } ?: fail("Invalid page: ${map["page"]}"),
      )
      "setVolume" -> volume(map)
      "flashlight" -> DeviceCommand.Flashlight(map["on"] as? Boolean ?: fail("Missing on"))
      "deviceStatus" -> DeviceCommand.DeviceStatus
      else -> fail("Unsupported action kind: $kind")
    }
  }

  private fun volume(map: Map<String, Any?>): DeviceCommand.SetVolume {
    val stream = (map["stream"] as? String)?.takeIf { it in VolumeMath.STREAMS }
      ?: fail("Invalid stream: ${map["stream"]}")
    val level = (map["level"] as? Number)?.toInt()?.coerceIn(0, 100)
    val direction = when (map["direction"]) {
      null -> null
      "up" -> Direction.UP
      "down" -> Direction.DOWN
      else -> fail("Invalid volume direction: ${map["direction"]}")
    }
    if (level == null && direction == null) fail("Missing level or direction")
    return DeviceCommand.SetVolume(stream, level, direction)
  }

  private fun index(target: Any?): Int? {
    val raw = (target as? Map<*, *>)?.get("index") as? Number ?: return null
    val value = raw.toDouble()
    if (value % 1.0 != 0.0 || value < 1) fail("Invalid target.index: $raw")
    return value.toInt()
  }

  private fun direction(value: Any?): Direction = when (value) {
    "up" -> Direction.UP
    "down" -> Direction.DOWN
    "left" -> Direction.LEFT
    "right" -> Direction.RIGHT
    else -> fail("Invalid scroll direction: $value")
  }

  private fun fail(message: String): Nothing = throw IllegalArgumentException(message)
}
