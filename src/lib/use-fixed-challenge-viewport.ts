import { useLayoutEffect } from 'react';

/** Lock document movement while a timed prompt is active and size the canvas to Safari's visible viewport. */
export function useFixedChallengeViewport(active: boolean) {
  useLayoutEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const root = document.documentElement;
    const body = document.body;
    const shell = document.querySelector<HTMLElement>('.app-shell');
    if (!shell) return;

    const scrollY = window.scrollY;
    const previousRoot = { overflow: root.style.overflow, overscroll: root.style.overscrollBehavior };
    const previousBody = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscroll: body.style.overscrollBehavior,
    };
    const hadClass = shell.classList.contains('challenge-active');
    const previousHeight = shell.style.getPropertyValue('--challenge-vv-height');
    const previousTop = shell.style.getPropertyValue('--challenge-vv-top');
    root.style.overflow = 'hidden';
    root.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `${-scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    shell.classList.add('challenge-active');

    const viewport = window.visualViewport;
    const syncViewport = () => {
      const visibleHeight = viewport?.height ?? window.innerHeight;
      const focused = document.activeElement;
      const editing = focused instanceof HTMLElement && shell.contains(focused) && focused.matches('input, textarea, [contenteditable=true]');
      shell.classList.toggle('keyboard-compact', visibleHeight < 650 && (window.innerHeight - visibleHeight > 100 || (editing && visibleHeight < 500)));
      shell.style.setProperty('--challenge-vv-height', `${viewport?.height ?? window.innerHeight}px`);
      shell.style.setProperty('--challenge-vv-top', `${viewport?.offsetTop ?? 0}px`);
    };
    syncViewport();
    viewport?.addEventListener('resize', syncViewport);
    viewport?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    document.addEventListener('focusin', syncViewport);
    document.addEventListener('focusout', syncViewport);

    return () => {
      viewport?.removeEventListener('resize', syncViewport);
      viewport?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      document.removeEventListener('focusin', syncViewport);
      document.removeEventListener('focusout', syncViewport);
      shell.classList.remove('keyboard-compact');
      root.style.overflow = previousRoot.overflow;
      root.style.overscrollBehavior = previousRoot.overscroll;
      Object.assign(body.style, previousBody);
      if (!hadClass) shell.classList.remove('challenge-active');
      if (previousHeight) shell.style.setProperty('--challenge-vv-height', previousHeight);
      else shell.style.removeProperty('--challenge-vv-height');
      if (previousTop) shell.style.setProperty('--challenge-vv-top', previousTop);
      else shell.style.removeProperty('--challenge-vv-top');
      if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
    };
  }, [active]);
}
