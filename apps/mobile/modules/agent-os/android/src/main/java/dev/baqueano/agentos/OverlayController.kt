package dev.baqueano.agentos

import android.accessibilityservice.AccessibilityService
import android.graphics.PixelFormat
import android.view.Gravity
import android.view.WindowManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import dev.baqueano.agentos.core.Bounds
import dev.baqueano.agentos.core.BubblePlacement
import dev.baqueano.agentos.core.OverlayView
import dev.baqueano.agentos.core.ScreenSize
import dev.baqueano.agentos.core.StatusText

private val Surface2 = Color(0xF0181B21)
private val BorderStrong = Color(0xFF3A3F48)
private val TextPrimary = Color(0xFFE8EAED)
private val TextSecondary = Color(0xFF9AA0A8)
private val Accent = Color(0xFFFFB224)
private val Info = Color(0xFF5CB8FF)
private val Success = Color(0xFF3DD68C)
private val Danger = Color(0xFFFF5C5C)

/**
 * The agent's on-screen presence, drawn by the accessibility service in TYPE_ACCESSIBILITY_OVERLAY
 * windows (no SYSTEM_ALERT_WINDOW needed). Rules from spike 03: the bubble has a fixed size so the
 * STOP button never moves; it sits in the half opposite to the target; the highlight is cleared
 * on every window change; our windows are excluded from perception by WindowSelector.
 * Must be used from the main thread.
 */
