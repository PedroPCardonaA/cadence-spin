package expo.modules.spinpip

import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/** Shared action identifiers used by the PiP window buttons and the notification buttons. */
object SpinActions {
  const val BROADCAST = "expo.modules.spinpip.ACTION"
  const val EXTRA_ACTION = "action"

  const val TOGGLE_PAUSE = "togglePause"
  const val SKIP = "skip"
  const val TOGGLE_CUES = "toggleCues"

  private val requestCodes = mapOf(TOGGLE_PAUSE to 1, SKIP to 2, TOGGLE_CUES to 3)

  fun pendingIntent(context: Context, action: String): PendingIntent {
    val intent = Intent(BROADCAST)
      .setPackage(context.packageName)
      .putExtra(EXTRA_ACTION, action)
    return PendingIntent.getBroadcast(
      context,
      requestCodes[action] ?: 0,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
