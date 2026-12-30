// Bubbles of maru that lie in the bowl open by themselves when the player leaves them alone.
import { useEffect } from 'react';
import type { RefObject } from 'react';

import { FIELD_BUBBLE_AUTO_BURST_IDLE_MS, FIELD_BUBBLE_AUTO_BURST_STEP_MS, IDLE_CHECK_MS } from '@/components/marumaru/constants';
import { findAutoBurstFieldBubble } from '@/components/marumaru/field-physics';
import type { FieldSimulation } from '@/components/marumaru/field-simulation';

/**
 * While the board is quiet and the player has not touched anything for a while, opens the
 * bubbles that lie on the field, one after the other.
 */
export function useFieldBubbleAutoBurst({
  isBoardQuiet,
  fieldRef,
  fieldWidth,
  fieldHeight,
  lastBubbleInteractionAtRef,
  lastAutoBurstAtRef,
  playBubblePopSfx,
  unwrapBeadGroup,
}: {
  /** Nothing is merging, cancelling, being shown or being dragged, and the stage has not ended. */
  isBoardQuiet: boolean;
  fieldRef: RefObject<FieldSimulation | null>;
  fieldWidth: number;
  fieldHeight: number;
  /** When the player last did something. */
  lastBubbleInteractionAtRef: RefObject<number>;
  /** When a bubble was last opened here. Set back by whoever starts the board over. */
  lastAutoBurstAtRef: RefObject<number>;
  playBubblePopSfx: () => void;
  unwrapBeadGroup: (beadId: string) => boolean;
}) {
  useEffect(() => {
    if (!isBoardQuiet) {
      return undefined;
    }

    // Looks at the clock on a timer of its own, so waiting for the player costs no redraw.
    const burstWhenIdle = () => {
      const now = Date.now();
      if (now - lastBubbleInteractionAtRef.current < FIELD_BUBBLE_AUTO_BURST_IDLE_MS) {
        return;
      }

      if (now - lastAutoBurstAtRef.current < FIELD_BUBBLE_AUTO_BURST_STEP_MS) {
        return;
      }

      const fieldBubble = findAutoBurstFieldBubble(fieldRef.current?.getEntities() ?? [], fieldWidth, fieldHeight);
      if (!fieldBubble) {
        return;
      }

      lastAutoBurstAtRef.current = now;
      playBubblePopSfx();
      unwrapBeadGroup(fieldBubble.id);
    };

    const interval = setInterval(burstWhenIdle, IDLE_CHECK_MS);
    return () => clearInterval(interval);
  }, [fieldHeight, fieldRef, fieldWidth, isBoardQuiet, lastAutoBurstAtRef, lastBubbleInteractionAtRef, playBubblePopSfx, unwrapBeadGroup]);
}
