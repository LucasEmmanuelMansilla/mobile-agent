package dev.baqueano.agentos.core

data class GuardContext(
  /** Package of the window currently in front. */
  val foregroundPackage: String?,
  /** Flags of the target node, when the command has one. */
  val target: NodeFlags?,
  /** The kill switch is engaged. */
  val stopped: Boolean,
)

sealed interface GuardDecision {
  data object Allow : GuardDecision
  data class Reject(val reason: String) : GuardDecision
}

/**
 * Last line of defense, enforced natively and independently of JS (a hung or compromised JS
 * runtime cannot bypass it): the kill switch, password fields and apps the agent must never
 * operate. The TypeScript safety guard asks for confirmation; this one simply refuses.
 */
object ActionGuard {
  private val BLOCKED = listOf(
    Regex("bank", RegexOption.IGNORE_CASE),
    Regex("banco", RegexOption.IGNORE_CASE),
    Regex("^com\\.mercadopago"),
    Regex("^com\\.paypal"),
    Regex("^com\\.google\\.android\\.apps\\.walletnfcrel$"),
    Regex("^com\\.google\\.android\\.apps\\.authenticator2$"),
    Regex("^com\\.(google\\.)?android\\.packageinstaller$"),
    Regex("^com\\.x8bit\\.bitwarden"),
    Regex("^com\\.lastpass"),
    Regex("^com\\.agilebits\\.onepassword"),
  )

  fun isBlocked(packageName: String?): Boolean =
    packageName != null && BLOCKED.any { it.containsMatchIn(packageName) }

  fun check(command: DeviceCommand, context: GuardContext): GuardDecision {
    if (context.stopped) return GuardDecision.Reject("Agent stopped (kill switch)")

    if (command is DeviceCommand.LaunchApp && isBlocked(command.packageName)) {
      return GuardDecision.Reject("Blocked app: ${command.packageName}")
    }
    val escaping = command is DeviceCommand.Back || command is DeviceCommand.Home
    if (!escaping && isBlocked(context.foregroundPackage)) {
      return GuardDecision.Reject("Blocked app: ${context.foregroundPackage}")
    }
    if (command is DeviceCommand.Type && context.target?.password == true) {
      return GuardDecision.Reject("Typing into password fields is not allowed")
    }
    return GuardDecision.Allow
  }
}
