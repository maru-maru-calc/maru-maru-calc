// The answer to a practice question: what the child types, and what the board does about it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { LOOK_AT_MARU_MS, WRONG_ANSWERS_BEFORE_MARU } from '@/components/marumaru/constants';
import {
  getLongFormProblem,
  getLongFormStep,
  getLongFormStepAutomation,
  getLongFormStepPendingBubbles,
  isLongFormPlaceValuePractice,
} from '@/components/marumaru/long-form-rows';
import { delay } from '@/components/marumaru/operators';
import type { DentakuAutomationPractice, DentakuPractice, OperatorButtonSymbol, PendingBubble } from '@/components/marumaru/types';
import { matchesLongFormStepAnswer } from '@/game/long-form';

/**
 * In the practice of the learning app the child does not pop the bubbles. The child types the
 * answer, and the board then acts the calculation out: the bubbles go in one after the other, as
 * if they were tapped. After two wrong answers the maru are shown first, for the child to read
 * the answer from.
 *
 * This keeps what was typed and where the question stands, and plays the calculation on the
 * board through the few things it is given to do there. Without a practice it does nothing.
 *
 * The functions here are made again with every draw, and what was started keeps what it was made
 * with: a calculation that is being acted out goes on with the board's moves as they were when
 * the answer was given.
 */
