package dev.baqueano.agentos.core

import java.util.concurrent.atomic.AtomicBoolean

/** Native kill switch: once engaged, every device action is refused until a new run releases it. */
class HardStop {
  private val engaged = AtomicBoolean(false)

  val isEngaged: Boolean get() = engaged.get()

  fun engage() = engaged.set(true)

  fun release() = engaged.set(false)
}
