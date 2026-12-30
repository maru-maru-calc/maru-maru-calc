// How long the player has left the waiting bubbles alone.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';

import { IDLE_HINT_DELAY_MS, IDLE_HINT_PULSE_MS } from '@/components/marumaru/constants';

/** Keeps the time of the player's last touch, and the count of the hint's pulses (see `useIdleHintPulses`). */
export function useIdleHint() {
  const lastBubbleInteractionAtRef = useRef(Date.now());
  // -1 while the player is active; once they have been idle for a while it counts the hint's pulses.
  const [idleHintStep, setIdleHintStep] = useState(-1);

  /** The player has just done something: the wait starts again. */
  const markBubbleInteraction = useCallback(() => {
    const now = Date.now();
    lastBubbleInteractionAtRef.current = now;
    setIdleHintStep(-1);
  }, []);

  return { idleHintStep, setIdleHintStep, lastBubbleInteractionAtRef, markBubbleInteraction };
}

/**
 * While `isWatching`, counts the pulses of the hint that is shown once the bubbles have been left
 * alone for a while.
 */
export function useIdleHintPulses(isWatching: boolean, lastBubbleInteractionAtRef: RefObject<number>, setIdleHintStep: Dispatch<SetStateAction<number>>) {
  useEffect(() => {
    if (!isWatching) {
      return undefined;
    }

    // The screen is drawn again only when the hint changes (it starts, or pulses), not on every look at the clock.
    const interval = setInterval(() => {
      const idleFor = Date.now() - lastBubbleInteractionAtRef.current;
      setIdleHintStep(idleFor >= IDLE_HINT_DELAY_MS ? Math.floor((idleFor - IDLE_HINT_DELAY_MS) / IDLE_HINT_PULSE_MS) : -1);
    }, 260);
    return () => clearInterval(interval);
  }, [isWatching, lastBubbleInteractionAtRef, setIdleHintStep]);
}