export function usePracticeAnswer({
  dentakuPractice,
  isClear,
  isFailed,
  fieldWidth,
  pendingBubblesRef,
  setOutBubbles,
  addZeroToLine,
  showFinishedBoard,
  selectOperator,
  burstBubble,
  isBoardBusy,
  completeCurrentStage,
  markBubbleInteraction,
  playUiActionSfx,
  playFailSfx,
  fadeOutResultSfx,
}: {
  dentakuPractice: DentakuPractice | undefined;
  isClear: boolean;
  isFailed: boolean;
  fieldWidth: number;
  /** The bubbles that wait, as they are right now. */
  pendingBubblesRef: RefObject<PendingBubble[]>;
  /** Puts these bubbles out to wait in place of those there are. */
  setOutBubbles: (bubbles: PendingBubble[]) => void;
  /** A zero has no bubble: it goes onto the line, and nothing onto the board. */
  addZeroToLine: () => void;
  /** Shows the board as it stands when the calculation is done: this much as maru, and this line. */
  showFinishedBoard: (amount: number, tokens: string[]) => void;
  selectOperator: (operator: OperatorButtonSymbol) => void;
  burstBubble: (bubble: PendingBubble) => void;
  /** Whether the maru are still merging, cancelling or being shown something. */
  isBoardBusy: () => boolean;
  completeCurrentStage: () => void;
  markBubbleInteraction: () => void;
  playUiActionSfx: () => void;
  playFailSfx: () => void;
  fadeOutResultSfx: () => void;
}) {
  const [kukuInput, setKukuInput] = useState('');
  // 'showing': after two wrong answers the maru act the calculation out, and then stay in full
  // view for the child to read. The answer pad lies over the bowl, so it stays away until the
  // child taps (or a while has passed).
  const [kukuInputState, setKukuInputState] = useState<'input' | 'wrong' | 'running' | 'showing'>('input');
  const wrongAnswersRef = useRef(0);
  // The maru of the answer are on the board for the child to read; the number itself is not shown.
  const [isAnswerShownAsMaru, setIsAnswerShownAsMaru] = useState(false);
  const isReadingAnswerFromMaru = kukuInputState === 'showing' || (isAnswerShownAsMaru && kukuInputState !== 'running');
  const [longFormStepIndex, setLongFormStepIndex] = useState(0);
  const [longFormQuestionChangedAt, setLongFormQuestionChangedAt] = useState(() => Date.now());
  // The maru have come to rest and nothing covers them: the child is looking.
  const isLookingAtMaru = kukuInputState === 'showing' && isAnswerShownAsMaru && !isClear && !isFailed;
  // Counts the calculations that were acted out. One that is no longer the latest stops at its next step.
  const dentakuAutomationRunRef = useRef(0);

  // Before the next question is seen, not after: it would show with the last answer for a moment.
  useLayoutEffect(() => {
    if (!dentakuPractice) {
      return;
    }

    dentakuAutomationRunRef.current += 1;
    wrongAnswersRef.current = 0;
    setIsAnswerShownAsMaru(false);
    setKukuInput('');
    setKukuInputState('input');
    setLongFormStepIndex(0);
    setLongFormQuestionChangedAt(Date.now());
  }, [dentakuPractice]);

  useEffect(() => {
    if (!dentakuPractice || !dentakuPractice.autoAdvance || !isClear) {
      return undefined;
    }

    const timeout = setTimeout(() => {
      fadeOutResultSfx();
      markBubbleInteraction();
      dentakuPractice.onNextQuestion();
    }, 1350);

    return () => clearTimeout(timeout);
  }, [fadeOutResultSfx, isClear, dentakuPractice, markBubbleInteraction]);

  const appendKukuDigit = (digit: string) => {
    if (!dentakuPractice || kukuInputState !== 'input' || isClear || isFailed) {
      return;
    }
    playUiActionSfx();
    const maxInputLength = getLongFormStep(dentakuPractice, longFormStepIndex)?.maxInputLength ?? 2;
    setKukuInput((current) => {
      if (current.length >= maxInputLength) {
        return current;
      }
      if (current === '0') {
        return current;
      }
      return `${current}${digit}`;
    });
  };

  const deleteKukuDigit = () => {
    if (!dentakuPractice || kukuInputState !== 'input' || isClear || isFailed) {
      return;
    }
    playUiActionSfx();
    setKukuInput((current) => current.slice(0, -1));
  };

  const waitForDentakuAutomationIdle = async (runId: number) => {
    let stableSince: number | undefined;
    const startedAt = Date.now();

    while (dentakuAutomationRunRef.current === runId && Date.now() - startedAt < 8000) {
      const isBusy = isBoardBusy();

      if (!isBusy) {
        stableSince ??= Date.now();
        if (Date.now() - stableSince >= 520) {
          return true;
        }
      } else {
        stableSince = undefined;
      }

      await delay(120);
    }

    return dentakuAutomationRunRef.current === runId;
  };

  const runDentakuAutomation = async (practice: DentakuAutomationPractice, runId: number, shouldWaitBetweenOperands = true) => {
    const remainingBubbles = [...pendingBubblesRef.current];

    for (let index = 0; index < practice.operands.length; index += 1) {
      if (dentakuAutomationRunRef.current !== runId) {
        return;
      }

      const operand = practice.operands[index];
      if (operand === 0 && index > 0) {
        continue;
      }

      if (index > 0) {
        if (shouldWaitBetweenOperands) {
          const isReady = await waitForDentakuAutomationIdle(runId);
          if (!isReady) {
            return;
          }
        }

        const operator = practice.operators[index - 1];
        selectOperator(operator);
        await delay(650);
        // The replay may have been skipped while this waited; its next bubble must not go in then.
        if (dentakuAutomationRunRef.current !== runId) {
          return;
        }
      }

      if (operand === 0) {
        addZeroToLine();
        await delay(220);
        continue;
      }

      const bubbleIndex = remainingBubbles.findIndex((bubble) => bubble.count === operand);
      const bubble = bubbleIndex >= 0 ? remainingBubbles.splice(bubbleIndex, 1)[0] : undefined;
      if (!bubble) {
        return;
      }

      burstBubble(bubble);
      await delay(350);
    }
  };

  const runLongFormStepAutomation = async (practice: DentakuPractice, stepIndex: number, runId: number, shouldWaitForFinalIdle = true) => {
    const automationPractice = getLongFormStepAutomation(practice, stepIndex);
    if (!automationPractice) {
      return false;
    }

    const stepBubbles = getLongFormStepPendingBubbles(practice, stepIndex, fieldWidth);
    if (stepBubbles) {
      setOutBubbles(stepBubbles);
      await delay(120);
    }

    await runDentakuAutomation(automationPractice, runId, shouldWaitForFinalIdle);
    const isIdle = shouldWaitForFinalIdle ? await waitForDentakuAutomationIdle(runId) : dentakuAutomationRunRef.current === runId;

    if (isIdle && stepIndex <= 0) {
      const nextStepBubbles = getLongFormStepPendingBubbles(practice, stepIndex + 1, fieldWidth);
      if (nextStepBubbles) {
        setOutBubbles(nextStepBubbles);
      }
    }

    return isIdle;
  };

  // A child who does not find the way back to the pad is not left without it.
  useEffect(() => {
    if (!isLookingAtMaru) {
      return undefined;
    }
    const timeout = setTimeout(() => setKukuInputState('input'), LOOK_AT_MARU_MS);
    return () => clearTimeout(timeout);
  }, [isLookingAtMaru]);

  const canSkipReplay = Boolean(dentakuPractice && !dentakuPractice.longFormMode && kukuInputState === 'running' && !isClear && !isFailed);

  // After a right answer the maru act the calculation out, which takes a while with several
  // numbers. A tap stops that and shows where it would have ended: the answer on the board.
  const skipReplay = () => {
    if (!dentakuPractice || !canSkipReplay) {
      return;
    }

    dentakuAutomationRunRef.current += 1;
    const tokens = [
      ...dentakuPractice.operands.flatMap((operand, index) => (index === 0 ? [String(operand)] : [dentakuPractice.operators[index - 1], String(operand)])),
      '=',
      String(dentakuPractice.answer),
    ];
    showFinishedBoard(dentakuPractice.answer, tokens);
    completeCurrentStage();
  };

  // After two wrong answers: the maru act the calculation out, then the question is asked again
  // with the result on the board as maru (and not as a number) for the child to read.
  const showAnswerAsMaru = (practice: DentakuPractice) => {
    setKukuInputState('showing');
    const runId = dentakuAutomationRunRef.current + 1;
    dentakuAutomationRunRef.current = runId;
    void (async () => {
      await runDentakuAutomation(practice, runId);
      await waitForDentakuAutomationIdle(runId);
      if (dentakuAutomationRunRef.current !== runId) {
        return;
      }
      // The state stays 'showing': the maru are left in view until the child asks for the pad.
      setIsAnswerShownAsMaru(true);
    })();
  };

  const answerAfterLooking = () => {
    if (isLookingAtMaru) {
      playUiActionSfx();
      setKukuInputState('input');
    }
  };

  const submitKukuAnswer = () => {
    if (!dentakuPractice || kukuInputState !== 'input' || isClear || isFailed || kukuInput.length === 0) {
      return;
    }

    const longFormStep = getLongFormStep(dentakuPractice, longFormStepIndex);
    const expectedAnswer = longFormStep?.expectedAnswer ?? dentakuPractice.answer;

    if (!matchesLongFormStepAnswer(kukuInput, expectedAnswer, longFormStep?.acceptsWrittenDigit ?? false)) {
      let showsMaru = false;
      if (!longFormStep) {
        dentakuPractice.onWrongAnswer?.();
        wrongAnswersRef.current += 1;
        showsMaru = wrongAnswersRef.current >= WRONG_ANSWERS_BEFORE_MARU && !isAnswerShownAsMaru;
      }
      playFailSfx();
      setKukuInputState('wrong');
      const runAtSubmit = dentakuAutomationRunRef.current;
      setTimeout(() => {
        // The question may have changed while the "wrong" shake played.
        if (dentakuAutomationRunRef.current !== runAtSubmit) {
          return;
        }
        setKukuInput('');
        if (showsMaru) {
          showAnswerAsMaru(dentakuPractice);
        } else if (isAnswerShownAsMaru) {
          // Wrong again with the maru already out: the pad steps aside for another look.
          setKukuInputState('showing');
        } else {
          setKukuInputState('input');
        }
      }, 560);
      return;
    }

    if (isAnswerShownAsMaru) {
      // The maru are already there; the right answer just ends the question.
      setKukuInputState('running');
      return;
    }

    if (longFormStep && !longFormStep.isFinal) {
      if (isLongFormPlaceValuePractice(dentakuPractice)) {
        setLongFormStepIndex((current) => current + 1);
        setKukuInput('');
        setKukuInputState('input');
        return;
      }

      setKukuInputState('running');
      const runId = dentakuAutomationRunRef.current + 1;
      dentakuAutomationRunRef.current = runId;
      const currentStepIndex = longFormStepIndex;
      void (async () => {
        await runLongFormStepAutomation(dentakuPractice, currentStepIndex, runId);
        if (dentakuAutomationRunRef.current !== runId) {
          return;
        }
        setLongFormStepIndex(currentStepIndex + 1);
        setKukuInput('');
        setKukuInputState('input');
      })();
      return;
    }

    setKukuInputState('running');
    const runId = dentakuAutomationRunRef.current + 1;
    dentakuAutomationRunRef.current = runId;
    if (longFormStep) {
      if (isLongFormPlaceValuePractice(dentakuPractice)) {
        void (async () => {
          const problem = getLongFormProblem(dentakuPractice);
          const shouldWaitForOnesIdle = problem?.operator !== '-';
          const onesIsIdle = await runLongFormStepAutomation(dentakuPractice, 0, runId, shouldWaitForOnesIdle);
          if (dentakuAutomationRunRef.current !== runId || !onesIsIdle) {
            return;
          }
          await delay(260);
          await runLongFormStepAutomation(dentakuPractice, 1, runId, false);
          if (dentakuAutomationRunRef.current !== runId) {
            return;
          }
          completeCurrentStage();
        })();
        return;
      }

      const automationPractice = getLongFormStepAutomation(dentakuPractice, longFormStepIndex);
      if (automationPractice) {
        void runLongFormStepAutomation(dentakuPractice, longFormStepIndex, runId);
      } else {
        void runDentakuAutomation(dentakuPractice, runId);
      }
      return;
    }

    void runDentakuAutomation(dentakuPractice, runId);
  };

  // A physical keyboard can drive the answer pad: digits, Backspace and Enter.
  const hasAnswerPad = Boolean(dentakuPractice);
  const isAnswerPadActive = hasAnswerPad && kukuInputState === 'input' && !isClear && !isFailed;
  const answerPadKeyHandlersRef = useRef({ isAnswerPadActive, appendKukuDigit, deleteKukuDigit, submitKukuAnswer });
  answerPadKeyHandlersRef.current = { isAnswerPadActive, appendKukuDigit, deleteKukuDigit, submitKukuAnswer };

  useEffect(() => {
    if (!hasAnswerPad || typeof document === 'undefined') {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) {
        return;
      }

      const handlers = answerPadKeyHandlersRef.current;
      if (!handlers.isAnswerPadActive) {
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        handlers.appendKukuDigit(event.key);
      } else if (event.key === 'Backspace') {
        handlers.deleteKukuDigit();
      } else if (event.key === 'Enter') {
        handlers.submitKukuAnswer();
      } else {
        return;
      }

      // Stops a focused on-screen key from also reacting to the same key press.
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [hasAnswerPad]);

  const longFormProblem = dentakuPractice?.longFormMode ? getLongFormProblem(dentakuPractice) : undefined;

  return {
    kukuInput,
    kukuInputState,
    isReadingAnswerFromMaru,
    isLookingAtMaru,
    canSkipReplay,
    longFormStepIndex,
    longFormQuestionChangedAt,
    longFormProblem,
    appendKukuDigit,
    deleteKukuDigit,
    submitKukuAnswer,
    skipReplay,
    answerAfterLooking,
  };
}
