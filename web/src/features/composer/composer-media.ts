import { useSyncExternalStore } from 'react';

const mediaQuery = '(max-width: 899px)';

function subscribeMobile(listener: () => void) {
  const query = window.matchMedia(mediaQuery);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

function isMobile() {
  return typeof window !== 'undefined' && window.matchMedia(mediaQuery).matches;
}

export function useComposerMediaTier() {
  return useSyncExternalStore(subscribeMobile, isMobile, () => false)
    ? 'mobile'
    : 'desktop';
}

const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeMotion(listener: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}
function reducedMotion() {
  return (
    typeof window !== 'undefined' && window.matchMedia(motionQuery).matches
  );
}

export function useComposerReducedMotion() {
  return useSyncExternalStore(subscribeMotion, reducedMotion, () => false);
}
