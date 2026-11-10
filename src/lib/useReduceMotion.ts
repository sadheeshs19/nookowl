import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Remembered for the whole app, so screens opened later know the answer straight away.
let known = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    known = v;
  })
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
  known = v;
});

/**
 * True when the phone's "Reduce Motion" setting is on.
 * Decorative, looping animations (twinkling stars, a bobbing owl, pulsing placeholders)
 * should stay still then, so the app is calm to use for a long time.
 */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(known);
  useEffect(() => {
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    return () => sub.remove();
  }, []);
  return reduce;
}
