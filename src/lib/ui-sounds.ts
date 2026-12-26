import { useCallback, useRef, useState } from 'react';

export type UiSound = 'select' | 'link' | 'correct' | 'incorrect' | 'complete' | 'tier-common' | 'tier-uncommon' | 'tier-rare' | 'tier-deep-cut' | 'tier-special';
const STORAGE_KEY = 'daily-puzzle-hub.sound.v1';

export function readSoundPreference(): boolean {
  try { return localStorage.getItem(STORAGE_KEY) !== 'off'; } catch { return true; }
}

export function useUiSounds() {
  const [enabled, setEnabled] = useState(readSoundPreference);
  const enabledRef = useRef(enabled);
  const context = useRef<AudioContext | null>(null);
  const lastPlayedAt = useRef(0);

  const toggle = useCallback(() => {
    setEnabled((current) => {
      const next = !current;
      enabledRef.current = next;
      try { localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off'); } catch { /* audio still works for this session */ }
      return next;
    });
  }, []);

  const play = useCallback((sound: UiSound) => {
    if (!enabledRef.current || typeof window === 'undefined') return;
    const now = performance.now();
    if (now - lastPlayedAt.current < 40) return;
    lastPlayedAt.current = now;

    try {
      const AudioContextType = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextType) return;
      const audio = context.current ?? new AudioContextType();
      context.current = audio;
      if (audio.state === 'suspended') void audio.resume().catch(() => undefined);

      const recipe: Record<UiSound, { duration: number; filter: BiquadFilterType; frequency: number; volume: number }> = {
        select: { duration: 0.035, filter: 'highpass', frequency: 1500, volume: 0.035 },
        link: { duration: 0.075, filter: 'bandpass', frequency: 760, volume: 0.045 },
        correct: { duration: 0.105, filter: 'highpass', frequency: 1150, volume: 0.055 },
        incorrect: { duration: 0.09, filter: 'lowpass', frequency: 310, volume: 0.045 },
        complete: { duration: 0.16, filter: 'highpass', frequency: 2050, volume: 0.05 },
        'tier-common': { duration: 0.045, filter: 'highpass', frequency: 680, volume: 0.025 },
        'tier-uncommon': { duration: 0.055, filter: 'highpass', frequency: 910, volume: 0.028 },
        'tier-rare': { duration: 0.065, filter: 'bandpass', frequency: 1220, volume: 0.032 },
        'tier-deep-cut': { duration: 0.075, filter: 'bandpass', frequency: 1570, volume: 0.036 },
        'tier-special': { duration: 0.105, filter: 'highpass', frequency: 1940, volume: 0.04 },
      };
      const { duration, filter, frequency, volume } = recipe[sound];
      const length = Math.max(1, Math.floor(audio.sampleRate * duration));
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) samples[index] = Math.random() * 2 - 1;

      const source = audio.createBufferSource();
      const shaping = audio.createBiquadFilter();
      const envelope = audio.createGain();
      source.buffer = buffer;
      shaping.type = filter;
      shaping.frequency.value = frequency;
      shaping.Q.value = 0.8;
      envelope.gain.setValueAtTime(0.0001, audio.currentTime);
      envelope.gain.linearRampToValueAtTime(volume, audio.currentTime + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
      source.connect(shaping);
      shaping.connect(envelope);
      envelope.connect(audio.destination);
      source.start();
      source.stop(audio.currentTime + duration + 0.01);
    } catch { /* audio can be unavailable or blocked; gameplay continues silently */ }
  }, []);

  return { enabled, toggle, play };
}
