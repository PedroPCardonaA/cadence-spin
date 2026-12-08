package expo.modules.spinpip

import android.app.Activity
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.util.Rational
import androidx.activity.ComponentActivity
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import androidx.lifecycle.Lifecycle
import com.facebook.react.ReactApplication
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.lang.ref.WeakReference

class SessionOptions : Record {
  @Field val title: String = ""
  @Field val text: String = ""
  @Field val endsAt: Double = 0.0
  @Field val paused: Boolean = false
  @Field val voice: Boolean = true
  @Field val chip: String = ""
}

private const val TAG = "SpinPip"

class SpinPipModule : Module() {
  // PiP state
  private var pipEnabled = false
  private var paused = false
  private var voice = true
  private var aspect = Rational(4, 3)
  private var listenerActivity: WeakReference<ComponentActivity>? = null
  private val pipListener = Consumer<PictureInPictureModeChangedInfo> { info ->
    val inPip = info.isInPictureInPictureMode
    Log.d(TAG, "PiP mode changed: inPip=$inPip")
    // Post so this runs after the activity lifecycle callback currently being dispatched (onPause/onStop).
    mainHandler.post { syncReactRendering() }
    sendEvent("onPipModeChanged", mapOf("isInPip" to inPip))
  }

  /**
   * Android pauses the activity while it is shown in the PiP window, and React Native's Fabric renderer
   * stops applying UI updates on host pause, so the floating window would freeze on its first frame.
   * The PiP window is visible, so keep React "resumed" while in PiP; pause it again once PiP closes and
   * the activity isn't resumed (closed window, as opposed to expanded back to full screen).
   */
  private fun syncReactRendering() {
    val act = activity ?: return
    val host = (act.application as? ReactApplication)?.reactHost ?: return
    val inPip = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && act.isInPictureInPictureMode
    val resumed = (act as? ComponentActivity)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) == true
    when {
      inPip && !resumed -> {
        Log.d(TAG, "In PiP while paused: resuming React host so the floating window keeps rendering")
        host.onHostResume(act)
      }
      !inPip && !resumed -> {
        Log.d(TAG, "Left PiP and not resumed: pausing React host")
        host.onHostPause(act)
      }
    }
  }

  // Native ticker (JS timers are paused by React Native while the activity is paused, e.g. in PiP)
  private val mainHandler = Handler(Looper.getMainLooper())
  private var tickInterval = 250L
  private var ticking = false
  private val tickRunnable = object : Runnable {
    override fun run() {
      if (!ticking) return
      sendEvent("onTick", mapOf("now" to System.currentTimeMillis().toDouble()))
      mainHandler.postDelayed(this, tickInterval)
    }
  }

  // Action receiver (PiP buttons + notification buttons)
  private var receiver: BroadcastReceiver? = null

  // Audio cues
  private var focusRequest: AudioFocusRequest? = null
  private var toneGenerator: ToneGenerator? = null
  private val unduckRunnable = Runnable { abandonFocus() }
  private var duckUntil = 0L

  /** Keep other apps ducked for at least `ms` more; overlapping cues extend rather than cut the duck. */
  private fun holdDuck(ms: Long) {
    val until = System.currentTimeMillis() + ms
    if (until <= duckUntil) return
    duckUntil = until
    mainHandler.removeCallbacks(unduckRunnable)
    mainHandler.postDelayed(unduckRunnable, ms)
  }

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val activity: Activity?
    get() = appContext.currentActivity

  override fun definition() = ModuleDefinition {
    Name("SpinPip")

    Events("onPipModeChanged", "onAction", "onTick")

    OnCreate {
      registerActionReceiver()
    }

    OnDestroy {
      ticking = false
      mainHandler.removeCallbacksAndMessages(null)
      unregisterActionReceiver()
      abandonFocus()
      toneGenerator?.release()
      toneGenerator = null
      appContext.reactContext?.let { SessionService.stop(it) }
    }

    OnActivityEntersForeground {
      attachPipListener()
    }

    // When auto-entering PiP, onPause may arrive after the PiP-mode callback and pause React again.
    OnActivityEntersBackground {
      mainHandler.post { syncReactRendering() }
    }

    // Android 8–11 have no auto-enter, so enter PiP manually when the user presses home.
    OnUserLeavesActivity {
      if (pipEnabled && Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        Log.d(TAG, "User leaving activity: entering PiP manually (API < 31)")
        enterPipInternal()
      }
    }

    // ---- Picture-in-picture -------------------------------------------------------------

    Function("isPipSupported") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        context.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    Function("isInPip") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) activity?.isInPictureInPictureMode ?: false else false
    }

    Function("setPipState") { enabled: Boolean, isPaused: Boolean, isVoice: Boolean, ratioW: Int, ratioH: Int ->
      pipEnabled = enabled
      paused = isPaused
      voice = isVoice
      if (ratioW > 0 && ratioH > 0) aspect = Rational(ratioW, ratioH)
      Log.d(TAG, "setPipState enabled=$enabled paused=$isPaused voice=$isVoice aspect=$aspect")
      attachPipListener()
      applyPipParams()
    }

    Function("enterPip") {
      enterPipInternal()
    }

    // ---- Ticker ---------------------------------------------------------------------------

    Function("startTicker") { intervalMs: Int ->
      tickInterval = intervalMs.coerceAtLeast(50).toLong()
      if (!ticking) {
        ticking = true
        mainHandler.post(tickRunnable)
      }
    }

    Function("stopTicker") {
      ticking = false
      mainHandler.removeCallbacks(tickRunnable)
    }

    // ---- Foreground service / notification -------------------------------------------------

    Function("startSession") { options: SessionOptions ->
      Log.d(TAG, "startSession '${options.title}' endsAt=${options.endsAt.toLong()}")
      SessionService.start(context, options.toState())
    }

    Function("updateSession") { options: SessionOptions ->
      SessionService.update(context, options.toState())
    }

    Function("stopSession") {
      Log.d(TAG, "stopSession")
      SessionService.stop(context)
    }

    // ---- Cues -----------------------------------------------------------------------------

    /** Lower other apps' audio (Spotify/YouTube duck instead of pausing). Auto-releases after maxMs. */
    Function("duck") { maxMs: Int ->
      requestFocus()
      holdDuck(maxMs.coerceAtLeast(500).toLong())
    }

    /** Release the duck shortly (e.g. when speech finished). */
    Function("unduck") {
      duckUntil = System.currentTimeMillis() + 300
      mainHandler.removeCallbacks(unduckRunnable)
      mainHandler.postDelayed(unduckRunnable, 300)
    }

    /** Plays a short (or long) beep on the media stream, ducking other audio around it. */
    Function("beep") { long: Boolean ->
      val duration = if (long) 600 else 160
      requestFocus()
      val tg = toneGenerator ?: ToneGenerator(AudioManager.STREAM_MUSIC, 90).also { toneGenerator = it }
      tg.startTone(if (long) ToneGenerator.TONE_CDMA_ABBR_ALERT else ToneGenerator.TONE_PROP_BEEP, duration)
      holdDuck(duration + 250L)
    }

    Function("vibrate") { pattern: List<Long> ->
      vibrate(pattern)
    }
  }

  private fun SessionOptions.toState() =
    SessionNotificationState(title, text, endsAt.toLong(), paused, voice, chip)

  // ---- PiP helpers ------------------------------------------------------------------------

  private fun attachPipListener() {
    val current = activity as? ComponentActivity ?: return
    if (listenerActivity?.get() === current) return
    listenerActivity?.get()?.removeOnPictureInPictureModeChangedListener(pipListener)
    current.addOnPictureInPictureModeChangedListener(pipListener)
    listenerActivity = WeakReference(current)
  }

  private fun buildPipParams(): PictureInPictureParams? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
    val ctx = appContext.reactContext ?: return null
    val actions = listOf(
      remoteAction(ctx, if (paused) R.drawable.spin_ic_play else R.drawable.spin_ic_pause,
        if (paused) "Resume" else "Pause", SpinActions.TOGGLE_PAUSE),
      remoteAction(ctx, R.drawable.spin_ic_skip, "Skip", SpinActions.SKIP),
      remoteAction(ctx, if (voice) R.drawable.spin_ic_voice else R.drawable.spin_ic_quiet,
        if (voice) "Voice cues" else "Quiet cues", SpinActions.TOGGLE_CUES)
    )
    val builder = PictureInPictureParams.Builder()
      .setAspectRatio(aspect)
      .setActions(actions)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(pipEnabled)
      builder.setSeamlessResizeEnabled(false)
    }
    return builder.build()
  }

  private fun applyPipParams() {
    val act = activity ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    act.runOnUiThread {
      try {
        buildPipParams()?.let { act.setPictureInPictureParams(it) }
      } catch (e: IllegalStateException) {
        // Activity doesn't declare supportsPictureInPicture (e.g. Expo Go).
        Log.w(TAG, "setPictureInPictureParams failed", e)
      }
    }
  }

  private fun enterPipInternal() {
    val act = activity ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    act.runOnUiThread {
      try {
        buildPipParams()?.let { act.enterPictureInPictureMode(it) }
      } catch (e: IllegalStateException) {
        Log.w(TAG, "enterPictureInPictureMode failed", e)
      }
    }
  }

  private fun remoteAction(ctx: Context, icon: Int, title: String, id: String): RemoteAction =
    RemoteAction(Icon.createWithResource(ctx, icon), title, title, SpinActions.pendingIntent(ctx, id))

  // ---- Broadcast receiver -------------------------------------------------------------------

  private fun registerActionReceiver() {
    val ctx = appContext.reactContext?.applicationContext ?: return
    if (receiver != null) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(c: Context?, intent: Intent?) {
        val action = intent?.getStringExtra(SpinActions.EXTRA_ACTION) ?: return
        Log.d(TAG, "Action received: $action")
        sendEvent("onAction", mapOf("action" to action))
      }
    }
    val filter = IntentFilter(SpinActions.BROADCAST)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.registerReceiver(r, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      ctx.registerReceiver(r, filter)
    }
    receiver = r
  }

  private fun unregisterActionReceiver() {
    val r = receiver ?: return
    try {
      appContext.reactContext?.applicationContext?.unregisterReceiver(r)
    } catch (ignored: IllegalArgumentException) {
    }
    receiver = null
  }

  // ---- Audio focus / vibration ------------------------------------------------------------------

  private fun audioManager() = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  @Suppress("DEPRECATION")
  private fun requestFocus() {
    val am = audioManager()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (focusRequest != null) return
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
      val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(attrs)
        .setWillPauseWhenDucked(false)
        .build()
      val result = am.requestAudioFocus(req)
      Log.d(TAG, "Audio focus (duck) requested: result=$result")
      focusRequest = req
    } else {
      am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
    }
  }

  @Suppress("DEPRECATION")
  private fun abandonFocus() {
    duckUntil = 0L
    val am = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focusRequest?.let {
        am.abandonAudioFocusRequest(it)
        Log.d(TAG, "Audio focus abandoned")
      }
      focusRequest = null
    } else {
      am.abandonAudioFocus(null)
    }
  }

  @Suppress("DEPRECATION")
  private fun vibrate(pattern: List<Long>) {
    if (pattern.isEmpty()) return
    val vibrator: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
      context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }
    if (!vibrator.hasVibrator()) return
    // Waveform: [off, on, off, on, ...]
    val timings = longArrayOf(0L) + pattern.toLongArray()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      vibrator.vibrate(
        VibrationEffect.createWaveform(timings, -1),
        VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM)
      )
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
      vibrator.vibrate(VibrationEffect.createWaveform(timings, -1), attrs)
    } else {
      vibrator.vibrate(timings, -1)
    }
  }
}
