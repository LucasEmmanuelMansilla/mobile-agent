package dev.baqueano.agentos.core

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EnabledServicesTest {
  private val ours = ComponentKey("dev.baqueano.mobile", "dev.baqueano.agentos.AgentAccessibilityService")

  @Test
  fun `null or blank setting means not enabled`() {
    assertFalse(EnabledServices.contains(null, ours))
    assertFalse(EnabledServices.contains("", ours))
    assertFalse(EnabledServices.contains("   ", ours))
  }

  @Test
  fun `finds our service by its fully qualified component name`() {
    val setting = "dev.baqueano.mobile/dev.baqueano.agentos.AgentAccessibilityService"
    assertTrue(EnabledServices.contains(setting, ours))
  }

  @Test
  fun `finds our service among other colon-separated services`() {
    val setting = "com.other.app/com.other.app.Svc:" +
      "dev.baqueano.mobile/dev.baqueano.agentos.AgentAccessibilityService:" +
      "com.third/.Other"
    assertTrue(EnabledServices.contains(setting, ours))
  }

  @Test
  fun `expands the short class form relative to the package`() {
    val shortOurs = ComponentKey("dev.baqueano.mobile", "dev.baqueano.mobile.Svc")
    assertTrue(EnabledServices.contains("dev.baqueano.mobile/.Svc", shortOurs))
  }

  @Test
  fun `does not match a different class in the same package`() {
    val setting = "dev.baqueano.mobile/dev.baqueano.agentos.OtherService"
    assertFalse(EnabledServices.contains(setting, ours))
  }

  @Test
  fun `does not match a package that only shares a prefix`() {
    val setting = "dev.baqueano.mobile.evil/dev.baqueano.agentos.AgentAccessibilityService"
    assertFalse(EnabledServices.contains(setting, ours))
  }

  @Test
  fun `ignores malformed entries and surrounding whitespace`() {
    val setting = " garbage : :dev.baqueano.mobile/dev.baqueano.agentos.AgentAccessibilityService "
    assertTrue(EnabledServices.contains(setting, ours))
  }

  @Test
  fun `compares case-insensitively like the platform does`() {
    val setting = "DEV.BAQUEANO.MOBILE/dev.baqueano.agentos.agentaccessibilityservice"
    assertTrue(EnabledServices.contains(setting, ours))
  }
}
