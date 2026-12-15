package dev.baqueano.agentos

import android.content.Context
import android.content.Intent
import android.provider.Settings
import dev.baqueano.agentos.core.ComponentKey
import dev.baqueano.agentos.core.EnabledServices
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
  }
}
