import { useEffect, useRef, useState } from 'react';
import type { DailyFlow } from './daily-flow';
import type { RarityTier } from './rarity';
import type { UiSound } from './ui-sounds';

export function StartCountdown({ seconds }: { seconds: number }) {
  return <div className="launch-countdown" role="timer" aria-label={seconds ? `Prompt begins in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}` : 'Prompt starting'} aria-live="polite"><span>{seconds || 'GO'}</span><small>{seconds ? 'GET READY' : 'PROMPT STARTING'}</small></div>;
}

export function useFeedbackWindow(flow: DailyFlow): { visible: boolean; secondsUntilAdvance: number; secondsUntilPrompt: number } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (flow.phase !== 'feedback' && flow.phase !== 'countdown') return;
    const interval = window.setInterval(() => setNow(Date.now()), 50);
    return () => window.clearInterval(interval);
  }, [flow]);

  return {
    visible: flow.phase !== 'feedback' || !flow.revealAt || now >= flow.revealAt,
    secondsUntilAdvance: flow.phase === 'feedback' && flow.transitionUntil ? Math.max(0, Math.ceil((flow.transitionUntil - now) / 1000)) : 0,
    secondsUntilPrompt: flow.phase === 'countdown' && flow.countdownUntil ? Math.max(0, Math.ceil((flow.countdownUntil - now) / 1000)) : 0,
  };
}

export function useAnimatedScore(target: number, initialValue = target): number {
  const [displayed, setDisplayed] = useState(initialValue);
  const current = useRef(initialValue);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reducedMotion || typeof window.requestAnimationFrame !== 'function') {
      const timer = window.setTimeout(() => { current.current = target; setDisplayed(target); }, 0);
      return () => window.clearTimeout(timer);
    }

    const startedAt = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 520);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round((from + (target - from) * eased) * 100) / 100;
      setDisplayed(next);
      if (progress < 1) frame = window.requestAnimationFrame(animate);
      else current.current = target;
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  return displayed;
}

export function tierRevealSound(tier: RarityTier): UiSound {
  return `tier-${tier}` as UiSound;
}

export function cueTierReveal(onSound: (sound: UiSound) => void, tier: RarityTier | undefined): void {
  if (tier) window.setTimeout(() => onSound(tierRevealSound(tier)), 350);
}
