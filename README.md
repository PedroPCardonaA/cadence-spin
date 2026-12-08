# Cadence: spin session timer

Pick a training plan (or a **Random ride**, shuffled fresh each time), choose the session length, ride. Leave the app (go to Spotify or YouTube) and the timer shrinks into a floating Picture-in-Picture window with pause, skip and cue-mode buttons. A notification with a live countdown keeps it running even after the floating window is closed.

- **Cues:** voice announcements over ducked music, or beeps + vibration. In **Settings** you can change the announce lead (5/10/15 s), turn the 3‑2‑1 beeps on or off, and set vibration strength, voice speed and accent.
- **Crash-safe:** a ride in progress is saved every 10 s. If the app is killed it picks up silently within 2 minutes; after longer it asks whether to Resume (the gap counts as a pause), End & save, or Discard.
- **History:** stats, streaks and charts from a local SQLite database. **Settings → Data** exports a JSON backup or a CSV spreadsheet through the share sheet, and imports a backup (duplicate rides are skipped).

## Build & install on your phone (no Android Studio needed)

```bash
npm install
npx eas-cli@latest login                                   # free Expo account
npx eas-cli@latest build -p android --profile development  # dev build (hot reload)
# or a standalone app:
npx eas-cli@latest build -p android --profile preview
```

When the build finishes, open the link or QR code on the phone and install the APK (allow "install unknown apps" for your browser).

With the **development** build installed, run `npm start` on the computer. The phone and computer must be on the same Wi-Fi. Open Cadence and connect; JS and UI changes reload instantly. Changes in `modules/spin-pip` (Kotlin) need a new EAS build.

**First run on Samsung:** tap "Open settings" on the Ride tab, then set **Battery → Unrestricted**, so One UI never pauses the timer.

## Local development (build on this machine)

One-time setup (Manjaro):

```bash
sudo pacman -S --needed jdk17-openjdk android-udev
sudo usermod -aG adbusers $USER        # log out/in once afterwards
# Android SDK lives in ~/Android/Sdk; JAVA_HOME / ANDROID_HOME are set in ~/.zshrc
sdkmanager "platform-tools" "platforms;android-37.0" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
yes | sdkmanager --licenses
```

On the phone: Settings → About phone → Software information → tap **Build number** 7×. Then turn on Developer options → **USB debugging**, plug in the phone and allow the computer. `adb devices` should list it.

| Command | What |
| --- | --- |
| `npm run android:device` | Build the debug dev client, install it on the phone and start Metro. JS changes hot-reload; Kotlin changes rebuild incrementally |
| `npm run android:release` | Standalone release build (no Metro), the closest to the real app |
| `npm run logs` | Logcat filtered to the native module (`SpinPip`), JS `console.log` (`ReactNativeJS`) and crashes |
| `j` in the Metro terminal | Opens React Native DevTools (JS debugger, console, React tree) |

Useful checks while a ride is running:

```bash
adb shell dumpsys activity service expo.modules.spinpip.SessionService   # foreground service alive?
adb shell dumpsys activity activities | grep -i pip                         # PiP state
```

**Emulator:** `emulator -avd Cadence_S26` (Android 16 QPR2 with Google Play, sized like the S26). It uses software rendering (`swiftshader_indirect`) because host GPU mode hangs on this dual Intel/NVIDIA laptop.

**After adding a native package** (anything with Android code, e.g. reanimated), rebuild with `npm run android:device` and restart Metro with `npx expo start --dev-client --clear`. Otherwise the cached bundle can crash on start.

**Memory:** the machine has no swap, so the emulator (~3–5 GB), Gradle (4 GB) and the Kotlin daemon (2 GB) together can overload it. After a build, run `cd android && ./gradlew --stop` to free about 6 GB. Limits are set in `~/.gradle/gradle.properties`.

`android/` is generated (Continuous Native Generation) and git-ignored. Change native config through `app.json` or `modules/spin-pip/plugin`, never by hand. `npx expo prebuild --clean` regenerates it.

## Project layout

| Path | What |
| --- | --- |
| `modules/spin-pip/` | Local native module (Kotlin): PiP auto-enter and buttons, foreground service and countdown notification, native ticker, beeps, music ducking, vibration |
| `src/app/` | Screens (expo-router): Ride and History tabs, Setup, Session (with a compact PiP layout), Summary, Editor |
| `src/lib/scale.ts` | Scales a plan to 20/30/45/60/custom minutes |
| `src/lib/engine.ts` | Timestamp-based session engine and cue scheduling (announce lead, countdown on/off) |
| `src/lib/random.ts` | Seeded random-ride generator (exact length, recovery after hard efforts) |
| `src/lib/restore.ts` | Decides what to do with a ride left behind by a crash |
| `src/lib/backup.ts` | Backup JSON build/validate, CSV export, duplicate detection |
| `src/lib/stats.ts` | Weekly and daily minutes, streaks, plan breakdown (pure functions) |
| `src/db/` | SQLite (`cadence.db`): custom plans, ride history, backup export/import |
| `src/store/` | zustand stores: session (plus crash persistence) and settings (kv-store) |
| `assets/brand/` | Icon and splash SVG sources (render with `rsvg-convert`) |

## Checks

```bash
npm test          # jest: scaling, engine, cues, stats, restore, backup, random rides
npm run typecheck
npx expo lint
```
