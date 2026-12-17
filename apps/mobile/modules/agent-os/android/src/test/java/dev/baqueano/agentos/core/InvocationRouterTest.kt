package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Test

class InvocationRouterTest {
  private var clock = 0L
  private val router = InvocationRouter { clock }

  @Test
  fun `a press goes to the assistant when JS is listening`() {
    router.ready = true
    assertEquals(InvocationRoute.EMIT, router.onPressed())
    assertEquals(InvocationRoute.EMIT, router.onPressed())
  }

  @Test
  fun `with no JS running, a press starts it without a screen`() {
    assertEquals(InvocationRoute.START_HEADLESS, router.onPressed())
  }

  @Test
  fun `presses while JS is starting are ignored, then go to the assistant once it listens`() {
    assertEquals(InvocationRoute.START_HEADLESS, router.onPressed())
    clock += 1_000
    assertEquals(InvocationRoute.IGNORE, router.onPressed())
    router.ready = true
    assertEquals(InvocationRoute.EMIT, router.onPressed())
  }

  @Test
  fun `a start that never got ready is tried again after a while`() {
    assertEquals(InvocationRoute.START_HEADLESS, router.onPressed())
    clock += InvocationRouter.BOOT_TIMEOUT_MS
    assertEquals(InvocationRoute.START_HEADLESS, router.onPressed())
  }

  @Test
  fun `when JS goes away, the next press starts it again`() {
    router.ready = true
    router.ready = false
    assertEquals(InvocationRoute.START_HEADLESS, router.onPressed())
  }
}
