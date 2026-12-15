package dev.baqueano.agentos

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import dev.baqueano.agentos.core.ComponentKey
import dev.baqueano.agentos.core.EnabledServices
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

    // Clock: resolved from a native Handler because JS timers freeze in background (spike 02).
    AsyncFunction("sleep") { ms: Int, promise: Promise ->
      mainHandler.postDelayed({ promise.resolve(null) }, ms.toLong().coerceAtLeast(0))
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
}