internal class OverlayController(
  private val service: AccessibilityService,
  private val onStop: () -> Unit,
) : LifecycleOwner, SavedStateRegistryOwner {

  private val lifecycleRegistry = LifecycleRegistry(this)
  private val savedStateController = SavedStateRegistryController.create(this)
  override val lifecycle: Lifecycle get() = lifecycleRegistry
  override val savedStateRegistry: SavedStateRegistry get() = savedStateController.savedStateRegistry

  private val windowManager = service.getSystemService(WindowManager::class.java)
  private var highlightView: ComposeView? = null
  private var bubbleView: ComposeView? = null
  private val bubbleParams = WindowManager.LayoutParams(
    WindowManager.LayoutParams.WRAP_CONTENT,
    WindowManager.LayoutParams.WRAP_CONTENT,
    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
    PixelFormat.TRANSLUCENT,
  ).apply {
    gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
    y = BUBBLE_MARGIN_PX
    title = "BaqueanoBubble"
  }

  private var confirmView: ComposeView? = null
  private var confirmation by mutableStateOf<ConfirmationRequest?>(null)

  /** What the confirmation sheet asks; `onAnswer` receives the pressed button. */
  data class ConfirmationRequest(
    val question: String,
    val app: String,
    val detail: String?,
    val onAnswer: (Boolean) -> Unit,
  )

  private var view by mutableStateOf<OverlayView?>(null)
  private var target by mutableStateOf<Bounds?>(null)
  private var stopped by mutableStateOf(false)

  init {
    savedStateController.performRestore(null)
    lifecycleRegistry.currentState = Lifecycle.State.RESUMED
  }

  val isShown: Boolean get() = bubbleView != null

  fun show() {
    if (isShown) return
    stopped = false
    highlightView = composeView { Highlight() }.also {
      windowManager.addView(
        it,
        WindowManager.LayoutParams(
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
          PixelFormat.TRANSLUCENT,
        ).apply {
          gravity = Gravity.TOP or Gravity.START
          layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
          title = "BaqueanoHighlight"
        },
      )
    }
    bubbleView = composeView { Bubble() }.also { windowManager.addView(it, bubbleParams) }
  }

  fun update(next: OverlayView, targetBounds: Bounds?, screen: ScreenSize) {
    if (!isShown) show()
    view = next
    target = targetBounds
    val gravity = when (BubblePlacement.choose(targetBounds, screen)) {
      BubblePlacement.TOP -> Gravity.TOP or Gravity.CENTER_HORIZONTAL
      BubblePlacement.BOTTOM -> Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
    }
    if (bubbleParams.gravity != gravity) {
      bubbleParams.gravity = gravity
      bubbleView?.let { windowManager.updateViewLayout(it, bubbleParams) }
    }
  }

  /** The screen changed: whatever we were pointing at may not be there anymore. */
  fun clearTarget() {
    target = null
  }

  /**
   * Near full-screen Yes/No sheet. Touchable (unlike the highlight); our overlay windows are
   * never perceived, so the agent cannot answer its own question.
   */
  fun showConfirmation(request: ConfirmationRequest) {
    confirmation = request
    if (confirmView != null) return
    confirmView = composeView { ConfirmationSheet() }.also {
      windowManager.addView(
        it,
        WindowManager.LayoutParams(
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
          PixelFormat.TRANSLUCENT,
        ).apply {
          gravity = Gravity.BOTTOM
          title = "BaqueanoConfirmation"
        },
      )
    }
  }

  fun hideConfirmation() {
    confirmView?.let(windowManager::removeView)
    confirmView = null
    confirmation = null
  }

  fun hide() {
    hideConfirmation()
    highlightView?.let(windowManager::removeView)
    bubbleView?.let(windowManager::removeView)
    highlightView = null
    bubbleView = null
    target = null
    view = null
  }

  private fun composeView(content: @Composable () -> Unit) = ComposeView(service).apply {
    setViewTreeLifecycleOwner(this@OverlayController)
    setViewTreeSavedStateRegistryOwner(this@OverlayController)
    setContent(content)
  }

  @Composable
  private fun Highlight() {
    val rect = target ?: return
    Canvas(Modifier.fillMaxSize()) {
      val stroke = 3.dp.toPx()
      val arm = 22.dp.toPx()
      val pad = 6.dp.toPx()
      val l = rect.left - pad
      val t = rect.top - pad
      val r = rect.right + pad
      val b = rect.bottom + pad
      fun corner(x: Float, y: Float, dx: Float, dy: Float) {
        drawLine(Accent, Offset(x, y), Offset(x + dx * arm, y), stroke, StrokeCap.Square)
        drawLine(Accent, Offset(x, y), Offset(x, y + dy * arm), stroke, StrokeCap.Square)
      }
      corner(l, t, 1f, 1f)
      corner(r, t, -1f, 1f)
      corner(l, b, 1f, -1f)
      corner(r, b, -1f, -1f)
    }
  }

  @Composable
  private fun Bubble() {
    val phase = if (stopped) "aborted" else view?.phase ?: "planning"
    val shown = (view ?: OverlayView(phase, null, null, 0, 0, null)).copy(phase = phase)
    // Fixed size: the STOP button is always in the same place, whatever the text says.
    Row(
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      modifier = Modifier
        .size(width = BUBBLE_WIDTH, height = BUBBLE_HEIGHT)
        .background(Surface2, RoundedCornerShape(8.dp))
        .border(1.dp, BorderStrong, RoundedCornerShape(8.dp))
        .padding(start = 12.dp),
    ) {
      Box(Modifier.size(10.dp).background(colorOf(phase), CircleShape))
      BasicText(
        text = StatusText.stepCounter(shown),
        style = TextStyle(color = TextSecondary, fontFamily = FontFamily.Monospace, fontSize = 12.sp),
      )
      BasicText(
        text = StatusText.of(shown),
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        style = TextStyle(color = TextPrimary, fontFamily = FontFamily.Monospace, fontSize = 13.sp),
        modifier = Modifier.weight(1f),
      )
      Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
          .width(STOP_WIDTH)
          .height(BUBBLE_HEIGHT)
          .background(Danger, RoundedCornerShape(topEnd = 8.dp, bottomEnd = 8.dp))
          .clickable {
            stopped = true
            target = null
            onStop()
          },
      ) {
        BasicText(
          text = "STOP",
          style = TextStyle(color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp),
        )
      }
    }
  }

  @Composable
  private fun ConfirmationSheet() {
    val request = confirmation ?: return
    val answer = { yes: Boolean ->
      hideConfirmation()
      request.onAnswer(yes)
    }
    Column(
      verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.Bottom),
      modifier = Modifier
        .fillMaxSize()
        .background(Color(0xE60A0B0D))
        .padding(horizontal = 20.dp, vertical = 32.dp),
    ) {
      BasicText(
        text = request.app.uppercase(),
        style = TextStyle(color = Accent, fontFamily = FontFamily.Monospace, fontSize = 14.sp),
      )
      BasicText(
        text = request.question,
        style = TextStyle(color = TextPrimary, fontSize = 28.sp, fontWeight = FontWeight.Bold),
        modifier = Modifier.semantics { heading() },
      )
      request.detail?.let { detail ->
        BasicText(
          text = detail,
          style = TextStyle(color = TextPrimary, fontSize = 20.sp),
          modifier = Modifier
            .fillMaxWidth()
            .background(Surface2, RoundedCornerShape(8.dp))
            .border(1.dp, BorderStrong, RoundedCornerShape(8.dp))
            .padding(16.dp),
        )
      }
      SheetButton("Sí", "Sí, hacelo", Success, Color(0xFF0A0B0D)) { answer(true) }
      SheetButton("No", "No, cancelar", Danger, Color.White) { answer(false) }
    }
  }

  @Composable
  private fun SheetButton(label: String, spoken: String, color: Color, textColor: Color, onPress: () -> Unit) {
    Box(
      contentAlignment = Alignment.Center,
      modifier = Modifier
        .fillMaxWidth()
        .height(SHEET_BUTTON_HEIGHT)
        .background(color, RoundedCornerShape(12.dp))
        .semantics {
          role = Role.Button
          contentDescription = spoken
        }
        .clickable(onClick = onPress),
    ) {
      BasicText(
        text = label,
        style = TextStyle(color = textColor, fontSize = 32.sp, fontWeight = FontWeight.Bold),
      )
    }
  }

  private fun colorOf(phase: String) = when (phase) {
    "observing", "verifying" -> Info
    "done" -> Success
    "failed", "aborted", "awaitingConfirmation" -> Danger
    "paused" -> TextSecondary
    else -> Accent
  }

  private companion object {
    val BUBBLE_WIDTH = 320.dp
    val BUBBLE_HEIGHT = 56.dp
    val STOP_WIDTH = 76.dp
    val SHEET_BUTTON_HEIGHT = 96.dp
    const val BUBBLE_MARGIN_PX = 160
  }
}
