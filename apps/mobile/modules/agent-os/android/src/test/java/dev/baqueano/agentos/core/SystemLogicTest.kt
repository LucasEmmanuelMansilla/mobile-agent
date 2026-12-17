package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Test

class SystemLogicTest {
  private val apps = listOf(
    AppEntry("Calculadora", "com.sec.android.app.popupcalculator"),
    AppEntry("Calendario", "com.samsung.android.calendar"),
    AppEntry("Cámara", "com.sec.android.app.camera"),
    AppEntry("YouTube", "com.google.android.youtube"),
    AppEntry("YouTube Music", "com.google.android.apps.youtube.music"),
  )

  private fun names(name: String) = AppMatch.find(apps, name).map { it.label }

  @Test
  fun `finds an app by its name, ignoring case and accents`() {
    assertEquals(listOf("Cámara"), names("camara"))
    assertEquals(listOf("Calculadora"), names("CALCULADORA"))
  }

  @Test
  fun `an exact name wins over longer names that start the same`() {
    assertEquals(listOf("YouTube"), names("youtube"))
    assertEquals(listOf("YouTube Music"), names("youtube mu"))
  }

  @Test
  fun `a partial name can match several apps, and nothing matches a blank one`() {
    assertEquals(listOf("Calculadora", "Calendario"), names("cal"))
    assertEquals(emptyList<String>(), names("  "))
    assertEquals(emptyList<String>(), names("Spotify"))
  }

  @Test
  fun `explains a miss with the candidates, at most six`() {
    assertEquals("No app named \"Spotify\"", AppMatch.describeMiss("Spotify", emptyList()))
    assertEquals(
      "Several apps match \"cal\": Calculadora; Calendario",
      AppMatch.describeMiss("cal", AppMatch.find(apps, "cal")),
    )
    val many = (1..8).map { AppEntry("App $it", "p$it") }
    assertEquals(
      "Several apps match \"app\": App 1; App 2; App 3; App 4; App 5; App 6 and 2 more",
      AppMatch.describeMiss("app", many),
    )
  }

  @Test
  fun `maps volume percent onto the stream's steps and back`() {
    assertEquals(0, VolumeMath.toIndex(0, 0, 15))
    assertEquals(8, VolumeMath.toIndex(50, 0, 15))
    assertEquals(15, VolumeMath.toIndex(140, 0, 15))
    // A low volume must still be audible: at least one step above the minimum.
    assertEquals(1, VolumeMath.toIndex(2, 0, 15))
    assertEquals(2, VolumeMath.toIndex(1, 1, 7))
    assertEquals(53, VolumeMath.toPercent(8, 0, 15))
    assertEquals(100, VolumeMath.toPercent(7, 1, 7))
    assertEquals(0, VolumeMath.toPercent(3, 5, 5))
  }

  @Test
  fun `words the phone status like the simulator, leaving unknown values out`() {
    val status = PhoneStatus(
      battery = 80,
      charging = true,
      volume = mapOf("media" to 40, "ring" to 70),
      wifi = true,
      bluetooth = null,
      mobileData = false,
      airplane = false,
      flashlight = false,
      internet = "Wi-Fi",
    )
    assertEquals(
      "battery 80% (charging); volume media 40%, ring 70%; Wi-Fi on; mobile data off; " +
        "airplane mode off; flashlight off; internet via Wi-Fi",
      status.line(),
    )
  }

  @Test
  fun `every settings page the agent may ask for has an intent`() {
    val pages = listOf(
      "wifi", "bluetooth", "internet", "mobileData", "airplane", "location", "display", "sound",
      "battery", "nfc", "hotspot", "notifications", "apps", "accessibility", "dateTime", "language",
      "settings",
    )
    assertEquals(pages.toSet(), SystemPages.ACTIONS.keys)
  }
}
