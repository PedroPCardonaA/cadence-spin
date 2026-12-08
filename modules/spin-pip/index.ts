import { NativeModule, requireOptionalNativeModule, type EventSubscription } from 'expo';
import { useEffect, useState } from 'react';

export type PipAction = 'togglePause' | 'skip' | 'toggleCues';

export type SessionNotification = {
  /** e.g. "Sprint · 4/12" */
  title: string;
  /** e.g. "100–110 RPM · Resistance 7 · Standing" */
  text: string;
  /** Epoch ms when the current segment ends (drives the native countdown). */
  endsAt: number;
  paused: boolean;
  voice: boolean;
  /** Very short text for the Android 16 status-bar chip. */
  chip: string;
};

type Events = {
  onPipModeChanged(e: { isInPip: boolean }): void;
  onAction(e: { action: PipAction }): void;
  onTick(e: { now: number }): void;
};

declare class SpinPipNative extends NativeModule<Events> {
  isPipSupported(): boolean;
  isInPip(): boolean;
  setPipState(enabled: boolean, paused: boolean, voice: boolean, ratioW: number, ratioH: number): void;
  enterPip(): void;
  startTicker(intervalMs: number): void;
  stopTicker(): void;
  startSession(options: SessionNotification): void;
  updateSession(options: SessionNotification): void;
  stopSession(): void;
  duck(maxMs: number): void;
  unduck(): void;
  beep(long: boolean): void;
  vibrate(pattern: number[]): void;
}

/** Null in Expo Go / web / tests: everything below degrades to no-ops or JS fallbacks. */
const native = requireOptionalNativeModule<SpinPipNative>('SpinPip');

export const isNativeAvailable = native != null;

export function isPipSupported(): boolean {
  return native?.isPipSupported() ?? false;
}

/** Enable/disable automatic PiP on leaving the app and refresh the PiP buttons. */
export function setPipState(opts: { enabled: boolean; paused: boolean; voice: boolean; ratio?: [number, number] }) {
  const [w, h] = opts.ratio ?? [4, 3];
  native?.setPipState(opts.enabled, opts.paused, opts.voice, w, h);
}

export function enterPip() {
  native?.enterPip();
}

export function startSessionNotification(n: SessionNotification) {
  native?.startSession(n);
}

export function updateSessionNotification(n: SessionNotification) {
  native?.updateSession(n);
}

export function stopSessionNotification() {
  native?.stopSession();
}

export function duck(maxMs: number) {
  native?.duck(maxMs);
}

export function unduck() {
  native?.unduck();
}

export function beep(long = false) {
  native?.beep(long);
}

/** Pattern of [on, off, on, ...] in ms. */
export function vibrate(pattern: number[]) {
  native?.vibrate(pattern);
}

export function addActionListener(cb: (action: PipAction) => void): EventSubscription | null {
  return native?.addListener('onAction', (e) => cb(e.action)) ?? null;
}

/**
 * A ticker that keeps firing while the app is in PiP or in the background.
 * React Native pauses JS timers when the activity pauses, so on device we use a native Handler.
 */
export function startTicker(intervalMs: number, cb: (now: number) => void): () => void {
  if (native) {
    const sub = native.addListener('onTick', (e) => cb(e.now));
    native.startTicker(intervalMs);
    return () => {
      sub.remove();
      native.stopTicker();
    };
  }
  const id = setInterval(() => cb(Date.now()), intervalMs);
  return () => clearInterval(id);
}

/** True while the activity is shown in the floating PiP window. */
export function usePipMode(): boolean {
  const [inPip, setInPip] = useState(() => native?.isInPip() ?? false);
  useEffect(() => {
    if (!native) return;
    const sub = native.addListener('onPipModeChanged', (e) => setInPip(e.isInPip));
    return () => sub.remove();
  }, []);
  return inPip;
}
