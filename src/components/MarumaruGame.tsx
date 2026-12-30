import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { KukuAnswerPad } from '@/components/marumaru/answer-pad';
import { BasinFrame, BeadLayer } from '@/components/marumaru/beads';
import { useBoardViewport } from '@/components/marumaru/board-viewport';
import { BackgroundBubbleLayer, DraggableBubbleView, NO_BACKGROUND_BUBBLES } from '@/components/marumaru/bubbles';
import { LAUNCH_TARGET } from '@/components/marumaru/constants';
import { ExpressionDisplay, OperatorRail } from '@/components/marumaru/controls';
import {
  BubbleBurst,
  ClearBubbleFireworks,
  DivisionFailedOverlay,
  DivisionSplitOverlay,
  FailedScreenVeil,
  FailedWaterOverlay,
  MergePulse,
  MultiplicationExpansionOverlay,
} from '@/components/marumaru/effects';
import { getBackgroundBubbleSpecs, getBasinFrameSegments, getFieldSize } from '@/components/marumaru/field-layout';
import { isStageReadyForResult } from '@/components/marumaru/field-physics';
import { HeaderActionButton, KukuGoalTitle, LaunchLogo, StageGoalTitle } from '@/components/marumaru/header';
import type { StageMark } from '@/components/marumaru/header';
import { getFooterExpressionTokens } from '@/components/marumaru/long-form-rows';
import { createDentakuPracticeStage, getStageNumberInIsland, hasExpressionValue } from '@/components/marumaru/operators';
import { styles } from '@/components/marumaru/styles';
import type { DentakuPractice } from '@/components/marumaru/types';
import { useBoardMoves } from '@/components/marumaru/use-board-moves';
import { useBoardOverlays } from '@/components/marumaru/use-board-overlays';
import { useField } from '@/components/marumaru/use-field';
import { useFieldBubbleAutoBurst } from '@/components/marumaru/use-field-bubble-auto-burst';
import { useGameSounds } from '@/components/marumaru/use-game-sounds';
import { useIdleHint, useIdleHintPulses } from '@/components/marumaru/use-idle-hint';
import { usePracticeAnswer } from '@/components/marumaru/use-practice-answer';
import { useResultCheck } from '@/components/marumaru/use-result-check';
import { useStageOutcome } from '@/components/marumaru/use-stage-outcome';
import { useStaysPut } from '@/components/marumaru/use-stays-put';
import { NavImageIcon } from '@/components/NavImageIcon';
import { stripExpressionResult } from '@/game/expression';
import { getTotalValue } from '@/game/merge';
import { getStage } from '@/game/stages';
import { BeadSign, Stage } from '@/game/types';
import { a11yLabel } from '@/i18n/a11y-label';
import { SIDE_PANEL_WIDTH } from '@/layout/fit-board';
import { usePrefersReducedMotion } from '@/layout/reduced-motion';

