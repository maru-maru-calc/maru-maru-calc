// How a stage has ended, if it has.
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Whether the stage is cleared or lost, and since when it is lost. Whoever is told of cleared
 * stages (`onStageClear`) hears of each one once.
 */
export function useStageOutcome(stageId: string, onStageClear?: (stageId: string) => void) {
  const [isClear, setIsClear] = useState(false);
  const [clearedStageId, setClearedStageId] = useState<string | undefined>(undefined);
  const [isFailed, setIsFailed] = useState(false);
  const [failedAt, setFailedAt] = useState<number | undefined>(undefined);
  const reportedClearStageIdRef = useRef<string | undefined>(undefined);

  const completeCurrentStage = useCallback(() => {
    setClearedStageId(stageId);
    setIsClear(true);
    setIsFailed(false);
    setFailedAt(undefined);
  }, [stageId]);

  const failStage = useCallback(() => {
    setIsFailed(true);
    setFailedAt(Date.now());
  }, []);

  /** Neither cleared nor lost: the stage is being played. */
  const resetOutcome = useCallback(() => {
    setIsClear(false);
    setClearedStageId(undefined);
    setIsFailed(false);
    setFailedAt(undefined);
  }, []);

  useEffect(() => {
    reportedClearStageIdRef.current = undefined;
  }, [stageId]);

  useEffect(() => {
    if (!isClear || clearedStageId === undefined || reportedClearStageIdRef.current === clearedStageId) {
      return;
    }

    reportedClearStageIdRef.current = clearedStageId;
    onStageClear?.(clearedStageId);
  }, [clearedStageId, isClear, onStageClear]);

  return { isClear, isFailed, failedAt, completeCurrentStage, failStage, resetOutcome };
}
