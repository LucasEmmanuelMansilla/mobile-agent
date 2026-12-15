package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Test

class ActionGuardTest {
  private val inSettings = GuardContext(foregroundPackage = "com.android.settings", target = clickable, stopped = false)
  private val allow = GuardDecision.Allow

  @Test
  fun `allows ordinary actions`() {
    assertEquals(allow, ActionGuard.check(DeviceCommand.Tap(1), inSettings))
    assertEquals(allow, ActionGuard.check(DeviceCommand.Scroll(Direction.DOWN, null), inSettings))
    assertEquals(allow, ActionGuard.check(DeviceCommand.LaunchApp("com.whatsapp"), inSettings))
  }

  @Test
  fun `the hard stop rejects every action, even escaping ones`() {
    val stopped = inSettings.copy(stopped = true)
    for (command in listOf(DeviceCommand.Tap(1), DeviceCommand.Back, DeviceCommand.Home)) {
      assertEquals(GuardDecision.Reject("Agent stopped (kill switch)"), ActionGuard.check(command, stopped))
    }
  }

  @Test
  fun `never types into a password field`() {
    val password = inSettings.copy(target = NodeFlags(editable = true, password = true))
    assertEquals(
      GuardDecision.Reject("Typing into password fields is not allowed"),
      ActionGuard.check(DeviceCommand.Type(1, "x", submit = false), password),
    )
  }

  @Test
  fun `never opens a blocked app`() {
    for (pkg in listOf("ar.com.santander.rio.mbanking", "com.mercadopago.wallet", "com.x8bit.bitwarden")) {
      assertEquals(
        GuardDecision.Reject("Blocked app: $pkg"),
        ActionGuard.check(DeviceCommand.LaunchApp(pkg), inSettings),
      )
    }
  }

  @Test
  fun `inside a blocked app it only allows leaving (back, home)`() {
    val bank = inSettings.copy(foregroundPackage = "com.example.banco")
    assertEquals(GuardDecision.Reject("Blocked app: com.example.banco"), ActionGuard.check(DeviceCommand.Tap(1), bank))
    assertEquals(allow, ActionGuard.check(DeviceCommand.Back, bank))
    assertEquals(allow, ActionGuard.check(DeviceCommand.Home, bank))
  }

  @Test
  fun `blocks the package installer and authenticator apps`() {
    for (pkg in listOf("com.google.android.packageinstaller", "com.android.packageinstaller", "com.google.android.apps.authenticator2")) {
      assertEquals(GuardDecision.Reject("Blocked app: $pkg"), ActionGuard.check(DeviceCommand.LaunchApp(pkg), inSettings))
    }
  }
}