export function MarumaruGame({
  initialStageIndex = 0,
  onBack,
  onStageClear,
  mode = 'stage',
  onComplete,
  onLogoPress,
  dentakuPractice,
  stages,
  onLastStageNext,
  stageMark,
  showsGoalAsMaru = true,
  onAllBubblesUsed,
  goalText,
  resetSignal = 0,
  cornerBadge,
  cornerSlot,
}: {
  /**
   * Called the moment the last bubble goes in, with whether the amount is the goal. A game played
   * against the clock moves on from here instead of waiting for the maru to settle.
   */
  onAllBubblesUsed?: (isGoal: boolean, total: number) => void;
  /** Shown in the header instead of the goal ("?" while a puzzle is being made and has none yet). */
  goalText?: string;
  /** Changing this number starts the stage over. */
  resetSignal?: number;
  /** A short text (a count) shown in the corner under the bowl, opposite the undo button. */
  cornerBadge?: string;
  /** Something of the screen's own for that corner (a button), given the stage being played, its number, and whether it has been solved. */
  cornerSlot?: (stage: Stage, stageNumber: number, isSolved: boolean) => ReactNode;
  /** Whether the header also draws the goal as maru, beside the number. */
  showsGoalAsMaru?: boolean;
  /** The stages to play, numbered from 1 in this order. Left out: the stages of まるまるモード. */
  stages?: Stage[];
  /** Called for "next" on the last of `stages`, instead of staying on it. */
  onLastStageNext?: () => void;
  /** Whether the header shows "#n" before the goal. */
  /** Shown before the goal instead of the stage's own number: the start puzzle is #0, the one-minute game shows a clock. */
  stageMark?: StageMark;
  initialStageIndex?: number;
  onBack?: () => void;
  onStageClear?: (stageId: string) => void;
  mode?: 'stage' | 'launch';
  onComplete?: () => void;
  onLogoPress?: () => void;
  dentakuPractice?: DentakuPractice;
}) {
  const { width, height, arrangement } = useBoardViewport();
  const isSideBySide = arrangement === 'sideBySide';
  const screenRef = useRef<View>(null);
  useStaysPut(screenRef);
  const { width: fieldWidth, height: fieldHeight } = getFieldSize({ width, height, arrangement });
  // In the panel the goal has a row of its own under the buttons; above the bowl it sits between them.
  const titleMaxWidth = isSideBySide ? SIDE_PANEL_WIDTH - 32 : Math.max(168, fieldWidth - 132);
  const [stageIndex, setStageIndex] = useState(initialStageIndex);
  const stage = useMemo(
    () => (dentakuPractice ? createDentakuPracticeStage(dentakuPractice) : stages ? stages[Math.max(0, Math.min(stageIndex, stages.length - 1))] : getStage(stageIndex)),
    [dentakuPractice, stageIndex, stages],
  );
  const target = mode === 'launch' ? LAUNCH_TARGET : stage.target;
  const stageNumberInIsland = useMemo(() => (stages ? stageIndex + 1 : getStageNumberInIsland(stageIndex)), [stageIndex, stages]);
  // A list of its own (the puzzle game) can have six bubbles; those need a second row.
  const bubbleRows = stages ? 'fit' : 'one';
  // Decorative movement (drifting bubbles, fireworks, pulsing buttons) is dropped when less motion is asked for.
  const prefersReducedMotion = usePrefersReducedMotion();
  const [backgroundBubbleStarts, setBackgroundBubbleStarts] = useState<Record<string, number>>({});
  // The line of the calculation as it stands. The moves write it; the field reads it.
  const expressionTokensRef = useRef<string[]>([]);
  // What two of the watchers below remember, and forget when the board starts over.
  const resultReadySinceRef = useRef<number | undefined>(undefined);
  const lastFieldBubbleAutoBurstAtRef = useRef(0);

  const overlays = useBoardOverlays();
  const { divisionSplitAnimation, divisionFailedAnimation, multiplicationExpansionAnimation, bubbleBurstAnimations, clearOverlays } = overlays;
  const { isClear, isFailed, failedAt, completeCurrentStage, failStage, resetOutcome } = useStageOutcome(stage.id, onStageClear);
  const { playFailSfx, playBeadTouchSfx, playBubblePopSfx, playBackgroundBubbleSfx, playUiActionSfx, playMergeSfx, playAnnihilationSfx, fadeOutResultSfx } = useGameSounds(isClear, isFailed);
  const { fieldRef, beads, beadFrameStore, mergeAnimation, annihilationAnimation, draggingBeadId, startNewField, unwrapBeadGroup, moveBead, startDragBead, endDragBead } = useField({
    width: fieldWidth,
    height: fieldHeight,
    hasLaunchBeads: mode === 'launch',
    lineRef: expressionTokensRef,
    onMergeStart: playMergeSfx,
    onAnnihilationStart: playAnnihilationSfx,
    onHold: playBeadTouchSfx,
  });
  const total = useMemo(() => getTotalValue(beads), [beads]);
  const { idleHintStep, setIdleHintStep, lastBubbleInteractionAtRef, markBubbleInteraction } = useIdleHint();

  // Everything around the moves that starts over with the board.
  const startFreshBoard = useCallback(() => {
    fadeOutResultSfx();
    markBubbleInteraction();
    startNewField();
    clearOverlays();
    resetOutcome();
    lastFieldBubbleAutoBurstAtRef.current = 0;
    resultReadySinceRef.current = undefined;
  }, [clearOverlays, fadeOutResultSfx, markBubbleInteraction, resetOutcome, startNewField]);

  const {
    expressionTokens,
    pendingBubbles,
    pendingBubblesRef,
    selectedOperator,
    operatorSign,
    operatorUsage,
    hasReleasedBubble,
    queuedOperator,
    canUndo,
    resetStage,
    burstBubble,
    selectOperator,
    undoLastMove,
    carryBubble,
    putBubbleDown,
    isBoardBusyForPriorityOperation,
    setOutBubbles,
    addZeroToLine,
    showFinishedBoard,
  } = useBoardMoves({
    stage,
    mode,
    target,
    isPractice: Boolean(dentakuPractice),
    fieldWidth,
    fieldHeight,
    bubbleRows,
    isSideBySide,
    resetSignal,
    onAllBubblesUsed,
    isClear,
    isFailed,
    failStage,
    total,
    expressionTokensRef,
    fieldRef,
    overlays,
    onFreshBoard: startFreshBoard,
    markBubbleInteraction,
    playBubblePopSfx,
    playUiActionSfx,
    playMergeSfx,
  });

  // Only the launch screen hints at its bubbles.
  useIdleHintPulses(mode === 'launch' && pendingBubbles.length > 0 && !isClear && !isFailed, lastBubbleInteractionAtRef, setIdleHintStep);

  useEffect(() => {
    setStageIndex(initialStageIndex);
  }, [initialStageIndex]);

  const isBoardAnimating = Boolean(mergeAnimation || annihilationAnimation || divisionSplitAnimation || divisionFailedAnimation || multiplicationExpansionAnimation);
  useFieldBubbleAutoBurst({
    isBoardQuiet: !isClear && !isFailed && draggingBeadId === undefined && !isBoardAnimating,
    fieldRef,
    fieldWidth,
    fieldHeight,
    lastBubbleInteractionAtRef,
    lastAutoBurstAtRef: lastFieldBubbleAutoBurstAtRef,
    playBubblePopSfx,
    unwrapBeadGroup,
  });

  const {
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
  } = usePracticeAnswer({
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
    isBoardBusy: isBoardBusyForPriorityOperation,
    completeCurrentStage,
    markBubbleInteraction,
    playUiActionSfx,
    playFailSfx,
    fadeOutResultSfx,
  });

  useResultCheck({
    isClear,
    isFailed,
    pendingBubbles,
    beads,
    isBoardAnimating,
    isReadingAnswerFromMaru,
    isReplayRunning: Boolean(dentakuPractice) && kukuInputState === 'running',
    target,
    readySinceRef: resultReadySinceRef,
    completeCurrentStage,
    failStage,
  });

  const basinFrameSegments = useMemo(() => getBasinFrameSegments(fieldWidth, fieldHeight), [fieldHeight, fieldWidth]);
  const backgroundBubbles = useMemo(() => getBackgroundBubbleSpecs(width), [width]);
  const shouldHintPendingBubbles =
    mode === 'launch' &&
    pendingBubbles.length > 0 &&
    !isClear &&
    !isFailed &&
    draggingBeadId === undefined &&
    idleHintStep >= 0;
  const shouldPulsePendingBubbles = shouldHintPendingBubbles && idleHintStep % 2 === 0;
  const footerExpressionTokens = getFooterExpressionTokens({
    dentakuPractice,
    expressionTokens,
    isClear,
    mode,
    pendingBubbles,
  });

  const playNextStage = () => {
    playUiActionSfx();
    fadeOutResultSfx();
    markBubbleInteraction();
    if (dentakuPractice) {
      dentakuPractice.onNextQuestion();
      return;
    }
    if (stages && stageIndex >= stages.length - 1) {
      onLastStageNext?.();
      return;
    }
    setStageIndex((current) => current + 1);
  };
  const retryStage = () => {
    playUiActionSfx();
    resetStage();
  };
  const goBack = () => {
    playUiActionSfx();
    onBack?.();
  };
  const completeLaunch = () => {
    playUiActionSfx();
    onComplete?.();
  };

  const header = (
    <View style={[styles.header, isSideBySide && styles.headerInPanel]}>
      <View style={[styles.headerTitleGroup, isSideBySide && styles.headerTitleGroupInPanel]}>
        {onBack && mode !== 'launch' ? (
          <Pressable accessibilityLabel={a11yLabel('Back')} accessibilityRole="button" onPress={goBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressedButton]}>
            <NavImageIcon kind="back" size={29} />
          </Pressable>
        ) : null}
        {(!dentakuPractice && (mode !== 'launch' || isClear)) || (dentakuPractice && isClear && !dentakuPractice.autoAdvance) ? (
          <HeaderActionButton
            isClear={isClear}
            isFailed={isFailed}
            failedAt={failedAt}
            isLaunch={mode === 'launch'}
            prefersReducedMotion={prefersReducedMotion}
            onPress={isClear ? (mode === 'launch' ? completeLaunch : playNextStage) : retryStage}
          />
        ) : null}
        {isLookingAtMaru ? (
          <Pressable
            accessibilityLabel={a11yLabel('answer')}
            accessibilityRole="button"
            testID="answer-after-looking"
            onPress={answerAfterLooking}
            style={({ pressed }) => [styles.headerRetryButton, pressed && styles.pressedButton]}
          >
            <NavImageIcon kind="skip" size={29} />
          </Pressable>
        ) : null}
        {canSkipReplay ? (
          <Pressable
            accessibilityLabel={a11yLabel('skip the replay')}
            accessibilityRole="button"
            testID="skip-replay"
            onPress={skipReplay}
            style={({ pressed }) => [styles.headerRetryButton, pressed && styles.pressedButton]}
          >
            <NavImageIcon kind="skip" size={29} />
          </Pressable>
        ) : null}
        <View style={styles.headerMainTitleShift}>
          {mode === 'launch' ? (
            <LaunchLogo onPress={onLogoPress} />
          ) : dentakuPractice ? (
            <KukuGoalTitle
              practice={dentakuPractice}
              input={kukuInput}
              maxWidth={titleMaxWidth}
              isWrong={kukuInputState === 'wrong'}
            />
          ) : (
            <StageGoalTitle showsGoalParts={showsGoalAsMaru} stageMark={stageMark ?? stageNumberInIsland} target={target} goalText={goalText} maxWidth={titleMaxWidth} />
          )}
        </View>
      </View>
      <Text testID="current-total-value" style={styles.hiddenMetric}>
        {total}
      </Text>
    </View>
  );
  const operatorRail = (
    <OperatorRail
      selectedOperator={queuedOperator ?? selectedOperator}
      operatorSign={operatorSign}
      operatorUsage={operatorUsage}
      hasInputValue={hasExpressionValue(expressionTokens)}
      hasActiveSelection={hasReleasedBubble || queuedOperator !== undefined}
      isLocked={isStageReadyForResult(pendingBubbles)}
      onSelect={selectOperator}
      style={isSideBySide ? styles.operatorRailInPanel : undefined}
    />
  );
  const field = (
    <View style={[styles.field, { width: fieldWidth, height: fieldHeight }]}>
      <BasinFrame segments={basinFrameSegments} />
      {pendingBubbles.map((bubble) => {
        const activePendingOperator = hasReleasedBubble ? selectedOperator : '+';
        const bubbleSign: BeadSign = activePendingOperator === '×' || activePendingOperator === '÷' ? operatorSign : activePendingOperator === '-' ? -1 : 1;
        return (
          <DraggableBubbleView
            key={bubble.id}
            bubble={bubble}
            sign={bubbleSign}
            isMultiplier={activePendingOperator === '×'}
            isDivider={activePendingOperator === '÷'}
            isHinting={shouldPulsePendingBubbles}
            onBurst={dentakuPractice ? undefined : burstBubble}
            onCarry={dentakuPractice ? undefined : carryBubble}
            onPutDown={putBubbleDown}
          />
        );
      })}
      {bubbleBurstAnimations.map((animation) => (
        <BubbleBurst key={animation.id} animation={animation} />
      ))}
      {multiplicationExpansionAnimation ? <MultiplicationExpansionOverlay animation={multiplicationExpansionAnimation} /> : null}
      {isClear && !prefersReducedMotion ? <ClearBubbleFireworks fieldWidth={fieldWidth} fieldHeight={fieldHeight} /> : null}
      <BeadLayer
        store={beadFrameStore}
        expressionTokens={expressionTokens}
        hiddenBeadId={divisionSplitAnimation?.resultBeadId}
        draggingBeadId={draggingBeadId}
        onMove={moveBead}
        onDragStart={startDragBead}
        onDragEnd={endDragBead}
        onUnwrap={unwrapBeadGroup}
      />
      {mergeAnimation ? <MergePulse animation={mergeAnimation} /> : null}
      {divisionSplitAnimation ? <DivisionSplitOverlay animation={divisionSplitAnimation} /> : null}
      {divisionFailedAnimation ? <DivisionFailedOverlay animation={divisionFailedAnimation} /> : null}
      {isFailed ? <FailedWaterOverlay failedAt={failedAt} /> : null}
      {cornerSlot ? (
        <View pointerEvents="box-none" testID="corner-slot" style={[styles.cornerSlot, isSideBySide && styles.fieldCornerBesidePanel]}>
          {cornerSlot(stage, stageNumberInIsland, isClear)}
        </View>
      ) : null}
      {cornerBadge === undefined ? null : (
        <View pointerEvents="none" testID="corner-badge" style={[styles.cornerBadge, isSideBySide && styles.fieldCornerBesidePanel]}>
          <Text style={styles.cornerBadgeText}>{cornerBadge}</Text>
        </View>
      )}
      {/* In the corner under the bowl, just above the end of the calculation line. The line's own box stays as it is on the opening screen. */}
      {!dentakuPractice && mode !== 'launch' ? (
        <Pressable
          accessibilityLabel={a11yLabel('undo')}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canUndo }}
          disabled={!canUndo}
          testID="undo-move"
          onPress={undoLastMove}
          style={({ pressed }) => [styles.undoButton, isSideBySide && styles.fieldCornerBesidePanel, !canUndo && styles.undoButtonDisabled, pressed && styles.pressedButton]}
        >
          <NavImageIcon kind="undo" size={29} />
        </Pressable>
      ) : null}
      {/* The whole board skips too; the button in the header is the one that says so. */}
      {canSkipReplay ? <Pressable aria-hidden focusable={false} testID="skip-replay-field" onPress={skipReplay} style={styles.skipReplayField} /> : null}
      {isLookingAtMaru ? <Pressable aria-hidden focusable={false} testID="look-at-maru-field" onPress={answerAfterLooking} style={styles.skipReplayField} /> : null}
    </View>
  );
  // The line of the calculation so far.
  const expressionLine = (
    <View style={[styles.footer, isSideBySide ? styles.footerInPanel : { width: fieldWidth }]}>
      <View style={styles.footerControls}>
        {/* While the child reads the answer from the maru, the line stops before the "= result". */}
        <ExpressionDisplay tokens={isReadingAnswerFromMaru ? stripExpressionResult(footerExpressionTokens) : footerExpressionTokens} />
      </View>
    </View>
  );

  return (
    <View ref={screenRef} style={styles.screen}>
      {isSideBySide ? (
        // Wider than tall: the goal, the operators and the line are a panel on the left, the bowl has the whole height.
        <View testID="board-side-by-side" style={styles.sideBySide}>
          <View testID="board-side-panel" style={styles.sidePanel}>
            {header}
            {operatorRail}
            <View style={styles.sidePanelSpace} />
            {expressionLine}
          </View>
          {field}
        </View>
      ) : (
        <>
          {header}
          <View style={[styles.playArea, { width: fieldWidth }]}>
            {operatorRail}
            {field}
          </View>
          {expressionLine}
        </>
      )}
      {dentakuPractice && !isClear && (kukuInputState === 'input' || kukuInputState === 'wrong') ? (
        <KukuAnswerPad
          state={kukuInputState}
          canSubmit={kukuInput.length > 0 && kukuInputState === 'input' && !isFailed}
          longFormProblem={longFormProblem}
          longFormStepIndex={longFormStepIndex}
          longFormQuestionChangedAt={longFormQuestionChangedAt}
          input={kukuInput}
          onDigit={appendKukuDigit}
          onDelete={deleteKukuDigit}
          onSubmit={submitKukuAnswer}
        />
      ) : null}
      {isFailed ? <FailedScreenVeil failedAt={failedAt} /> : null}
      <BackgroundBubbleLayer
        bubbles={prefersReducedMotion ? NO_BACKGROUND_BUBBLES : backgroundBubbles}
        fieldWidth={width}
        fieldHeight={height}
        bubbleStarts={backgroundBubbleStarts}
        onPop={(bubbleId) => {
          playBackgroundBubbleSfx();
          setBackgroundBubbleStarts((current) => ({ ...current, [bubbleId]: Date.now() }));
        }}
      />
    </View>
  );
}
