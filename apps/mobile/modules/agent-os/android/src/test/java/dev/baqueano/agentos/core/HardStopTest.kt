package dev.baqueano.agentos.core

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HardStopTest {
  @Test
  fun `starts released, engages and releases`() {
    val stop = HardStop()
    assertFalse(stop.isEngaged)
    stop.engage()
    assertTrue(stop.isEngaged)
    stop.engage()
    assertTrue(stop.isEngaged)
    stop.release()
    assertFalse(stop.isEngaged)
  }
}
