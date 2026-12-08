package expo.modules.spinpip

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.Build
import android.os.IBinder
import android.util.Log

/** What the ongoing notification shows. Kept in a companion so the module can update it without restarting the service. */
data class SessionNotificationState(
  val title: String,
  val text: String,
  val endsAt: Long,
  val paused: Boolean,
  val voice: Boolean,
  val chip: String
)

/**
 * Foreground service that keeps the process (and therefore the JS session engine) alive while the user
 * is in Spotify/YouTube, even after the PiP window is closed. Shows a native countdown chronometer.
 */
class SessionService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    Log.d(TAG, "onStartCommand action=${intent?.action}")
    if (intent?.action == ACTION_STOP) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }
    val notification = buildNotification(this, state ?: placeholderState())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // The user swiped the app away from recents: end the session cleanly.
    Log.d(TAG, "Task removed: stopping session service")
    state = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
    super.onTaskRemoved(rootIntent)
  }

  companion object {
    private const val TAG = "SpinPip"
    const val CHANNEL_ID = "spin_session"
    const val NOTIFICATION_ID = 4107
    const val ACTION_STOP = "expo.modules.spinpip.STOP"

    @Volatile var state: SessionNotificationState? = null
    @Volatile var running = false

    private fun placeholderState() = SessionNotificationState("Session", "", System.currentTimeMillis(), false, true, "")

    fun start(context: Context, newState: SessionNotificationState) {
      state = newState
      Log.d(TAG, "Starting foreground service: ${newState.title}")
      ensureChannel(context)
      val intent = Intent(context, SessionService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      running = true
    }

    fun update(context: Context, newState: SessionNotificationState) {
      state = newState
      if (!running) return
      Log.d(TAG, "Notification update: ${newState.title} paused=${newState.paused} voice=${newState.voice}")
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.notify(NOTIFICATION_ID, buildNotification(context, newState))
    }

    fun stop(context: Context) {
      state = null
      if (!running) return
      running = false
      Log.d(TAG, "Stopping foreground service")
      context.stopService(Intent(context, SessionService::class.java))
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(NOTIFICATION_ID)
    }

    private fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.getNotificationChannel(CHANNEL_ID) != null) return
      val channel = NotificationChannel(CHANNEL_ID, "Active session", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Shows the running spin session with a countdown"
        setShowBadge(false)
        enableVibration(false)
        setSound(null, null)
      }
      nm.createNotificationChannel(channel)
    }

    @Suppress("DEPRECATION")
    fun buildNotification(context: Context, s: SessionNotificationState): Notification {
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, CHANNEL_ID)
      } else {
        Notification.Builder(context)
      }

      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
      }
      val contentIntent = launch?.let {
        PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      }

      builder
        .setSmallIcon(R.drawable.spin_ic_ring)
        .setContentTitle(s.title)
        .setContentText(s.text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setShowWhen(true)
        .setCategory(Notification.CATEGORY_PROGRESS)
        .setVisibility(Notification.VISIBILITY_PUBLIC)

      contentIntent?.let { builder.setContentIntent(it) }

      if (s.paused) {
        builder.setUsesChronometer(false).setShowWhen(false).setSubText("Paused")
      } else {
        builder.setUsesChronometer(true).setWhen(s.endsAt)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) builder.setChronometerCountDown(true)
      }

      builder.addAction(
        action(context, if (s.paused) R.drawable.spin_ic_play else R.drawable.spin_ic_pause,
          if (s.paused) "Resume" else "Pause", SpinActions.TOGGLE_PAUSE)
      )
      builder.addAction(action(context, R.drawable.spin_ic_skip, "Skip", SpinActions.SKIP))
      builder.addAction(
        action(context, if (s.voice) R.drawable.spin_ic_voice else R.drawable.spin_ic_quiet,
          if (s.voice) "Voice" else "Quiet", SpinActions.TOGGLE_CUES)
      )

      // Android 16 "Live Update": shows the countdown as a status-bar chip / Samsung Now Bar.
      if (Build.VERSION.SDK_INT >= 36) {
        builder.setRequestPromotedOngoing(true)
        if (s.chip.isNotEmpty()) builder.setShortCriticalText(s.chip)
      }

      return builder.build()
    }

    private fun action(context: Context, icon: Int, title: String, id: String): Notification.Action =
      Notification.Action.Builder(Icon.createWithResource(context, icon), title, SpinActions.pendingIntent(context, id)).build()
  }
}
