package dev.baqueano.agentos.core

// Pure JVM: no android.* imports in dev.baqueano.agentos.core, so it is unit-testable without a device.

/** A component identity (package + fully qualified class), like android.content.ComponentName. */
data class ComponentKey(val packageName: String, val className: String)

/**
 * Parses `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`: a colon-separated list of flattened
 * component names (`pkg/cls`, where `cls` may be the short form `.Cls`, relative to `pkg`).
 */
object EnabledServices {
  private const val SEPARATOR = ':'

  fun contains(setting: String?, component: ComponentKey): Boolean {
    if (setting.isNullOrBlank()) return false
    return setting
      .split(SEPARATOR)
      .mapNotNull { unflatten(it.trim()) }
      .any { it.matches(component) }
  }

  private fun unflatten(entry: String): ComponentKey? {
    val slash = entry.indexOf('/')
    if (slash <= 0 || slash == entry.lastIndex) return null
    val pkg = entry.substring(0, slash)
    val cls = entry.substring(slash + 1)
    return ComponentKey(pkg, if (cls.startsWith('.')) pkg + cls else cls)
  }

  private fun ComponentKey.matches(other: ComponentKey): Boolean =
    packageName.equals(other.packageName, ignoreCase = true) &&
      className.equals(other.className, ignoreCase = true)
}
