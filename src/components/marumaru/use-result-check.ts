// Judging the board once every bubble has gone in.
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

import { RESULT_READY_DELAY_MS } from '@/components/marumaru/constants';
import { hasPendingSamePlaceCancellation, isStageReadyForResult } from '@/components/marumaru/field-physics';
import type { PendingBubble } from '@/components/marumaru/types';
import { getTotalValue, hasMergeableCount } from '@/game/merge';
import type { BeadSnapshot } from '@/game/types';

/**
 * When no bubble waits any more and the maru have come to rest, what lies on the board is the
 * result: the stage is cleared if it is the goal, and lost if it is not and nothing on the board
 * can still change it.
 */
export function useResultCheck({
  isClear,
  isFailed,
  pendingBubbles,
  beads,
  isBoardAnimating,
  isReadingAnswerFromMaru,
  isReplayRunning,
  target,
  readySinceRef,
  completeCurrentStage,
  failStage,
}: {
  isClear: boolean;
  isFailed: boolean;
  pendingBubbles: PendingBubble[];
  /** Which maru there are. */
  beads: BeadSnapshot[];
  /** Whether maru are merging or cancelling, or something is being shown over the board. */
  isBoardAnimating: boolean;
  /** The practice shows the answer as maru for the child to read: a help, not a result. */
  isReadingAnswerFromMaru: boolean;
  /** The practice is acting the calculation out: a wrong amount on the way is not a wrong result. */
  isReplayRunning: boolean;
  target: number;
  /** Since when the board has been ready to be judged. Cleared by whoever starts the board over. */
  readySinceRef: RefObject<number | undefined>;
  completeCurrentStage: () => void;
  failStage: () => void;
}) {
  const [resultCheckRetry, setResultCheckRetry] = useState(0);

  useEffect(() => {
    if (isClear || !isStageReadyForResult(pendingBubbles) || isBoardAnimating) {
      readySinceRef.current = undefined;
      return;
    }

    // The board has to stay ready for a moment before the result counts. Nothing redraws this
    // screen while the board rests, so the wait is a timer that runs this check again.
    const checkAgainIn = (ms: number) => {
      const timeout = setTimeout(() => setResultCheckRetry((count) => count + 1), ms);
      return () => clearTimeout(timeout);
    };
    const now = Date.now();
    readySinceRef.current ??= now;
    const waited = now - readySinceRef.current;
    if (waited < RESULT_READY_DELAY_MS) {
      return checkAgainIn(RESULT_READY_DELAY_MS - waited);
    }

    if (hasPendingSamePlaceCancellation(beads)) {
      readySinceRef.current = now;
      return checkAgainIn(RESULT_READY_DELAY_MS);
    }

    // The maru shown after two wrong answers are a help, not a result: the question is finished
    // by the child's own answer.
    if (isReadingAnswerFromMaru) {
      return;
    }

    const currentTotal = getTotalValue(beads);
    if (currentTotal === target) {
      completeCurrentStage();
      return;
    }

    if (isReplayRunning) {
      return;
    }

    if (!isFailed && !hasMergeableCount(beads)) {
      failStage();
    }

    return undefined;
  }, [beads, completeCurrentStage, failStage, isBoardAnimating, isClear, isFailed, isReadingAnswerFromMaru, isReplayRunning, pendingBubbles, readySinceRef, resultCheckRetry, target]);
}
