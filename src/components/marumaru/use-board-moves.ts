// The moves of a stage: bubbles and operators going in, and the last one being taken back.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import {
  BUBBLE_ROW_Y_BESIDE_PANEL,
  LAUNCH_BUBBLE_COUNT,
  LAUNCH_INITIAL_TOTAL,
  MULTIPLICATION_EXPANSION_HOLD_MS,
  QUEUED_MOVE_CHECK_MS,
  STUCK_AFTER_REFUSAL_MS,
  STUCK_WITHOUT_TRYING_MS,
} from '@/components/marumaru/constants';
import {
  addNumberToExpression,
  getDivisionExpressionTokens,
  getMultiplicationExpressionTokens,
  multiplySigns,
} from '@/components/marumaru/expression-tokens';
import { createPendingBubbles, getEntityRadius, getWaitingBubblePlace } from '@/components/marumaru/field-layout';
import {
  getEntityCenter,
  getOperationSource,
  hasPendingSamePlaceCancellation,
  isBurstableWrappedGroup,
  isStageReadyForResult,
  toSnapshots,
} from '@/components/marumaru/field-physics';
import type { FieldSimulation } from '@/components/marumaru/field-simulation';
import { canUseOperator, getInitialOperatorUsage, getInitialSelectedOperator, hasExpressionValue } from '@/components/marumaru/operators';
import type { HeldTap, OperatorButtonSymbol, PendingBubble } from '@/components/marumaru/types';
import type { useBoardOverlays } from '@/components/marumaru/use-board-overlays';
import {
  OperatorSymbol,
  evaluateExpressionOnEquals,
  getPendingOperationExpressionValue,
  isPriorityOperator,
  replaceTrailingOperator,
  stripExpressionResult,
} from '@/game/expression';
import { getTotalValue, hasMergeableCount } from '@/game/merge';
import { BoardPosition, spendOperatorUse, takeBackLastMove } from '@/game/move-history';
import { hasLegalMove } from '@/game/stage-rules';
import { BeadSign, OperatorUsageLimits, Stage } from '@/game/types';

/**
 * Everything a move is made of. A stage starts with bubbles waiting above an empty bowl. The
 * player taps an operator and then a bubble, and the bubble goes in: added, taken away, or as the
 * number the amount so far is multiplied or divided by. Here are the line of the calculation, the
 * bubbles that still wait, the chosen operator and how often each may still be used, the taps
 * that wait for the maru to settle, and the positions to go back to.
 *
 * What is true right now is in refs, written at the moment it changes: a tap is judged by them,
 * not by what was last drawn. The state beside them is what the screen draws.
 *
 * The functions here are made again with every draw, and a function that is called later keeps
 * what it was made with. That is how the game has always worked, and it is kept exactly so.
 */
