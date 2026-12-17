package dev.baqueano.agentos

import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.telephony.TelephonyManager
import dev.baqueano.agentos.core.ActionGuard
import dev.baqueano.agentos.core.AppEntry
import dev.baqueano.agentos.core.AppMatch
import dev.baqueano.agentos.core.DeviceCommand
import dev.baqueano.agentos.core.Direction
import dev.baqueano.agentos.core.PhoneStatus
import dev.baqueano.agentos.core.SystemPages
import dev.baqueano.agentos.core.VolumeMath

/**
 * System actions through Android's public APIs (apps, settings pages, volume, flashlight,
 * status): no tapping on brand-specific screens, so they work the same on every phone.
 * Succeeds with what Android answered, worded for the agent.
 */
internal class SystemActions(context: Context) {
  private val app = context.applicationContext
  private val audio = app.getSystemService(AudioManager::class.java)
  private val camera = app.getSystemService(CameraManager::class.java)

  /** The torch's state as Android last reported it (null until it does). */
  @Volatile
  private var torchOn: Boolean? = null
  private val torchCamera: String? = runCatching {
    camera.cameraIdList.firstOrNull {
      camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
    }
  }.getOrNull()

  init {
    if (torchCamera != null) {
      camera.registerTorchCallback(
        object : CameraManager.TorchCallback() {
          override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
            if (cameraId == torchCamera) torchOn = enabled
          }
        },
        Handler(Looper.getMainLooper()),
      )
    }
  }

  fun perform(command: DeviceCommand.System): Result<String?> = runCatching {
    when (command) {
      is DeviceCommand.OpenApp -> openApp(command.name)
      is DeviceCommand.OpenSettings -> openSettings(command.page)
      is DeviceCommand.SetVolume -> setVolume(command)
      is DeviceCommand.Flashlight -> flashlight(command.on)
      DeviceCommand.DeviceStatus -> status().line()
    }
  }

  private fun openApp(name: String): String {
    val found = AppMatch.find(launchableApps(), name)
    val only = found.singleOrNull() ?: fail(AppMatch.describeMiss(name, found))
    if (ActionGuard.isBlocked(only.packageName)) fail("Blocked app: ${only.label}")
    val intent = app.packageManager.getLaunchIntentForPackage(only.packageName)
      ?: fail("${only.label} cannot be opened")
    app.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    return "opened \"${only.label}\""
  }

  private fun launchableApps(): List<AppEntry> {
    val pm = app.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return pm.queryIntentActivities(launcher, 0)
      .filter { it.activityInfo.packageName != app.packageName }
      .map { AppEntry(it.loadLabel(pm).toString(), it.activityInfo.packageName) }
  }

  private fun openSettings(page: String): String {
    val action = SystemPages.ACTIONS[page] ?: fail("Unknown settings page: $page")
    val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (intent.resolveActivity(app.packageManager) != null) {
      app.startActivity(intent)
      return "opened the $page settings"
    }
    app.startActivity(Intent(SystemPages.FALLBACK).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    return "this phone has no $page page of its own; opened the main Settings"
  }

  private fun setVolume(command: DeviceCommand.SetVolume): String {
    val stream = streamOf(command.stream)
    if (command.level != null) {
      val index = VolumeMath.toIndex(command.level, minOf(stream), audio.getStreamMaxVolume(stream))
      try {
        audio.setStreamVolume(stream, index, AudioManager.FLAG_SHOW_UI)
      } catch (e: SecurityException) {
        // Silencing the ringer can need Do Not Disturb access: vibrate is the closest allowed.
        if (stream != AudioManager.STREAM_RING || index != minOf(stream)) throw e
        audio.ringerMode = AudioManager.RINGER_MODE_VIBRATE
        return "ring volume is now 0% (vibrate: silent needs Do Not Disturb access)"
      }
    } else {
      val adjust =
        if (command.direction == Direction.DOWN) AudioManager.ADJUST_LOWER else AudioManager.ADJUST_RAISE
      audio.adjustStreamVolume(stream, adjust, AudioManager.FLAG_SHOW_UI)
    }
    return "${command.stream} volume is now ${percentOf(stream)}%"
  }

  private fun flashlight(on: Boolean): String {
    val id = torchCamera ?: fail("This phone has no flashlight")
    camera.setTorchMode(id, on)
    torchOn = on
    return "flashlight is ${if (on) "on" else "off"}"
  }

  private fun status(): PhoneStatus {
    val battery = app.getSystemService(BatteryManager::class.java)
    val connectivity = app.getSystemService(ConnectivityManager::class.java)
    val caps = runCatching { connectivity.getNetworkCapabilities(connectivity.activeNetwork) }.getOrNull()
    val internet = when {
      caps == null -> "none"
      caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
      caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "mobile data"
      else -> "other"
    }
    return PhoneStatus(
      battery = battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).takeIf { it in 0..100 },
      charging = battery.isCharging,
      volume = VolumeMath.STREAMS.associateWith { percentOf(streamOf(it)) },
      wifi = runCatching { app.getSystemService(WifiManager::class.java).isWifiEnabled }.getOrNull(),
      bluetooth = runCatching { app.getSystemService(BluetoothManager::class.java).adapter?.isEnabled }.getOrNull(),
      mobileData = runCatching { app.getSystemService(TelephonyManager::class.java).isDataEnabled }.getOrNull(),
      airplane = Settings.Global.getInt(app.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1,
      flashlight = if (torchCamera == null) null else torchOn ?: false,
      internet = internet,
    )
  }

  private fun streamOf(name: String): Int = when (name) {
    "media" -> AudioManager.STREAM_MUSIC
    "ring" -> AudioManager.STREAM_RING
    "notification" -> AudioManager.STREAM_NOTIFICATION
    "alarm" -> AudioManager.STREAM_ALARM
    else -> fail("Unknown volume stream: $name")
  }

  private fun minOf(stream: Int): Int = audio.getStreamMinVolume(stream)

  private fun percentOf(stream: Int): Int =
    VolumeMath.toPercent(audio.getStreamVolume(stream), minOf(stream), audio.getStreamMaxVolume(stream))

  private fun fail(message: String): Nothing = throw IllegalStateException(message)
}
