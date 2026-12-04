import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Free on-device speech-to-text via `expo-speech-recognition`.
 *
 * Expo Go doesn't bundle this native module, and importing it there throws
 * at module load. So it's required lazily inside try/catch, and the hook
 * reports `status: 'unavailable'` instead of crashing; the Voice screen then
 * shows its "type instead" fallback.
 */
type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

let speech: SpeechModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  speech = (require('expo-speech-recognition') as typeof import('expo-speech-recognition'))
    .ExpoSpeechRecognitionModule;
} catch {
  speech = null;
}

export const isVoiceSupported = speech !== null;

export type VoiceStatus = 'idle' | 'listening' | 'unavailable' | 'denied' | 'error';

/** Stop listening once the speaker has been quiet this long (after saying something). */
const SILENCE_MS = 1500;

interface Options {
  /** Called with interim and final transcripts. */
  onTranscript: (text: string, isFinal: boolean) => void;
  /** Called after recognition ends (silence, Stop, or an error). */
  onEnd?: () => void;
  /** Mic level, 0..1, about every 100 ms while listening. Not a React state: drive animations from it. */
  onVolume?: (level: number) => void;
  lang?: string;
}

export function useVoiceInput({ onTranscript, onEnd, onVolume, lang = 'en-US' }: Options) {
  const [status, setStatus] = useState<VoiceStatus>(isVoiceSupported ? 'idle' : 'unavailable');
  const cbs = useRef({ onTranscript, onEnd, onVolume });
  useEffect(() => {
    cbs.current = { onTranscript, onEnd, onVolume };
  }, [onTranscript, onEnd, onVolume]);

  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearSilence = () => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    silenceTimer.current = null;
  };

  // start() awaits the permission dialog; the screen may be closed by the time it returns.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!speech) return;
    const subs = [
      speech.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (text) cbs.current.onTranscript(text, e.isFinal);
        clearSilence();
        silenceTimer.current = setTimeout(() => speech?.stop(), SILENCE_MS);
      }),
      speech.addListener('start', () => setStatus('listening')),
      speech.addListener('end', () => {
        clearSilence();
        setStatus((s) => (s === 'listening' ? 'idle' : s));
        cbs.current.onEnd?.();
      }),
      speech.addListener('volumechange', (e) => {
        cbs.current.onVolume?.(Math.max(0, Math.min(1, (e.value + 2) / 12)));
      }),
      speech.addListener('error', (e) => {
        clearSilence();
        if (e.error === 'not-allowed') setStatus('denied');
        else if (e.error === 'aborted' || e.error === 'no-speech' || e.error === 'speech-timeout') setStatus('idle');
        else setStatus('error');
      }),
    ];
    return () => {
      clearSilence();
      subs.forEach((s) => s.remove());
      speech?.abort();
    };
  }, []);

  const start = useCallback(async () => {
    if (!speech) {
      setStatus('unavailable');
      return;
    }
    try {
      const perm = await speech.requestPermissionsAsync();
      if (!mounted.current) return;
      if (!perm.granted) {
        setStatus('denied');
        return;
      }
      if (!speech.isRecognitionAvailable()) {
        setStatus('unavailable');
        return;
      }
      speech.start({
        lang,
        interimResults: true,
        // Continuous + our own silence timer = "auto-stop after 1.5 s of quiet".
        continuous: true,
        // Stay offline when the device has an on-device model.
        requiresOnDeviceRecognition: speech.supportsOnDeviceRecognition(),
        addsPunctuation: false,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
      });
    } catch {
      setStatus('error');
    }
  }, [lang]);

  const stop = useCallback(() => {
    clearSilence();
    speech?.stop();
  }, []);

  /** 'granted' | 'ask' (never asked: show the friendly pre-prompt) | 'denied' | 'unavailable'. */
  const checkPermission = useCallback(async (): Promise<'granted' | 'ask' | 'denied' | 'unavailable'> => {
    if (!speech) return 'unavailable';
    try {
      const p = await speech.getPermissionsAsync();
      if (p.granted) return 'granted';
      return p.canAskAgain ? 'ask' : 'denied';
    } catch {
      return 'unavailable';
    }
  }, []);

  const abort = useCallback(() => {
    clearSilence();
    speech?.abort();
    setStatus((s) => (s === 'listening' ? 'idle' : s));
  }, []);

  return { available: isVoiceSupported, status, listening: status === 'listening', start, stop, abort, checkPermission };
}