export function useBoardMoves({
  stage,
  mode,
  target,
  isPractice,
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
  onFreshBoard,
  markBubbleInteraction,
  playBubblePopSfx,
  playUiActionSfx,
  playMergeSfx,
}: {
  stage: Stage;
  mode: 'stage' | 'launch';
  /** The amount the stage asks for. */
  target: number;
  /** The practice of the learning app: the board plays by itself there, and no move is refused or taken back. */
  isPractice: boolean;
  fieldWidth: number;
  fieldHeight: number;
  /** Whether the waiting bubbles are kept to one row or may take a second. */
  bubbleRows: 'fit' | 'one';
  isSideBySide: boolean;
  /** Changing this number starts the stage over. */
  resetSignal: number;
  /** Called the moment the last bubble goes in, with whether the amount is the goal. */
  onAllBubblesUsed?: (isGoal: boolean, total: number) => void;
  isClear: boolean;
  isFailed: boolean;
  /** Ends the stage as lost. */
  failStage: () => void;
  /** What the maru on the board come to. */
  total: number;
  /** The line of the calculation as it stands. It is written here; the field reads it too. */
  expressionTokensRef: RefObject<string[]>;
  fieldRef: RefObject<FieldSimulation | null>;
  /** What is shown over the board for a moment (see use-board-overlays). */
  overlays: ReturnType<typeof useBoardOverlays>;
  /** Starts everything around the moves over: a new field, no result, nothing shown over the board. */
  onFreshBoard: () => void;
  markBubbleInteraction: () => void;
  playBubblePopSfx: () => void;
  playUiActionSfx: () => void;
  playMergeSfx: () => void;
}) {
  const {
    divisionFailedAnimation,
    divisionSplitAnimationRef,
    divisionFailedAnimationRef,
    multiplicationExpansionAnimationRef,
    setDivisionSplitAnimation,
    setDivisionFailedAnimation,
    setMultiplicationExpansionAnimation,
    triggerBubbleBurst,
  } = overlays;
  const [selectedOperator, setSelectedOperator] = useState<OperatorSymbol>('+');
  const selectedOperatorRef = useRef<OperatorSymbol>('+');
  const [operatorSign, setOperatorSign] = useState<BeadSign>(1);
  const operatorSignRef = useRef<BeadSign>(1);
  const [expressionTokens, setExpressionTokens] = useState<string[]>([]);
  const expressionTotalRef = useRef(0);
  const [pendingBubbles, setPendingBubbles] = useState<PendingBubble[]>([]);
  const [operatorUsage, setOperatorUsage] = useState<OperatorUsageLimits>(() => getInitialOperatorUsage(stage, mode));
  const [hasReleasedBubble, setHasReleasedBubble] = useState(false);
  // A × or ÷ tapped while the maru are still settling cannot act yet. It waits here, with the
  // bubble tapped after it, and both are carried out as soon as the board is ready.
  const [queuedOperator, setQueuedOperator] = useState<OperatorButtonSymbol | undefined>(undefined);
  const [queuedBubbleId, setQueuedBubbleId] = useState<string | undefined>(undefined);
  const queuedOperatorRef = useRef<OperatorButtonSymbol | undefined>(undefined);
  const queuedBubbleIdRef = useRef<string | undefined>(undefined);
  // Taps made while a bubble is still waiting for the board. They are carried out in the order
  // they were made once that bubble has gone in, so tapping ahead never drops a move.
  const heldTapsRef = useRef<HeldTap[]>([]);
  const [heldTapCount, setHeldTapCount] = useState(0);
  const carryingOutWaitingMoveRef = useRef(false);
  // The position after each move of this attempt, for taking the last move back.
  const positionsRef = useRef<BoardPosition<PendingBubble>[]>([]);
  const [movesMade, setMovesMade] = useState(0);
  const setWaitingBubble = (bubbleId: string | undefined) => {
    queuedBubbleIdRef.current = bubbleId;
    setQueuedBubbleId(bubbleId);
  };
  const holdTap = (tap: HeldTap) => {
    const isSameBubbleAgain = 'bubbleId' in tap && heldTapsRef.current.some((held) => 'bubbleId' in held && held.bubbleId === tap.bubbleId);
    if (!isSameBubbleAgain) {
      heldTapsRef.current = [...heldTapsRef.current, tap];
      setHeldTapCount(heldTapsRef.current.length);
    }
  };
  const clearHeldTaps = () => {
    heldTapsRef.current = [];
    setHeldTapCount(0);
  };
  // Counts taps the game could not accept, so a stage with nothing left to do can end right after one.
  const [refusedMoves, setRefusedMoves] = useState(0);
  const stuckPositionRef = useRef<{ key: string; refusedMoves: number } | undefined>(undefined);
  const consumedPendingBubbleIdsRef = useRef<Set<string>>(new Set());
  // Counts how often the board was brought to rest at once (see settleBoardNow). What was on its
  // way to the board then (the bubbles of a product) is already part of what the board was given.
  const boardSettledCountRef = useRef(0);
  const pendingBubblesRef = useRef<PendingBubble[]>([]);

  const resetStage = useCallback(() => {
    onFreshBoard();
    setPendingBubbles(createPendingBubbles(fieldWidth, mode === 'launch' ? [LAUNCH_BUBBLE_COUNT] : stage.bubbleCounts, bubbleRows, isSideBySide ? BUBBLE_ROW_Y_BESIDE_PANEL : undefined));
    const initialExpression = mode === 'launch' ? [String(LAUNCH_INITIAL_TOTAL), '+'] : [];
    expressionTokensRef.current = initialExpression;
    setExpressionTokens(initialExpression);
    consumedPendingBubbleIdsRef.current = new Set();
    expressionTotalRef.current = mode === 'launch' ? LAUNCH_INITIAL_TOTAL : 0;
    const nextOperatorUsage = getInitialOperatorUsage(stage, mode);
    const nextSelectedOperator = getInitialSelectedOperator(nextOperatorUsage);
    setOperatorUsage(nextOperatorUsage);
    selectedOperatorRef.current = nextSelectedOperator;
    operatorSignRef.current = 1;
    setSelectedOperator(nextSelectedOperator);
    setOperatorSign(1);
    setHasReleasedBubble(false);
    queuedOperatorRef.current = undefined;
    setQueuedOperator(undefined);
    setWaitingBubble(undefined);
    clearHeldTaps();
    positionsRef.current = [];
    setMovesMade(0);
    stuckPositionRef.current = undefined;
  }, [bubbleRows, fieldWidth, isSideBySide, mode, onFreshBoard, stage.bubbleCounts]);

  const onAllBubblesUsedRef = useRef(onAllBubblesUsed);
  onAllBubblesUsedRef.current = onAllBubblesUsed;

  // The owner of the board can ask for the stage to be started over.
  const lastResetSignalRef = useRef(resetSignal);
  useEffect(() => {
    if (lastResetSignalRef.current !== resetSignal) {
      lastResetSignalRef.current = resetSignal;
      resetStage();
    }
  }, [resetSignal, resetStage]);

  // A new stage or question starts on a fresh board. The id is watched as well as the bubbles:
  // the same question asked twice in a row has the same bubbles, and used to keep the old board
  // (already cleared, so it was passed over without being asked).
  useEffect(() => {
    resetStage();
  }, [resetStage, stage.id]);

  // The line, the chosen operator and its sign are written to their refs at the moment they are
  // changed, everywhere. They used to be copied from state after each draw as well, which could
  // put an older value back: after a ×, the operator is reset to + and that draw can come late;
  // an operator tapped in between was then undone for a moment, and a bubble tapped in that
  // moment went in with + (or was turned away, where + had no uses left).
  useEffect(() => {
    pendingBubblesRef.current = pendingBubbles;
  }, [pendingBubbles]);

  const wrapMultiplicandForMultiplication = useCallback((tokensOverride?: string[]) => {
    fieldRef.current?.wrapMultiplicand(tokensOverride ?? expressionTokensRef.current);
  }, []);

  useEffect(() => {
    if (isPriorityOperator(expressionTokens[expressionTokens.length - 1])) {
      wrapMultiplicandForMultiplication(expressionTokens);
    }
  }, [expressionTokens, wrapMultiplicandForMultiplication]);

  const multiplyWrappedGroup = useCallback(
    (bubble: PendingBubble) => {
      const field = fieldRef.current;
      if (!field) {
        return false;
      }
      const previousTokens = stripExpressionResult(expressionTokensRef.current);
      const source = getOperationSource(field.getEntities(), previousTokens);
      if (source.entities.length === 0 || source.count <= 0) {
        return false;
      }

      const multiplierSign = operatorSignRef.current;
      triggerBubbleBurst(bubble, true, multiplierSign);
      setPendingBubbles((current) => current.filter((candidate) => candidate.id !== bubble.id));
      field.remove(source.entities);
      const remainingTotal = getTotalValue(toSnapshots(field.getEntities()));
      const sourceCenter = getEntityCenter(source.entities);
      const resultSign = multiplySigns(source.sign, multiplierSign);
      const signedSourceCount = source.count * source.sign;
      const signedMultiplier = bubble.count * multiplierSign;
      const expansionGroups = Array.from({ length: bubble.count }, (_, index) => {
        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / bubble.count;
        const spread = Math.max(46, getEntityRadius(1, source.count) * 0.78);
        return {
          angle,
          x: sourceCenter.x + Math.cos(angle) * spread,
          y: sourceCenter.y + Math.sin(angle) * spread * 0.72,
        };
      });
      const expansionId = `multiplication-expansion-${bubble.id}-${Date.now()}`;
      setMultiplicationExpansionAnimation({
        id: expansionId,
        groups: expansionGroups.map((group) => ({
          x: group.x,
          y: group.y,
          count: source.count,
          sign: resultSign,
        })),
        startedAt: Date.now(),
      });

      const productTotal = signedSourceCount * signedMultiplier;
      expressionTotalRef.current = remainingTotal + productTotal;
      const nextExpressionTokens = getMultiplicationExpressionTokens(
        previousTokens,
        remainingTotal,
        signedSourceCount,
        signedMultiplier,
        expressionTotalRef.current,
      );
      expressionTokensRef.current = nextExpressionTokens;
      setExpressionTokens(nextExpressionTokens);
      field.show();
      const settledCount = boardSettledCountRef.current;
      setTimeout(() => {
        if (fieldRef.current !== field) {
          return;
        }
        if (boardSettledCountRef.current !== settledCount) {
          // The board was brought to rest in the meantime, this product included.
          setMultiplicationExpansionAnimation((current) => (current?.id === expansionId ? undefined : current));
          return;
        }

        expansionGroups.forEach((group) => {
          field.addBead(1, source.count, resultSign, group.x, group.y, false, { x: Math.cos(group.angle) * 1.8, y: 2 + Math.sin(group.angle) }, 'product');
        });
        setMultiplicationExpansionAnimation((current) => (current?.id === expansionId ? undefined : current));
        field.show();
      }, MULTIPLICATION_EXPANSION_HOLD_MS);
      return true;
    },
    [triggerBubbleBurst],
  );

  const divideWrappedGroup = useCallback(
    (bubble: PendingBubble) => {
      const field = fieldRef.current;
      if (!field) {
        return false;
      }
      const previousTokens = stripExpressionResult(expressionTokensRef.current);
      const source = getOperationSource(field.getEntities(), previousTokens);
      if (source.entities.length === 0 || source.count <= 0) {
        return false;
      }

      const sourceCenter = getEntityCenter(source.entities);
      if (source.count % bubble.count !== 0) {
        setDivisionFailedAnimation({
          id: `division-failed-${Date.now()}`,
          center: sourceCenter,
          divisor: bubble.count,
          quotient: Math.floor(source.count / bubble.count),
          remainder: source.count % bubble.count,
          sign: multiplySigns(source.sign, operatorSignRef.current),
          startedAt: Date.now(),
        });
        return false;
      }

      const divisorSign = operatorSignRef.current;
      setDivisionFailedAnimation(undefined);
      triggerBubbleBurst(bubble, true, divisorSign);
      setPendingBubbles((current) => current.filter((candidate) => candidate.id !== bubble.id));
      field.remove(source.entities);
      const remainingTotal = getTotalValue(toSnapshots(field.getEntities()));
      const resultSign = multiplySigns(source.sign, divisorSign);
      const signedSourceCount = source.count * source.sign;
      const signedDivisor = bubble.count * divisorSign;

      const quotient = source.count / bubble.count;
      const resultBead = field.addBead(1, quotient, resultSign, sourceCenter.x, sourceCenter.y, false, { x: 0, y: -0.4 }, 'division');
      setDivisionSplitAnimation({
        id: `division-${Date.now()}`,
        resultBeadId: resultBead.id,
        center: sourceCenter,
        quotient,
        divisor: bubble.count,
        sign: resultSign,
        startedAt: Date.now(),
      });

      expressionTotalRef.current = remainingTotal + quotient * resultSign;
      const nextExpressionTokens = getDivisionExpressionTokens(
        previousTokens,
        remainingTotal,
        signedSourceCount,
        signedDivisor,
        expressionTotalRef.current,
      );
      expressionTokensRef.current = nextExpressionTokens;
      setExpressionTokens(nextExpressionTokens);
      field.show();
      return true;
    },
    [triggerBubbleBurst],
  );

  const unwrapProductGroups = useCallback(() => {
    const field = fieldRef.current;
    const productGroups = field?.getEntities().filter((entity) => entity.role === 'product' && isBurstableWrappedGroup(entity)) ?? [];
    if (!field || productGroups.length === 0) {
      return false;
    }

    const totalValue = productGroups.reduce((sum, entity) => sum + entity.count * entity.sign, 0);
    const releaseSign: BeadSign = totalValue < 0 ? -1 : 1;
    const releaseCount = Math.abs(totalValue);
    const center = getEntityCenter(productGroups);
    field.remove(productGroups);

    if (releaseCount > 0) {
      field.addReleasedBeads(releaseCount, releaseSign, center);
    }

    const evaluatedTokens = evaluateExpressionOnEquals(expressionTokens);
    expressionTokensRef.current = evaluatedTokens;
    setExpressionTokens(evaluatedTokens);
    field.show();
    return true;
  }, [expressionTokens]);

  const burstBubble = useCallback(
    (bubble: PendingBubble) => {
      markBubbleInteraction();
      if (isClear || isFailed) {
        return;
      }
      if (consumedPendingBubbleIdsRef.current.has(bubble.id)) {
        return;
      }
      if (queuedBubbleIdRef.current !== undefined && !carryingOutWaitingMoveRef.current) {
        // Another bubble is already waiting for the board: this one takes its turn after it.
        if (queuedBubbleIdRef.current !== bubble.id) {
          holdTap({ bubbleId: bubble.id });
        }
        return;
      }
      if (queuedOperatorRef.current) {
        // Its operator is still waiting for the board, so this bubble waits behind it.
        setWaitingBubble(bubble.id);
        return;
      }
      consumedPendingBubbleIdsRef.current.add(bubble.id);
      const hasPriorValue = hasExpressionValue(expressionTokensRef.current);
      const activeOperator: OperatorButtonSymbol = hasPriorValue ? selectedOperatorRef.current : '+';
      if (hasPriorValue && !canUseOperator(operatorUsage[activeOperator])) {
        consumedPendingBubbleIdsRef.current.delete(bubble.id);
        setRefusedMoves((count) => count + 1);
        return;
      }
      if (hasPriorValue && (activeOperator === '×' || activeOperator === '÷') && !readyBoardForPriorityOperation()) {
        consumedPendingBubbleIdsRef.current.delete(bubble.id);
        if (canBoardBecomeReadyForPriorityOperation()) {
          // The maru are still settling: pop it once they have, instead of dropping the tap.
          setWaitingBubble(bubble.id);
        } else {
          setRefusedMoves((count) => count + 1);
        }
        return;
      }

      if (hasPriorValue && activeOperator === '×') {
        consumeOperatorUsage(activeOperator);
        if (multiplyWrappedGroup(bubble)) {
          playBubblePopSfx();
          resetOperatorSelection();
          notePositionAfterMove(activeOperator);
        } else {
          restoreOperatorUsage(activeOperator);
          consumedPendingBubbleIdsRef.current.delete(bubble.id);
          setRefusedMoves((count) => count + 1);
        }
        return;
      }
      if (hasPriorValue && activeOperator === '÷') {
        consumeOperatorUsage(activeOperator);
        if (divideWrappedGroup(bubble)) {
          playBubblePopSfx();
          resetOperatorSelection();
          notePositionAfterMove(activeOperator);
        } else {
          restoreOperatorUsage(activeOperator);
          consumedPendingBubbleIdsRef.current.delete(bubble.id);
          setRefusedMoves((count) => count + 1);
        }
        return;
      }

      if (hasPriorValue) {
        consumeOperatorUsage(activeOperator);
      }
      const sign: BeadSign = hasPriorValue && activeOperator === '-' ? -1 : 1;
      playBubblePopSfx();
      triggerBubbleBurst(bubble, false, sign);
      setPendingBubbles((current) => current.filter((candidate) => candidate.id !== bubble.id));
      expressionTotalRef.current += bubble.count * sign;
      const nextTokens = addNumberToExpression(expressionTokensRef.current, bubble.count, activeOperator, expressionTotalRef.current);
      expressionTokensRef.current = nextTokens;
      setExpressionTokens(nextTokens);
      fieldRef.current?.addReleasedBeads(bubble.count, sign, { x: bubble.x, y: bubble.y });
      resetOperatorSelection();
      notePositionAfterMove(hasPriorValue ? activeOperator : undefined);
    },
    [divideWrappedGroup, isClear, isFailed, markBubbleInteraction, multiplyWrappedGroup, operatorUsage, playBubblePopSfx, triggerBubbleBurst],
  );

  // Called once a bubble has gone in. Everything is read from refs that the move has just set, so
  // the note is right whether or not the screen has been drawn again since.
  const notePositionAfterMove = (usedOperator: OperatorButtonSymbol | undefined) => {
    const positions = positionsRef.current;
    const usageBefore = positions[positions.length - 1]?.operatorUsage ?? operatorUsage;
    positionsRef.current = [
      ...positions,
      {
        tokens: expressionTokensRef.current,
        total: expressionTotalRef.current,
        pendingBubbles: pendingBubblesRef.current.filter((candidate) => !consumedPendingBubbleIdsRef.current.has(candidate.id)),
        operatorUsage: spendOperatorUse(usageBefore, usedOperator),
      },
    ];
    setMovesMade(positionsRef.current.length);
    const latest = positionsRef.current[positionsRef.current.length - 1];
    if (latest.pendingBubbles.length === 0) {
      onAllBubblesUsedRef.current?.(latest.total === target, latest.total);
    }
  };

  const canUndo = !isPractice && mode !== 'launch' && movesMade > 0 && !isClear;

  // Takes the last move back: the board is set up again as it stood after the move before it,
  // with that amount as plain maru. Also after a wrong result, so one slip need not cost the stage.
  const undoLastMove = () => {
    const taken = canUndo ? takeBackLastMove(positionsRef.current) : undefined;
    if (!taken) {
      return;
    }

    playUiActionSfx();
    resetStage();
    const position = taken.restore;
    if (!position) {
      return;
    }

    positionsRef.current = taken.positions;
    setMovesMade(taken.positions.length);
    pendingBubblesRef.current = position.pendingBubbles;
    setPendingBubbles(position.pendingBubbles);
    setOperatorUsage(position.operatorUsage);
    if (position.total !== 0) {
      fieldRef.current?.addReleasedBeads(Math.abs(position.total), position.total < 0 ? -1 : 1, { x: fieldWidth / 2, y: fieldHeight * 0.42 });
      fieldRef.current?.show();
    }
    expressionTokensRef.current = position.tokens;
    expressionTotalRef.current = position.total;
    setExpressionTokens(position.tokens);
    resetOperatorSelection();
  };

  const consumeOperatorUsage = (operator: OperatorButtonSymbol) => {
    setOperatorUsage((current) => {
      const remaining = current[operator];
      if (remaining === 'infinite' || remaining <= 0) {
        return current;
      }
      return {
        ...current,
        [operator]: remaining - 1,
      };
    });
  };

  const restoreOperatorUsage = (operator: OperatorButtonSymbol) => {
    setOperatorUsage((current) => {
      const remaining = current[operator];
      if (remaining === 'infinite') {
        return current;
      }
      return {
        ...current,
        [operator]: remaining + 1,
      };
    });
  };

  const resetOperatorSelection = () => {
    selectedOperatorRef.current = '+';
    operatorSignRef.current = 1;
    setSelectedOperator('+');
    setOperatorSign(1);
    setHasReleasedBubble(false);
  };

  const clearQueuedMove = () => {
    queuedOperatorRef.current = undefined;
    setQueuedOperator(undefined);
    setWaitingBubble(undefined);
    clearHeldTaps();
  };

  // × and ÷ act on a positive amount. While the board is busy but the amount is positive, it is
  // only a matter of waiting for the maru to settle; at zero or below it will never be ready.
  const canBoardBecomeReadyForPriorityOperation = () => (getPendingOperationExpressionValue(expressionTokensRef.current) ?? 0) > 0;

  const isBoardBusyForPriorityOperation = () => {
    const field = fieldRef.current;
    const snapshots = toSnapshots(field?.getEntities() ?? []);
    return Boolean(
      field?.getMergeAnimation() ||
      field?.getAnnihilationAnimation() ||
      divisionSplitAnimationRef.current ||
      divisionFailedAnimationRef.current ||
      multiplicationExpansionAnimationRef.current ||
      hasPendingSamePlaceCancellation(snapshots) ||
      hasMergeableCount(snapshots) ||
      snapshots.some((bead) => bead.sign < 0),
    );
  };

  /**
   * Brings the board to rest at once: everything on it becomes the amount so far, as the few maru
   * it would end up as by itself. Returns whether it did.
   *
   * × and ÷ work on the whole amount, so they need the maru at rest: merged ten by ten, and what
   * was taken away cancelled. The board does that one merge and one pair at a time, each with
   * its animation. After a multiplication that is many seconds (thirteen for 9 × 9), and all that
   * time a × or ÷ and the bubble after it did nothing that could be seen. The player who goes on
   * has seen enough of it: the rest is skipped, and the move happens now.
   */
  const settleBoardNow = () => {
    const field = fieldRef.current;
    const amount = getPendingOperationExpressionValue(expressionTokensRef.current);
    if (!field || amount === undefined || amount <= 0 || !Number.isInteger(amount)) {
      return false;
    }

    const entities = field.getEntities();
    const positive = entities.filter((entity) => entity.sign > 0);
    const center = positive.length > 0 ? getEntityCenter(positive) : entities.length > 0 ? getEntityCenter(entities) : { x: fieldWidth / 2, y: fieldHeight * 0.42 };
    field.remove(entities);
    // Nothing that was going on with those maru goes on. The ref is what the board is asked
    // about before the screen is drawn again, so it is cleared here too.
    boardSettledCountRef.current += 1;
    field.stopReactions();
    multiplicationExpansionAnimationRef.current = undefined;
    setMultiplicationExpansionAnimation(undefined);
    // Where the maru were; the field keeps whatever is put on it inside itself.
    field.addReleasedBeads(amount, 1, center);
    field.show();
    playMergeSfx();
    return true;
  };

  /**
   * Whether the board is at rest for a × or ÷, bringing it to rest at once if it is not. It is
   * left to finish by itself only where the wait is short and worth seeing (a division being
   * shown, or shown not to come out even), and in the practice of the learning app, where the
   * maru merging is the lesson.
   */
  const readyBoardForPriorityOperation = () => {
    if (!isBoardBusyForPriorityOperation()) {
      return true;
    }
    if (isPractice || divisionSplitAnimationRef.current || divisionFailedAnimationRef.current) {
      return false;
    }
    return settleBoardNow() && !isBoardBusyForPriorityOperation();
  };

  const selectOperator = useCallback(
    (operator: OperatorButtonSymbol) => {
      markBubbleInteraction();
      if (!canUseOperator(operatorUsage[operator])) {
        return;
      }
      if (queuedBubbleIdRef.current !== undefined && !carryingOutWaitingMoveRef.current) {
        // A bubble is waiting for the board, so that move is already made. This operator is for
        // the move after it. (It used to replace the waiting move, which then never happened.)
        playUiActionSfx();
        holdTap({ operator });
        return;
      }
      if ((operator === '×' || operator === '÷') && !readyBoardForPriorityOperation()) {
        if (canBoardBecomeReadyForPriorityOperation()) {
          // Remember the tap and show it as chosen; it takes effect when the maru have settled.
          // (It used to be dropped without a sign, and the next bubble was then added instead.)
          if (queuedOperatorRef.current !== operator) {
            playUiActionSfx();
          }
          queuedOperatorRef.current = operator;
          setQueuedOperator(operator);
        } else {
          setRefusedMoves((count) => count + 1);
        }
        return;
      }
      // Choosing an operator directly replaces one that was waiting. A bubble waiting behind it
      // stays only when this is that same operator finally taking effect.
      const waitingOperator = queuedOperatorRef.current;
      queuedOperatorRef.current = undefined;
      setQueuedOperator(undefined);
      if (waitingOperator !== operator) {
        setWaitingBubble(undefined);
      }
      playUiActionSfx();
      const nextOperatorSign: BeadSign = operator === '-' ? -1 : operator === '+' ? 1 : selectedOperatorRef.current === '-' ? -1 : operatorSignRef.current;
      setHasReleasedBubble(true);

      if (operator === selectedOperator) {
        const toggledOperatorSign: BeadSign = (operator === '×' || operator === '÷') && operatorSignRef.current < 0 ? 1 : nextOperatorSign;
        operatorSignRef.current = toggledOperatorSign;
        setOperatorSign(toggledOperatorSign);
        if (operator === '×' || operator === '÷') {
          const nextTokens = replaceTrailingOperator(expressionTokensRef.current, operator);
          expressionTokensRef.current = nextTokens;
          setExpressionTokens(nextTokens);
          wrapMultiplicandForMultiplication(nextTokens);
        }
        return;
      }

      setSelectedOperator(operator);
      selectedOperatorRef.current = operator;
      operatorSignRef.current = nextOperatorSign;
      setOperatorSign(nextOperatorSign);
      const nextTokens = replaceTrailingOperator(expressionTokensRef.current, operator);
      expressionTokensRef.current = nextTokens;
      setExpressionTokens(nextTokens);
      if (operator === '×' || operator === '÷') {
        wrapMultiplicandForMultiplication(nextTokens);
      }
    },
    [markBubbleInteraction, operatorUsage, playUiActionSfx, selectedOperator, wrapMultiplicandForMultiplication],
  );

  // Carries out a waiting operator, then the bubble behind it, once the maru have settled.
  useEffect(() => {
    if (queuedOperator === undefined && queuedBubbleId === undefined) {
      return undefined;
    }
    if (isClear || isFailed) {
      clearQueuedMove();
      return undefined;
    }

    const interval = setInterval(() => {
      if (!readyBoardForPriorityOperation()) {
        if (!canBoardBecomeReadyForPriorityOperation()) {
          clearQueuedMove();
        }
        return;
      }

      carryingOutWaitingMoveRef.current = true;
      try {
        if (queuedOperator !== undefined) {
          selectOperator(queuedOperator);
          return;
        }

        const bubble = pendingBubbles.find((candidate) => candidate.id === queuedBubbleId);
        setWaitingBubble(undefined);
        if (bubble) {
          burstBubble(bubble);
        }
      } finally {
        carryingOutWaitingMoveRef.current = false;
      }
    }, QUEUED_MOVE_CHECK_MS);
    return () => clearInterval(interval);
    // clearQueuedMove and the two board checks only read refs and set state.
  }, [burstBubble, isClear, isFailed, pendingBubbles, queuedBubbleId, queuedOperator, selectOperator]);

  // Once nothing is waiting any more, carries out the taps that were made in the meantime, one
  // per render so that each sees the result of the one before. A tap may start waiting itself (a
  // × while the maru are still moving); the rest then stay held behind it.
  useEffect(() => {
    if (heldTapCount === 0 || queuedOperator !== undefined || queuedBubbleId !== undefined) {
      return;
    }
    if (isClear || isFailed) {
      clearHeldTaps();
      return;
    }

    const [tap, ...laterTaps] = heldTapsRef.current;
    heldTapsRef.current = laterTaps;
    setHeldTapCount(laterTaps.length);
    if (tap === undefined) {
      return;
    }
    if ('operator' in tap) {
      selectOperator(tap.operator);
      return;
    }
    const bubble = pendingBubbles.find((candidate) => candidate.id === tap.bubbleId);
    if (bubble) {
      burstBubble(bubble);
    }
    // clearHeldTaps only resets a ref and sets state.
  }, [burstBubble, heldTapCount, isClear, isFailed, pendingBubbles, queuedBubbleId, queuedOperator, selectOperator]);

  // A stage with bubbles left but no move the game would accept (the only operator left is a
  // division that does not come out even, say) cannot be finished. It used to just sit there. Now
  // it ends like a wrong result: quickly if the player has just tried something that was refused,
  // otherwise after a pause.
  useEffect(() => {
    if (mode === 'launch' || isPractice || isClear || isFailed || pendingBubbles.length === 0 || !hasExpressionValue(expressionTokens)) {
      stuckPositionRef.current = undefined;
      return undefined;
    }

    const boardTotal = getPendingOperationExpressionValue(expressionTokens);
    const bubbleCounts = pendingBubbles.map((bubble) => bubble.count);
    if (boardTotal === undefined || queuedOperator !== undefined || queuedBubbleId !== undefined || heldTapCount > 0 || hasLegalMove(boardTotal, bubbleCounts, operatorUsage)) {
      stuckPositionRef.current = undefined;
      return undefined;
    }

    const positionKey = `${expressionTokens.join(' ')}|${pendingBubbles.map((bubble) => bubble.id).join(',')}`;
    if (stuckPositionRef.current?.key !== positionKey) {
      stuckPositionRef.current = { key: positionKey, refusedMoves };
    }
    if (divisionFailedAnimation) {
      // Let "this does not divide" finish playing first.
      return undefined;
    }

    const wasJustRefused = refusedMoves > stuckPositionRef.current.refusedMoves;
    const timeout = setTimeout(failStage, wasJustRefused ? STUCK_AFTER_REFUSAL_MS : STUCK_WITHOUT_TRYING_MS);
    return () => clearTimeout(timeout);
  }, [divisionFailedAnimation, expressionTokens, failStage, heldTapCount, isClear, isFailed, isPractice, mode, operatorUsage, pendingBubbles, queuedBubbleId, queuedOperator, refusedMoves]);

  // What the practice of the learning app does to the board (see use-practice-answer).
  const setOutBubbles = (bubbles: PendingBubble[]) => {
    consumedPendingBubbleIdsRef.current.clear();
    pendingBubblesRef.current = bubbles;
    setPendingBubbles(bubbles);
  };
  const addZeroToLine = () => {
    const nextTokens = addNumberToExpression(expressionTokensRef.current, 0, selectedOperatorRef.current, expressionTotalRef.current);
    expressionTokensRef.current = nextTokens;
    setExpressionTokens(nextTokens);
    resetOperatorSelection();
  };
  const showFinishedBoard = (amount: number, tokens: string[]) => {
    // A fresh board, so nothing that was still moving or about to appear turns up afterwards.
    resetStage();
    pendingBubblesRef.current = [];
    setPendingBubbles([]);
    if (amount > 0) {
      fieldRef.current?.addReleasedBeads(amount, 1, { x: fieldWidth / 2, y: fieldHeight * 0.42 });
      fieldRef.current?.show();
    }
    expressionTokensRef.current = tokens;
    expressionTotalRef.current = amount;
    setExpressionTokens(tokens);
  };

  // Once the last bubble has gone in, a product still in its bubbles is let out, and the line
  // is closed with what it comes to.
  useEffect(() => {
    if (!isStageReadyForResult(pendingBubbles)) {
      return;
    }

    if (mode === 'launch' && total === LAUNCH_INITIAL_TOTAL) {
      return;
    }

    if (unwrapProductGroups()) {
      return;
    }

    setExpressionTokens((current) => {
      const nextTokens = evaluateExpressionOnEquals(current);
      if (nextTokens.join('\u0000') === current.join('\u0000')) {
        return current;
      }

      expressionTokensRef.current = nextTokens;
      return nextTokens;
    });
  }, [mode, pendingBubbles, total, unwrapProductGroups]);

  // A waiting bubble that is carried about is moved where it stands (see `DraggableBubbleView`).
  // Here it is told where it may go, and where it is once it is put down.
  const carryBubble = useCallback(
    (bubble: PendingBubble, x: number, y: number) => {
      markBubbleInteraction();
      return getWaitingBubblePlace(bubble.count, x, y, fieldWidth, fieldHeight);
    },
    [fieldHeight, fieldWidth, markBubbleInteraction],
  );

  const putBubbleDown = useCallback((bubbleId: string, x: number, y: number) => {
    setPendingBubbles((current) => current.map((bubble) => (bubble.id === bubbleId ? { ...bubble, x, y } : bubble)));
  }, []);

  return {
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
  };
}
