package dev.baqueano.agentos

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import dev.baqueano.agentos.core.ActionGuard
import dev.baqueano.agentos.core.BuiltSnapshot
import dev.baqueano.agentos.core.DeviceCommand
import dev.baqueano.agentos.core.Direction
import dev.baqueano.agentos.core.GuardContext
import dev.baqueano.agentos.core.GuardDecision
import dev.baqueano.agentos.core.HardStop
import dev.baqueano.agentos.core.NodeFlags

/**
 * Executes device commands against the nodes of the last capture the agent saw. The pure
 * ActionGuard decides first; this file is only platform glue.
 */
internal class Actuation(
  private val service: AccessibilityService,
  private val hardStop: HardStop,
) {
  fun perform(command: DeviceCommand, lastCapture: BuiltSnapshot?, done: (Result<Unit>) -> Unit) {
    val index = when (command) {
      is DeviceCommand.Tap -> command.index
      is DeviceCommand.Type -> command.index
      is DeviceCommand.Scroll -> command.index
      else -> null
    }
    val source = index?.let { lastCapture?.sources?.get(it) }
    val node = (source as? AndroidRawNode)?.info
    if (index != null && node == null) return done(failure("Node [$index] is not on screen"))
    if (node != null && !node.refresh()) return done(failure("Node [$index] is gone"))

    val context = GuardContext(
      foregroundPackage = service.rootInActiveWindow?.packageName?.toString(),
      target = node?.let(::flagsOf),
      stopped = hardStop.isEngaged,
    )
    val decision = ActionGuard.check(command, context)
    if (decision is GuardDecision.Reject) return done(failure(decision.reason))

    when (command) {
      is DeviceCommand.Tap -> tap(node!!, done)
      is DeviceCommand.Type -> done(type(node!!, command))
      is DeviceCommand.Scroll -> done(scroll(node ?: firstScrollable(lastCapture), command.direction))
      DeviceCommand.Back -> done(global(AccessibilityService.GLOBAL_ACTION_BACK, "back"))
      DeviceCommand.Home -> done(global(AccessibilityService.GLOBAL_ACTION_HOME, "home"))
      is DeviceCommand.LaunchApp -> done(launch(command.packageName))
      // System actions never touch the screen: the service hands them to SystemActions.
      is DeviceCommand.System -> done(failure("System actions are not screen actions"))
    }
  }

  private fun tap(node: AccessibilityNodeInfo, done: (Result<Unit>) -> Unit) {
    if (node.isClickable && node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
      return done(Result.success(Unit))
    }
    // Fallback: a real touch at the node's center (non-clickable targets, custom views).
    val bounds = Rect().also(node::getBoundsInScreen)
    val path = Path().apply { moveTo(bounds.exactCenterX(), bounds.exactCenterY()) }
    val gesture = GestureDescription.Builder()
      .addStroke(GestureDescription.StrokeDescription(path, 0, TAP_DURATION_MS))
      .build()
    val dispatched = service.dispatchGesture(
      gesture,
      object : AccessibilityService.GestureResultCallback() {
        override fun onCompleted(description: GestureDescription?) = done(Result.success(Unit))
        override fun onCancelled(description: GestureDescription?) = done(failure("Tap gesture was cancelled"))
      },
      null,
    )
    if (!dispatched) done(failure("Could not dispatch the tap gesture"))
  }

  private fun type(node: AccessibilityNodeInfo, command: DeviceCommand.Type): Result<Unit> {
    val args = Bundle().apply {
      putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, command.text)
    }
    if (!node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
      return failure("Could not set text on node [${command.index}]")
    }
    if (command.submit && !node.performAction(AccessibilityAction.ACTION_IME_ENTER.id)) {
      return failure("Could not submit the text")
    }
    return Result.success(Unit)
  }

  private fun scroll(node: AccessibilityNodeInfo?, direction: Direction): Result<Unit> {
    if (node == null) return failure("Nothing scrollable on screen")
    val (directional, fallback) = when (direction) {
      Direction.DOWN -> AccessibilityAction.ACTION_SCROLL_DOWN to AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
      Direction.RIGHT -> AccessibilityAction.ACTION_SCROLL_RIGHT to AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
      Direction.UP -> AccessibilityAction.ACTION_SCROLL_UP to AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
      Direction.LEFT -> AccessibilityAction.ACTION_SCROLL_LEFT to AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
    }
    return if (node.performAction(directional.id) || node.performAction(fallback)) {
      Result.success(Unit)
    } else {
      failure("Could not scroll ${direction.name.lowercase()}")
    }
  }

  private fun firstScrollable(capture: BuiltSnapshot?): AccessibilityNodeInfo? =
    capture?.data?.nodes
      ?.firstOrNull { it.flags.scrollable }
      ?.let { (capture.sources[it.index] as? AndroidRawNode)?.info }
      ?.takeIf { it.refresh() }

  private fun global(action: Int, name: String): Result<Unit> =
    if (service.performGlobalAction(action)) Result.success(Unit) else failure("Global action $name failed")

  private fun launch(packageName: String): Result<Unit> {
    val intent = service.packageManager.getLaunchIntentForPackage(packageName)
      ?: return failure("App not installed or not launchable: $packageName")
    service.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    return Result.success(Unit)
  }

  private fun flagsOf(node: AccessibilityNodeInfo) = NodeFlags(
    clickable = node.isClickable,
    editable = node.isEditable,
    password = node.isPassword,
  )

  private fun failure(message: String): Result<Unit> = Result.failure(IllegalStateException(message))

  private companion object {
    const val TAP_DURATION_MS = 50L
  }
}
