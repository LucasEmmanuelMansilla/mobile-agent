package dev.baqueano.agentos

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import dev.baqueano.agentos.core.ActionDecoder
import dev.baqueano.agentos.core.ComponentKey
import dev.baqueano.agentos.core.EnabledServices
import dev.baqueano.agentos.core.OverlayView
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AgentOsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AgentOs")

    // The user turned the service on in system settings.
    Function("isAccessibilityServiceEnabled") {
      val setting = Settings.Secure.getString(
        context.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
      )
      EnabledServices.contains(
        setting,
        ComponentKey(context.packageName, AgentAccessibilityService::class.java.name),
      )
    }

    // The system has actually bound the service in this process.
    Function("isAccessibilityServiceConnected") {
      AgentAccessibilityService.isConnected
    }

    Function("openAccessibilitySettings") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    // Perception: UiSnapshot JSON of the current screen (validated again on the JS side).
    AsyncFunction("captureSnapshot") { promise: Promise ->
      val service = AgentAccessibilityService.instance
        ?: return@AsyncFunction promise.reject(
          "E_SERVICE_DISCONNECTED",
          "The accessibility service is not connected",
          null,
        )
      service.captureAsync { result ->
        result.fold(
          onSuccess = { promise.resolve(it) },
          onFailure = {
            val code = if (it is AgentAccessibilityService.NoWindowException) "E_NO_WINDOW" else "E_CAPTURE"
            promise.reject(code, it.message, it)
          },
        )
      }
    }

    // Actuation: always resolves with { ok } / { ok: false, error } (the ActuationPort shape).
    AsyncFunction("performAction") { action: Map<String, Any?>, promise: Promise ->
      val command = ActionDecoder.decode(action).getOrElse {
        return@AsyncFunction promise.resolve(mapOf("ok" to false, "error" to it.message))
      }
      val service = AgentAccessibilityService.instance
        ?: return@AsyncFunction promise.resolve(
          mapOf("ok" to false, "error" to "The accessibility service is not connected"),
        )
      service.performAsync(command) { result ->
        promise.resolve(
          result.fold(
            onSuccess = { mapOf("ok" to true) },
            onFailure = { mapOf("ok" to false, "error" to (it.message ?: "Action failed")) },
          ),
        )
      }
    }

    // Overlay: bubble with status + STOP, and the highlight on the node about to be touched.
    Events("onStopPressed")
    OnCreate { AgentAccessibilityService.onStopPressed = { sendEvent("onStopPressed", emptyMap<String, Any>()) } }
    OnDestroy {
      AgentAccessibilityService.onStopPressed = null
      speech?.shutdown()
      speech = null
    }

    Function("overlayShow") { AgentAccessibilityService.instance?.showOverlay() }
    Function("overlayHide") { AgentAccessibilityService.instance?.hideOverlay() }
    Function("overlayUpdate") { view: Map<String, Any?> ->
      AgentAccessibilityService.instance?.updateOverlay(
        OverlayView(
          phase = view["phase"] as? String ?: "planning",
          thought = view["thought"] as? String,
          detail = view["detail"] as? String,
          step = (view["step"] as? Number)?.toInt() ?: 0,
          maxSteps = (view["maxSteps"] as? Number)?.toInt() ?: 0,
          targetIndex = (view["targetIndex"] as? Number)?.toInt(),
        ),
      )
    }

    // Voice: TextToSpeech in Rioplatense Spanish (created on first use, lives with the module).
    Function("speak") { text: String, interrupt: Boolean ->
      val voice = speech ?: Speech(context).also { speech = it }
      voice.speak(text, interrupt)
    }
    Function("stopSpeaking") { speech?.stop() }

    // Kill switch: refuses every native action until released (new run).
    Function("engageHardStop") { AgentAccessibilityService.hardStop.engage() }
    Function("releaseHardStop") { AgentAccessibilityService.hardStop.release() }

    // Clock: resolved from a native Handler because JS timers freeze in background (spike 02).
    AsyncFunction("sleep") { ms: Int, promise: Promise ->
      mainHandler.postDelayed({ promise.resolve(null) }, ms.toLong().coerceAtLeast(0))
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private var speech: Speech? = null
}
