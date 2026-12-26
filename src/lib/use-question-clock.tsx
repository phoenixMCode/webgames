import { useEffect, useRef, useState } from 'react';

export function questionDeadlineAfter(seconds = 60): number { return Date.now() + seconds * 1000; }

/** Counts down to a persisted wall-clock deadline; tab suspension cannot pause it. */
export function useQuestionClock(deadlineAt: number | undefined, locked: boolean, onExpire: () => void): number | undefined {
  const [now, setNow] = useState(() => Date.now());
  const expireRef = useRef(onExpire);
  const firedDeadline = useRef<number | undefined>(undefined);

  useEffect(() => { expireRef.current = onExpire; }, [onExpire]);

  useEffect(() => {
    if (!deadlineAt || locked) return;
    const tick = () => {
      const current = Date.now();
      setNow(Math.floor(current / 1000) * 1000);
      if (current >= deadlineAt && firedDeadline.current !== deadlineAt) {
        firedDeadline.current = deadlineAt;
        expireRef.current();
      }
    };
    tick();
    const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [deadlineAt, locked]);

  return deadlineAt ? Math.min(60, Math.max(0, Math.ceil((deadlineAt - now) / 1000))) : undefined;
}

export function Countdown({ seconds }: { seconds: number }) {
  const urgent = seconds <= 10;
  return <span className={`question-countdown ${urgent ? 'urgent' : ''}`} role="timer" aria-label={`${seconds} ${seconds === 1 ? 'second' : 'seconds'} remaining`} aria-live="off">
    <span aria-hidden="true">{seconds}</span><span className="countdown-unit">s</span>
  </span>;
}
