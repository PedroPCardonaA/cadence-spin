import * as Speech from 'expo-speech';
import * as Native from '../../modules/spin-pip';
import type { Cue } from './engine';
import { useSettings } from '../store/settings';
import type { CueMode, Segment } from './types';

let speaking = false;

function say(text: string) {
  const { voiceRate, voiceId } = useSettings.getState();
  speaking = true;
  Native.duck(12_000);
  const done = () => {
    speaking = false;
    Native.unduck();
  };
  Speech.stop();
  Speech.speak(text, { rate: voiceRate, voice: voiceId ?? undefined, language: voiceId ? undefined : 'en-US', onDone: done, onStopped: done, onError: done });
}

/** Vibrates an [on, off, on, ...] pattern, scaled by the vibration setting. */
function buzz(pattern: number[]) {
  const level = useSettings.getState().vibration;
  if (level === 'off') return;
  Native.vibrate(level === 'light' ? pattern.map((ms, i) => (i % 2 === 0 ? Math.max(40, Math.round(ms * 0.4)) : ms)) : pattern);
}

/** Speaks a sample announcement with the current voice settings. */
export function previewVoice() {
  say('Next up: Sprint. 30 seconds. Stand up. Cadence 100 to 110. Resistance 7.');
}

export function durationWords(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} seconds`;
  const mins = `${m} ${m === 1 ? 'minute' : 'minutes'}`;
  return s ? `${mins} ${s}` : mins;
}

/** e.g. "Sprint. 30 seconds. Stand up. Cadence 100 to 110. Resistance 7." */
export function describeSegment(seg: Segment, previous?: Segment | null): string {
  const parts = [seg.name, durationWords(seg.seconds)];
  if (!previous || previous.position !== seg.position) {
    parts.push(seg.position === 'standing' ? 'Stand up' : previous ? 'Sit down' : 'Seated');
  }
  parts.push(`Cadence ${seg.rpm[0]} to ${seg.rpm[1]}`);
  parts.push(`Resistance ${seg.resistance}`);
  return parts.join('. ') + '.';
}

/** Plays one cue. Voice mode talks over ducked music; quiet mode uses beeps + vibration. */
export function playCue(cue: Cue, mode: CueMode, current: Segment) {
  if (__DEV__) console.log(`[cue] ${cue.type}${cue.type === 'count' ? ` ${cue.n}` : ''} (${mode})`);
  if (mode === 'voice') {
    switch (cue.type) {
      case 'start':
        Native.beep(true);
        say(`Let's ride. ${describeSegment(cue.segment)}`);
        break;
      case 'announce':
        say(`Next up: ${describeSegment(cue.next, current)}`);
        break;
      case 'count':
        if (!speaking) Native.beep(false);
        break;
      case 'change':
        Native.beep(true);
        buzz([350]);
        break;
      case 'finish':
        Native.beep(true);
        buzz([300, 150, 300]);
        say('Session complete. Great ride!');
        break;
    }
    return;
  }

  switch (cue.type) {
    case 'start':
      Native.beep(true);
      buzz([400]);
      break;
    case 'announce':
      buzz([60, 120, 60]);
      break;
    case 'count':
      Native.beep(false);
      buzz([120]);
      break;
    case 'change':
      Native.beep(true);
      buzz([500]);
      break;
    case 'finish':
      Native.beep(true);
      buzz([300, 150, 300, 150, 600]);
      break;
  }
}

export function stopCues() {
  Speech.stop();
  speaking = false;
  Native.unduck();
}
