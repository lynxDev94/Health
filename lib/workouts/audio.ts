// Browser-only sound and speech for timers. No audio files: tones are synthesised.

type Tone = {
  frequency: number;
  seconds: number;
  delay?: number;
  volume?: number;
};

export type Sounds = {
  /** Call from a tap (Start): browsers only allow audio after a user gesture. */
  unlock: () => void;
  bell: () => void;
  warning: () => void;
  chime: () => void;
  restEnd: () => void;
  /** Says the text, after `delayMs` if given (e.g. to clear a bell); replaces anything pending. */
  speak: (text: string, delayMs?: number) => void;
  /** Stops speech now and drops any delayed speech. */
  stop: () => void;
};

export function createSounds(): Sounds {
  let context: AudioContext | null = null;
  let pending: number | undefined;

  function stopSpeech() {
    window.clearTimeout(pending);
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    // WebKit can drop an utterance queued right after cancel(): only cancel when needed.
    if (synth.speaking || synth.pending) synth.cancel();
  }

  function play(tones: Tone[]) {
    if (!context) return;
    const start = context.currentTime;
    for (const tone of tones) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + (tone.delay ?? 0);
      oscillator.type = "sine";
      oscillator.frequency.value = tone.frequency;
      gain.gain.setValueAtTime(tone.volume ?? 0.4, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + tone.seconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + tone.seconds);
    }
  }

  return {
    unlock() {
      context ??= new AudioContext();
      void context.resume();
      if ("speechSynthesis" in window) {
        // iOS only speaks after an utterance started from a tap.
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
      }
    },
    bell() {
      play([
        { frequency: 880, seconds: 1.2 },
        { frequency: 1320, seconds: 0.9, volume: 0.2 },
        { frequency: 880, seconds: 1.2, delay: 0.35 },
        { frequency: 1320, seconds: 0.9, delay: 0.35, volume: 0.2 },
      ]);
    },
    warning() {
      play([
        { frequency: 660, seconds: 0.15 },
        { frequency: 660, seconds: 0.15, delay: 0.25 },
      ]);
    },
    chime() {
      play([{ frequency: 1046, seconds: 0.35, volume: 0.25 }]);
    },
    restEnd() {
      play([
        { frequency: 784, seconds: 0.2 },
        { frequency: 1046, seconds: 0.4, delay: 0.2 },
      ]);
      navigator.vibrate?.([200, 100, 200]);
    },
    speak(text, delayMs = 0) {
      if (!("speechSynthesis" in window)) return;
      stopSpeech();
      const say = () => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.1;
        window.speechSynthesis.speak(utterance);
      };
      if (delayMs > 0) pending = window.setTimeout(say, delayMs);
      else say();
    },
    stop: stopSpeech,
  };
}
