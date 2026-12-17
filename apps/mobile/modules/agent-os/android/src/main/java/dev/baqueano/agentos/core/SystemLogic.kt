package dev.baqueano.agentos.core

import java.text.Normalizer

/** A launchable app as the launcher names it. */
data class AppEntry(val label: String, val packageName: String)

/**
 * Finds apps by the name the owner says: exact name first, then names that start with it, then
 * names that contain it. Case and accents are ignored. Same rules as the TS simulator.
 */
object AppMatch {
  fun find(apps: List<AppEntry>, name: String): List<AppEntry> {
    val wanted = fold(name)
    if (wanted.isEmpty()) return emptyList()
    val tests = listOf<(String) -> Boolean>(
      { it == wanted },
      { it.startsWith(wanted) },
      { it.contains(wanted) },
    )
    for (test in tests) {
      val found = apps.filter { test(fold(it.label)) }.distinctBy { it.packageName }
      if (found.isNotEmpty()) return found
    }
    return emptyList()
  }

  /** What the agent is told when the name does not pick exactly one app. */
  fun describeMiss(name: String, found: List<AppEntry>): String =
    if (found.isEmpty()) {
      "No app named \"$name\""
    } else {
      val names = found.take(MAX_LISTED).joinToString("; ") { it.label }
      val more = if (found.size > MAX_LISTED) " and ${found.size - MAX_LISTED} more" else ""
      "Several apps match \"$name\": $names$more"
    }

  internal fun fold(text: String): String =
    Normalizer.normalize(text, Normalizer.Form.NFD)
      .replace(Regex("\\p{Mn}+"), "")
      .lowercase()
      .trim()

  private const val MAX_LISTED = 6
}

/** Settings pages the agent may open, and the public intent action for each. */
object SystemPages {
  private const val WIRELESS = "android.settings.WIRELESS_SETTINGS"

  val ACTIONS: Map<String, String> = mapOf(
    "wifi" to "android.settings.WIFI_SETTINGS",
    "bluetooth" to "android.settings.BLUETOOTH_SETTINGS",
    "internet" to WIRELESS,
    "mobileData" to WIRELESS,
    "airplane" to "android.settings.AIRPLANE_MODE_SETTINGS",
    "location" to "android.settings.LOCATION_SOURCE_SETTINGS",
    "display" to "android.settings.DISPLAY_SETTINGS",
    "sound" to "android.settings.SOUND_SETTINGS",
    "battery" to "android.intent.action.POWER_USAGE_SUMMARY",
    "nfc" to "android.settings.NFC_SETTINGS",
    "hotspot" to WIRELESS,
    "notifications" to "android.settings.NOTIFICATION_SETTINGS",
    "apps" to "android.settings.APPLICATION_SETTINGS",
    "accessibility" to "android.settings.ACCESSIBILITY_SETTINGS",
    "dateTime" to "android.settings.DATE_SETTINGS",
    "language" to "android.settings.LOCALE_SETTINGS",
    "settings" to "android.settings.SETTINGS",
  )

  /** Used when a brand does not offer a page's own intent. */
  const val FALLBACK = "android.settings.SETTINGS"
}

/** Volume levels in percent, mapped onto each stream's own steps. */
object VolumeMath {
  val STREAMS = listOf("media", "ring", "notification", "alarm")

  fun toIndex(percent: Int, min: Int, max: Int): Int {
    if (max <= min) return min
    val clamped = percent.coerceIn(0, 100)
    if (clamped == 0) return min
    // A low volume must still be audible: anything above 0 is at least one step.
    return (min + Math.round(clamped * (max - min) / 100.0).toInt()).coerceAtLeast(min + 1)
  }

  fun toPercent(index: Int, min: Int, max: Int): Int =
    if (max <= min) 0 else Math.round((index - min) * 100.0 / (max - min)).toInt().coerceIn(0, 100)
}

/** The phone's state as Android reports it; unknown values are null. */
data class PhoneStatus(
  val battery: Int?,
  val charging: Boolean,
  /** Percent per stream, in [VolumeMath.STREAMS] order. */
  val volume: Map<String, Int>,
  val wifi: Boolean?,
  val bluetooth: Boolean?,
  val mobileData: Boolean?,
  val airplane: Boolean,
  val flashlight: Boolean?,
  /** "Wi-Fi", "mobile data", "other" or "none". */
  val internet: String,
) {
  /** One line, worded like the TS simulator's statusLine. Unknown values are left out. */
  fun line(): String {
    val onOff = { on: Boolean -> if (on) "on" else "off" }
    val parts = mutableListOf<String>()
    battery?.let { parts += "battery $it%${if (charging) " (charging)" else ""}" }
    if (volume.isNotEmpty()) {
      parts += "volume " + volume.entries.joinToString(", ") { "${it.key} ${it.value}%" }
    }
    wifi?.let { parts += "Wi-Fi ${onOff(it)}" }
    bluetooth?.let { parts += "Bluetooth ${onOff(it)}" }
    mobileData?.let { parts += "mobile data ${onOff(it)}" }
    parts += "airplane mode ${onOff(airplane)}"
    flashlight?.let { parts += "flashlight ${onOff(it)}" }
    parts += "internet via $internet"
    return parts.joinToString("; ")
  }
}
