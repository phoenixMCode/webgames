/** Shared single-round submission policy used by every daily game. */
export type AttemptOutcome = 'ignore' | 'retry' | 'accept' | 'timeout';

export function attemptOutcome(input: {
  running: boolean;
  locked: boolean;
  valid: boolean;
  expired: boolean;
}): AttemptOutcome {
  if (!input.running || input.locked) return 'ignore';
  if (input.valid) return 'accept';
  return input.expired ? 'timeout' : 'retry';
}
