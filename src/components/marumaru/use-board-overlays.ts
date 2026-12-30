// What is shown over the board for a moment: a bubble bursting, a multiplication spreading out, a
// division being shown, and a division that does not come out even.
import { useCallback, useEffect, useRef, useState } from 'react';

import { BUBBLE_BURST_ANIMATION_MS, DIVISION_FAILED_ANIMATION_MS, DIVISION_SPLIT_ANIMATION_MS } from '@/components/marumaru/constants';
import { getEntityRadius, getMultiplierClusterRadius } from '@/components/marumaru/field-layout';
import type {
  BubbleBurstAnimation,
  DivisionFailedAnimation,
  DivisionSplitAnimation,
  MultiplicationExpansionAnimation,
  PendingBubble,
} from '@/components/marumaru/types';
import type { BeadSign } from '@/game/types';

/**
 * Keeps those pictures and takes each away when its time is up. They move by themselves (see
 * effects.tsx); here it is only said which of them there are.
 *
 * Each also has a ref that follows it a draw later. The refs are what the board is asked about
 * between two draws: whether something is still being shown that a × or ÷ has to wait for.
 */
export function useBoardOverlays() {
  const [divisionSplitAnimation, setDivisionSplitAnimation] = useState<DivisionSplitAnimation | undefined>(undefined);
  const [divisionFailedAnimation, setDivisionFailedAnimation] = useState<DivisionFailedAnimation | undefined>(undefined);
  const [multiplicationExpansionAnimation, setMultiplicationExpansionAnimation] = useState<MultiplicationExpansionAnimation | undefined>(undefined);
  const [bubbleBurstAnimations, setBubbleBurstAnimations] = useState<BubbleBurstAnimation[]>([]);
  const divisionSplitAnimationRef = useRef<DivisionSplitAnimation | undefined>(undefined);
  const divisionFailedAnimationRef = useRef<DivisionFailedAnimation | undefined>(undefined);
  const multiplicationExpansionAnimationRef = useRef<MultiplicationExpansionAnimation | undefined>(undefined);

  useEffect(() => {
    divisionSplitAnimationRef.current = divisionSplitAnimation;
  }, [divisionSplitAnimation]);

  useEffect(() => {
    divisionFailedAnimationRef.current = divisionFailedAnimation;
  }, [divisionFailedAnimation]);

  useEffect(() => {
    multiplicationExpansionAnimationRef.current = multiplicationExpansionAnimation;
  }, [multiplicationExpansionAnimation]);

  useEffect(() => {
    if (!divisionFailedAnimation) {
      return undefined;
    }

    const remaining = divisionFailedAnimation.startedAt + DIVISION_FAILED_ANIMATION_MS - Date.now();
    const timeout = setTimeout(() => setDivisionFailedAnimation(undefined), Math.max(0, remaining));
    return () => clearTimeout(timeout);
  }, [divisionFailedAnimation]);

  useEffect(() => {
    if (!divisionSplitAnimation) {
      return undefined;
    }

    const remaining = divisionSplitAnimation.startedAt + DIVISION_SPLIT_ANIMATION_MS - Date.now();
    const timeout = setTimeout(() => setDivisionSplitAnimation((current) => (current === divisionSplitAnimation ? undefined : current)), Math.max(0, remaining));
    return () => clearTimeout(timeout);
  }, [divisionSplitAnimation]);

  useEffect(() => {
    if (bubbleBurstAnimations.length === 0) {
      return undefined;
    }

    const firstOver = Math.min(...bubbleBurstAnimations.map((animation) => animation.startedAt)) + BUBBLE_BURST_ANIMATION_MS;
    const timeout = setTimeout(() => {
      // A timer may ring a moment early. The burst it rang for goes all the same.
      const now = Math.max(Date.now(), firstOver);
      setBubbleBurstAnimations((current) => current.filter((animation) => now - animation.startedAt < BUBBLE_BURST_ANIMATION_MS));
    }, Math.max(0, firstOver - Date.now()));
    return () => clearTimeout(timeout);
  }, [bubbleBurstAnimations]);

  /** Shows a waiting bubble bursting where it is. A single one just goes in: there is nothing to burst. */
  const triggerBubbleBurst = useCallback((bubble: PendingBubble, isOperatorBubble: boolean, sign: BeadSign) => {
    if (!isOperatorBubble && bubble.count <= 1) {
      return;
    }

    const radius = isOperatorBubble ? getMultiplierClusterRadius(bubble.count) : getEntityRadius(1, bubble.count);
    const startedAt = Date.now();
    setBubbleBurstAnimations((current) => [
      ...current.slice(-5),
      {
        id: `bubble-burst-${bubble.id}-${startedAt}`,
        x: bubble.x,
        y: bubble.y,
        radius,
        count: bubble.count,
        sign,
        startedAt,
      },
    ]);
  }, []);

  /** Takes all of them away at once: the board starts over. */
  const clearOverlays = useCallback(() => {
    setDivisionSplitAnimation(undefined);
    setDivisionFailedAnimation(undefined);
    setMultiplicationExpansionAnimation(undefined);
    setBubbleBurstAnimations([]);
  }, []);

  return {
    divisionSplitAnimation,
    divisionFailedAnimation,
    multiplicationExpansionAnimation,
    bubbleBurstAnimations,
    divisionSplitAnimationRef,
    divisionFailedAnimationRef,
    multiplicationExpansionAnimationRef,
    setDivisionSplitAnimation,
    setDivisionFailedAnimation,
    setMultiplicationExpansionAnimation,
    triggerBubbleBurst,
    clearOverlays,
  };
}
